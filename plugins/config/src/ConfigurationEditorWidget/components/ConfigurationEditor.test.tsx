import PluginManager from '@jbrowse/core/PluginManager'
import {
  ConfigurationSchema,
  readConfObject,
} from '@jbrowse/core/configuration'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { types } from '@jbrowse/mobx-state-tree'
import { ThemeProvider } from '@mui/material'
import { act, cleanup, fireEvent, render, within } from '@testing-library/react'

import ConfigurationEditor from './ConfigurationEditor.tsx'

const pluginManager = new PluginManager([]).createPluggableElements()
pluginManager.configure()

test('renders with just the required model elements', () => {
  const TestSchema = ConfigurationSchema('TestThing', {
    foo: {
      type: 'string',
      defaultValue: 'bar',
    },
  })

  const { container } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <ConfigurationEditor
        model={{ target: TestSchema.create(undefined, { pluginManager }) }}
      />
      ,
    </ThemeProvider>,
  )
  expect(container).toMatchSnapshot()
})

test('renders all the different types of built-in slots', () => {
  const TestSchema = ConfigurationSchema('TestThing', {
    stringTest: {
      name: 'stringTest',
      description: 'stringTest',
      type: 'string',
      defaultValue: 'string1',
    },
    fileLocationTest: {
      name: 'fileLocationTest',
      description: 'fileLocationTest',
      type: 'fileLocation',
      defaultValue: { uri: '/path/to/my.file', locationType: 'UriLocation' },
    },
    stringArrayTest: {
      name: 'stringArrayTest',
      description: 'stringArrayTest',
      type: 'stringArray',
      defaultValue: ['string1', 'string2'],
    },
    stringArrayMapTest: {
      name: 'stringArrayMapTest',
      description: 'stringArrayMapTest',
      type: 'stringArrayMap',
      defaultValue: { key1: ['string1', 'string2'] },
    },
    numberTest: {
      name: 'numberTest',
      description: 'numberTest',
      type: 'number',
      defaultValue: 88.5,
    },
    integerTest: {
      name: 'integerTest',
      description: 'integerTest',
      type: 'integer',
      defaultValue: 42,
    },
    colorTest: {
      name: 'colorTest',
      description: 'colorTest',
      type: 'color',
      defaultValue: '#396494',
    },
    booleanTest: {
      name: 'booleanTest',
      description: 'booleanTest',
      type: 'boolean',
      defaultValue: true,
    },
  })

  const { container } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <ConfigurationEditor
        model={{ target: TestSchema.create(undefined, { pluginManager }) }}
      />
      ,
    </ThemeProvider>,
  )
  expect(container).toMatchSnapshot()
})

test('typing into a slot field writes through to the target config node', () => {
  const TestSchema = ConfigurationSchema('TestThing', {
    myName: {
      name: 'myName',
      description: 'a string slot',
      type: 'string',
      defaultValue: 'original',
    },
  })
  const target = TestSchema.create(undefined, { pluginManager })

  const { getByLabelText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <ConfigurationEditor model={{ target }} />
    </ThemeProvider>,
  )

  fireEvent.change(getByLabelText('myName'), {
    target: { value: 'edited' },
  })

  // the rendered SlotEditor's makeSlotFacade().set() ran node.setSlot, so the
  // live target reflects the edit, which the session then saves
  expect(readConfObject(target, 'myName')).toBe('edited')
})

test('reset-to-default appears only when a slot differs, and reverts it', () => {
  const TestSchema = ConfigurationSchema('TestThing', {
    myName: {
      name: 'myName',
      description: 'a string slot',
      type: 'string',
      defaultValue: 'original',
    },
  })
  const target = TestSchema.create(undefined, { pluginManager })

  const { getByLabelText, queryByLabelText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <ConfigurationEditor model={{ target }} />
    </ThemeProvider>,
  )

  // at the default value there is nothing to reset
  expect(queryByLabelText('Reset to default')).toBeNull()

  fireEvent.change(getByLabelText('myName'), { target: { value: 'edited' } })
  expect(readConfObject(target, 'myName')).toBe('edited')

  // now modified, the reset control shows; clicking it restores the default
  fireEvent.click(getByLabelText('Reset to default'))
  expect(readConfObject(target, 'myName')).toBe('original')
  expect(queryByLabelText('Reset to default')).toBeNull()
})

// The URL field writes `{ uri: '' }` when cleared, which a maybeFileLocation
// slot reads as unset, so clearing it is the same as never having filled it.
test('a maybeFileLocation slot starts unset and a cleared URL returns it there', () => {
  const TestSchema = ConfigurationSchema('TestThing', {
    sidecar: { type: 'maybeFileLocation' },
  })
  const target = TestSchema.create(undefined, { pluginManager })

  const { getByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <ConfigurationEditor model={{ target }} />
    </ThemeProvider>,
  )

  const input = getByTestId('urlInput') as HTMLInputElement
  expect(input.value).toBe('')

  fireEvent.change(input, { target: { value: 'https://x.org/samples.tsv' } })
  expect(readConfObject(target, 'sidecar')).toEqual({
    uri: 'https://x.org/samples.tsv',
    locationType: 'UriLocation',
  })

  fireEvent.change(input, { target: { value: '' } })
  expect(readConfObject(target, 'sidecar')).toBeUndefined()
})

const DisplaySchema = ConfigurationSchema(
  'TestDisplay',
  {
    height: { type: 'number', defaultValue: 100 },
    color: { type: 'color', defaultValue: 'blue', plot: true },
  },
  { explicitlyTyped: true, explicitIdentifier: 'displayId' },
)
const OtherDisplaySchema = ConfigurationSchema(
  'OtherDisplay',
  { rowHeight: { type: 'number', defaultValue: 10 } },
  { explicitlyTyped: true, explicitIdentifier: 'displayId' },
)
const TrackSchema = ConfigurationSchema(
  'TestTrack',
  {
    name: { type: 'string', defaultValue: '' },
    hint: { type: 'string', defaultValue: '', advanced: true },
    adapter: ConfigurationSchema('TestAdapter', {
      location: { type: 'fileLocation', defaultValue: { uri: '/x.bam' } },
      index: ConfigurationSchema('TestIndex', {
        indexLocation: {
          type: 'fileLocation',
          defaultValue: { uri: '/x.bam.bai' },
        },
      }),
    }),
    formatDetails: ConfigurationSchema('TestFormat', {
      feature: { type: 'string', defaultValue: '' },
    }),
    displays: types.array(types.union(DisplaySchema, OtherDisplaySchema)),
  },
  { explicitIdentifier: 'trackId', closed: true },
)

function trackConfig() {
  return TrackSchema.create(
    {
      trackId: 't1',
      name: 'Reads',
      displays: [
        { type: 'TestDisplay', displayId: 't1-a' },
        { type: 'OtherDisplay', displayId: 't1-b' },
      ],
    },
    { pluginManager },
  )
}

function renderEditor(
  target: ReturnType<typeof trackConfig>,
  displayId?: string,
) {
  return render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <ConfigurationEditor model={{ target, expandedDisplayId: displayId }} />
    </ThemeProvider>,
  )
}

test('a track opens on its name and files, with the rest behind More settings', () => {
  const { queryByLabelText, queryByText, getByText } = renderEditor(
    trackConfig(),
    't1-a',
  )
  expect(queryByLabelText('Name')).toBeTruthy()
  expect(getByText('Index file')).toBeTruthy()
  expect(queryByText('Display: TestDisplay')).toBeNull()
  expect(queryByText('Edit as JSON...')).toBeNull()

  fireEvent.click(getByText('More settings'))
  expect(getByText('Display: TestDisplay')).toBeTruthy()
  expect(queryByLabelText('height')).toBeTruthy()
  // advanced, nested outside the adapter, a plot setting, another display
  expect(queryByLabelText('hint')).toBeNull()
  expect(queryByLabelText('feature')).toBeNull()
  expect(queryByLabelText('color')).toBeNull()
  expect(queryByLabelText('rowHeight')).toBeNull()
})

test("a track's files change together, on Apply", () => {
  const target = trackConfig()
  const { getAllByTestId, getByText, queryByText } = renderEditor(target)
  const urls = () =>
    getAllByTestId('urlInput').map(i => (i as HTMLInputElement).value)
  const edit = (i: number, value: string) => {
    fireEvent.change(getAllByTestId('urlInput')[i]!, { target: { value } })
  }
  const stored = () => [
    target.adapter.location,
    target.adapter.index.indexLocation,
  ]
  expect(queryByText('Apply')).toBeNull()
  edit(0, '/y.bam')
  fireEvent.click(getByText('Cancel'))
  expect(urls()).toEqual(['/x.bam', '/x.bam.bai'])

  edit(0, '/y.bam')
  edit(1, '/y.bam.bai')
  expect(stored()).toMatchObject([{ uri: '/x.bam' }, { uri: '/x.bam.bai' }])
  fireEvent.click(getByText('Apply'))
  expect(stored()).toMatchObject([{ uri: '/y.bam' }, { uri: '/y.bam.bai' }])
  expect(queryByText('Apply')).toBeNull()
})

test('a track with no file keeps its data settings in view', () => {
  const NoFileTrack = ConfigurationSchema(
    'NoFileTrack',
    {
      adapter: ConfigurationSchema('WindowAdapter', {
        window: { type: 'number', defaultValue: 100 },
      }),
    },
    { explicitIdentifier: 'trackId', closed: true },
  )
  const { getByLabelText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <ConfigurationEditor
        model={{
          target: NoFileTrack.create({ trackId: 'gc' }, { pluginManager }),
        }}
      />
    </ThemeProvider>,
  )
  expect(getByLabelText('window')).toBeTruthy()
})

// a track in `Variants`, in a session whose other tracks use `inUse`
function renderCategory(inUse: string[][] = []) {
  const manager = new PluginManager([]).createPluggableElements()
  manager.configure()
  const target = ConfigurationSchema(
    'CategoryTrack',
    { category: { type: 'stringArray', defaultValue: ['Variants'] } },
    { explicitIdentifier: 'trackId', closed: true },
  ).create({ trackId: 'c' }, { pluginManager: manager })
  manager.rootModel = {
    session: { tracks: [target, ...inUse.map(category => ({ category }))] },
  } as unknown as typeof manager.rootModel
  const { getByLabelText, getByRole } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <ConfigurationEditor model={{ target }} />
    </ThemeProvider>,
  )
  const field = getByLabelText('Category') as HTMLInputElement
  act(() => {
    field.focus()
  })
  return {
    field,
    stored: () => [...readConfObject(target, 'category')],
    type: (value: string) => {
      fireEvent.change(field, { target: { value } })
    },
    pick: (label: string) => {
      // an accessible name is trimmed
      fireEvent.click(getByRole('option', { name: label.trim() }))
    },
    leave: () => {
      act(() => {
        field.blur()
      })
    },
  }
}

test('a category is written whole, when the field is left', () => {
  const { type, leave, stored } = renderCategory()
  type('Alignments > RNA-seq')
  expect(stored()).toEqual(['Variants'])
  leave()
  expect(stored()).toEqual(['Alignments', 'RNA-seq'])
})

test('picking the category the track already has drops what was typed', () => {
  const { field, type, pick, leave, stored } = renderCategory()
  type('V')
  pick('Variants')
  expect(field.value).toBe('Variants')
  leave()
  expect(stored()).toEqual(['Variants'])
})

test('Escape drops what was typed in the category', () => {
  const { field, type, leave, stored } = renderCategory()
  type('V')
  fireEvent.keyDown(field, { key: 'Escape' })
  expect(field.value).toBe('Variants')
  leave()
  expect(stored()).toEqual(['Variants'])
})

test('a picked category is written as the other track spells it', () => {
  const inUse = [[' Pinned'], ['Signal > noise', 'RNA']]
  for (const [i, typed] of ['Pin', 'noise'].entries()) {
    const { type, pick, stored } = renderCategory(inUse)
    type(typed)
    pick(inUse[i]!.join(' > '))
    expect(stored()).toEqual(inUse[i])
    cleanup()
  }
})

test('an emptied category is written when the field is left', () => {
  const { type, leave, stored } = renderCategory()
  type('')
  expect(stored()).toEqual(['Variants'])
  leave()
  expect(stored()).toEqual([])
})

test('opened from no view, the form shows no display', () => {
  const { queryByText, getByText } = renderEditor(trackConfig())
  fireEvent.click(getByText('More settings'))
  expect(queryByText(/^Display:/)).toBeNull()
})

function openJson(target: ReturnType<typeof trackConfig>) {
  const result = renderEditor(target, 't1-a')
  fireEvent.click(result.getByText('More settings'))
  fireEvent.click(result.getByText('Edit as JSON...'))
  const field = result.getByTestId('settingsJson') as HTMLTextAreaElement
  const apply = within(result.getByRole('dialog')).getByText('Apply')
  return { ...result, field, apply }
}

test('the JSON editor applies a setting the form does not show', () => {
  const target = trackConfig()
  const { field, apply } = openJson(target)
  const snapshot = JSON.parse(field.value)
  fireEvent.change(field, {
    target: { value: JSON.stringify({ ...snapshot, hint: 'tip' }) },
  })
  fireEvent.click(apply)
  expect(readConfObject(target, 'hint')).toBe('tip')
})

test('the JSON editor refuses an undeclared key and a new trackId', () => {
  const target = trackConfig()
  const { field, apply, getByText } = openJson(target)
  const snapshot = JSON.parse(field.value)
  fireEvent.change(field, {
    target: { value: JSON.stringify({ ...snapshot, hnit: 'tip' }) },
  })
  expect(getByText(/hnit/, { selector: 'p' })).toBeTruthy()
  expect(apply.closest('button')!.disabled).toBe(true)
  fireEvent.change(field, {
    target: { value: JSON.stringify({ ...snapshot, trackId: 'other' }) },
  })
  expect(getByText(/trackId must stay "t1"/, { selector: 'p' })).toBeTruthy()
  expect(apply.closest('button')!.disabled).toBe(true)
})

test("with a base, a slot's reset returns to the base's value, not the default", () => {
  const base = trackConfig()
  const target = trackConfig()
  const { getByLabelText, getByText, queryAllByLabelText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <ConfigurationEditor
        model={{ target, base, expandedDisplayId: 't1-a' }}
      />
    </ThemeProvider>,
  )
  fireEvent.click(getByText('More settings'))
  // "Reads" differs from the schema default but is what the base holds
  const reset = "Reset to the track's config"
  expect(queryAllByLabelText(reset)).toHaveLength(0)
  fireEvent.change(getByLabelText('Name'), { target: { value: 'Edited' } })
  fireEvent.change(getByLabelText('height'), { target: { value: '300' } })
  expect(queryAllByLabelText(reset)).toHaveLength(2)
  fireEvent.click(queryAllByLabelText(reset)[0]!)
  fireEvent.click(getByLabelText(reset))
  expect(readConfObject(target, 'name')).toBe('Reads')
  expect(readConfObject(target.displays[0]!, 'height')).toBe(100)
  expect(queryAllByLabelText(reset)).toHaveLength(0)
})

// fills in an `OtherDisplay` entry the snapshot leaves out, as a track type
// fills in each display its adapter feeds
const FillingTrackSchema = ConfigurationSchema(
  'FillingTrack',
  {
    displays: types.array(types.union(DisplaySchema, OtherDisplaySchema)),
  },
  {
    explicitIdentifier: 'trackId',
    closed: true,
    preProcessSnapshot: snap => {
      const displays = (snap.displays ?? []) as { type: string }[]
      return displays.some(d => d.type === 'OtherDisplay')
        ? snap
        : {
            ...snap,
            displays: [
              ...displays,
              {
                type: 'OtherDisplay',
                displayId: `${snap.trackId}-OtherDisplay`,
              },
            ],
          }
    },
  },
)

test('the JSON leaves out a display the track fills in, and keeps one it would not', () => {
  const target = FillingTrackSchema.create(
    {
      trackId: 't2',
      displays: [{ type: 'TestDisplay', displayId: 't2-TestDisplay' }],
    },
    { pluginManager },
  )
  const { getByText, getByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <ConfigurationEditor model={{ target }} />
    </ThemeProvider>,
  )
  fireEvent.click(getByText('More settings'))
  fireEvent.click(getByText('Edit as JSON...'))
  const printed = JSON.parse(
    (getByTestId('settingsJson') as HTMLTextAreaElement).value,
  )
  expect(printed.displays).toEqual([
    { type: 'TestDisplay', displayId: 't2-TestDisplay' },
  ])
})

// as MCScanBlocksAdapter's `genomeColumns`, which crashed the form
test('an adapter holding a list of sub-schemas shows its own slots', () => {
  const target = ConfigurationSchema('BlocksTrack', {
    adapter: ConfigurationSchema('BlocksAdapter', {
      blocksName: { type: 'string', defaultValue: 'grape.blocks' },
      columns: types.array(
        ConfigurationSchema('BlocksColumn', {
          assemblyName: { type: 'string', defaultValue: '' },
        }),
      ),
    }),
  }).create(
    { adapter: { columns: [{ assemblyName: 'grape' }] } },
    { pluginManager },
  )
  const { getByDisplayValue } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <ConfigurationEditor model={{ target }} />
    </ThemeProvider>,
  )
  expect(getByDisplayValue('grape.blocks')).toBeTruthy()
})
