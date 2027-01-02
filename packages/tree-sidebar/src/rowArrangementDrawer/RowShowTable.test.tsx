import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { createJBrowseTheme } from '@jbrowse/core/ui/theme'
import { rowArrangementConfigSchema } from '@jbrowse/display-kit/rowArrangementConfigSchema'
import { rowsConfigSchema } from '@jbrowse/display-kit/rowsConfigSchema'
import { types } from '@jbrowse/mobx-state-tree'
import { ThemeProvider } from '@mui/material'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'

import { TreeSidebarMixin } from '../TreeSidebarMixin.ts'
import RowShowTable from './RowShowTable.tsx'
import { widgetModelOver } from './stateModel.ts'

import type { RowNarrowing } from '../rows/narrowRows.ts'

const configSchema = ConfigurationSchema('ShowTableTestDisplay', {
  rows: rowsConfigSchema,
})

const ROWS = [
  { name: 'a', group: 'g1' },
  { name: 'b', group: 'g2' },
  { name: 'c', group: 'g1' },
  { name: 'd' },
]

const Display = types
  .compose(
    'ShowTableTestDisplay',
    TreeSidebarMixin(),
    types.model({
      id: types.identifier,
      type: types.literal('ShowTableTestDisplay'),
      configuration: configSchema,
    }),
  )
  .views(() => ({
    get discoveredRows() {
      return ROWS
    },
  }))
  .actions(() => ({
    setScrollTop() {},
    clearHoveredFeature() {},
  }))

// The room the table's box measures at: the shared mock's is unbounded
const mockTableRoom = { height: 100000 }
jest.mock('@jbrowse/core/util/useMeasure', () => ({
  __esModule: true,
  default: () => [{ current: null }, mockTableRoom],
}))

beforeAll(() => {
  jest.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400)
})

function setup(rows: Record<string, unknown> = {}, DisplayType = Display) {
  const root = types
    .model({ display: DisplayType, widget: widgetModelOver(DisplayType) })
    .volatile(() => ({ rpcManager: {}, configuration: {} }))
    .create({
      display: {
        id: 'd',
        type: 'ShowTableTestDisplay',
        configuration: { rows },
      },
      widget: { id: 'w', type: 'RowArrangementWidget', display: 'd' },
    })
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <RowShowTable model={root.widget} display={root.display} />
    </ThemeProvider>,
  )
  return { display: root.display, widget: root.widget }
}

function listed() {
  return within(screen.getByTestId('row-arrangement-drawer-rows'))
    .getAllByRole('checkbox', { name: /^Show [a-z]$/, hidden: true })
    .map(box => box.getAttribute('aria-label'))
}

test("a display whose rows take no `field`, as MAF's, hides rows by checkbox and by value", () => {
  const SpeciesDisplay = Display.named('SpeciesDisplay').props({
    configuration: ConfigurationSchema('SpeciesDisplay', {
      rows: rowArrangementConfigSchema,
    }),
  })
  const { display, widget } = types
    .model({ display: SpeciesDisplay, widget: widgetModelOver(SpeciesDisplay) })
    .volatile(() => ({ rpcManager: {}, configuration: {} }))
    .create({
      display: {
        id: 'd',
        type: 'ShowTableTestDisplay',
        configuration: { rows: {} },
      },
      widget: { id: 'w', type: 'RowArrangementWidget', display: 'd' },
    })
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <RowShowTable model={widget} display={display} />
    </ThemeProvider>,
  )
  expect(listed()).toEqual(['Show a', 'Show b', 'Show c', 'Show d'])
  fireEvent.click(screen.getByRole('checkbox', { name: 'Show a' }))
  widget.flushHidden()
  expect(display.rowHidden).toEqual(['a'])
  fireEvent.click(screen.getByRole('button', { name: 'Group menu' }))
  fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'g2' }))
  expect(display.shownRows.map(row => row.name)).toEqual(['c', 'd'])
})

test("a species' box is fixed while only it and its copies show", () => {
  const CopyDisplay = Display.named('CopyDisplay').views(() => ({
    get discoveredRows() {
      return ['a', 'a~2', 'b'].map(name => ({ name }))
    },
    rowParent(row: { name: string }) {
      return row.name === 'a~2' ? { name: 'a', labelSuffix: '' } : undefined
    },
  }))
  setup({ hidden: ['b'] }, CopyDisplay)
  const box = (name: string) =>
    screen.getByRole<HTMLInputElement>('checkbox', { name })
  expect(box('Show a').disabled).toBe(true)
  expect(box('Show a~2').disabled).toBe(false)
})

describe('the filter box', () => {
  it('narrows the listed rows by name or attribute text where they overflow, writing nothing', () => {
    mockTableRoom.height = 60
    const { display } = setup()
    fireEvent.change(screen.getByRole('textbox', { name: 'Filter rows' }), {
      target: { value: 'G1' },
    })
    expect(listed()).toEqual(['Show a', 'Show c'])
    fireEvent.change(screen.getByRole('textbox', { name: 'Filter rows' }), {
      target: { value: 'g1 c' },
    })
    expect(listed()).toEqual(['Show c'])
    expect(display.rowFilter).toEqual([])
    expect(display.rowHidden).toEqual([])
    expect(display.shownRows.map(row => row.name)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('is not shown where every row fits', () => {
    mockTableRoom.height = 400
    setup()
    expect(screen.queryByRole('textbox', { name: 'Filter rows' })).toBeNull()
  })
})

test("unticking a value in a header's ▾ menu writes rows.filter as noneOf, and (no value) as valid", () => {
  const { display } = setup()
  expect(screen.queryByTestId('filtered-Group')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Group menu' }))
  expect(screen.getByText('Sort by group')).toBeTruthy()
  fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'g2' }))
  expect(display.rowFilter).toEqual([{ field: 'group', noneOf: ['g2'] }])
  fireEvent.click(screen.getByRole('menuitemcheckbox', { name: '(no value)' }))
  expect(display.rowFilter).toEqual([
    { field: 'group', noneOf: ['g2'], valid: true },
  ])
  expect(listed()).toEqual(['Show a', 'Show c'])
  expect(screen.getByTestId('filtered-Group')).toBeTruthy()
  fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'g2' }))
  expect(display.rowFilter).toEqual([{ field: 'group', valid: true }])
})

test('Sort by in the ▾ menu orders the rows once', () => {
  const { display } = setup()
  fireEvent.click(screen.getByRole('button', { name: 'Group menu' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Sort by group' }))
  expect(display.arrangedRows.map(r => r.name)).toEqual(['a', 'c', 'b', 'd'])
})

test("a hand-picked row's swatch says so in a styled tooltip, never a native title", () => {
  setup({ colors: { b: '#ff0000' } })
  const picked = screen.getByRole('button', { name: 'Color of b' })
  const plain = screen.getByRole('button', { name: 'Color of a' })
  expect(picked.dataset.tooltip).toBe('b: hand-picked color')
  expect(picked.getAttribute('title')).toBeNull()
  expect(plain.dataset.tooltip).toBeUndefined()
  expect(plain.getAttribute('title')).toBeNull()
})

function valueItem(name: string) {
  return screen.getByRole('menuitemcheckbox', { name })
}

test('the ▾ menu fixes ticked the value holding every shown row, so no untick empties the track', () => {
  const { display } = setup()
  fireEvent.click(screen.getByRole('button', { name: 'Group menu' }))
  fireEvent.click(valueItem('g2'))
  expect(valueItem('g1').getAttribute('aria-disabled')).toBeNull()
  fireEvent.click(valueItem('(no value)'))
  expect(valueItem('g1').getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(valueItem('g1'))
  expect(display.rowFilter).toEqual([
    { field: 'group', noneOf: ['g2'], valid: true },
  ])
})

test('with no color drawn the table has no swatch column, and a pin set from the row ⋮ brings it back', async () => {
  const { display } = setup()
  expect(screen.queryByRole('button', { name: 'Color of a' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'a menu' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Set color...' }))
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: '#ff0000' },
  })
  expect(
    screen.getByRole('button', { name: 'Color of a', hidden: true }),
  ).toBeTruthy()
  await waitFor(() => {
    expect(display.rowColorPins.get('a')).toBe('#ff0000')
  })
  fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' })
  fireEvent.click(screen.getByRole('button', { name: 'b menu' }))
  expect(screen.queryByRole('menuitem', { name: 'Set color...' })).toBeNull()
})

const shapeOf = (name: string) =>
  screen.getByRole('button', { name: `Color of ${name}` }).dataset.shape

test('a swatch is a square where the row color paints the plot, showing the plot color on a row with none', () => {
  const Painted = Display.views(() => ({
    get uncoloredRowColor() {
      return '#0000ff'
    },
  }))
  setup({}, Painted)
  expect(shapeOf('a')).toBe('square')
  expect(
    screen.getByRole('button', { name: 'Color of a' }).style.backgroundColor,
  ).toBe('rgb(0, 0, 255)')
})

describe('where the row color only marks the label', () => {
  const LabelOnly = Display.views(() => ({
    get rowColorPaintsMarks() {
      return false
    },
    get uncoloredRowColor() {
      return '#0000ff'
    },
  }))

  test('a swatch is a bar, empty on a row with no color since its label has no bar', () => {
    setup({ colors: { b: '#ff0000' } }, LabelOnly)
    expect(shapeOf('b')).toBe('bar')
    expect(
      screen.getByRole('button', { name: 'Color of a' }).style.backgroundColor,
    ).toBe('transparent')
  })

  test('no row colored leaves the swatch column out, whatever the plot color', () => {
    setup({}, LabelOnly)
    expect(screen.queryByRole('button', { name: 'Color of a' })).toBeNull()
  })
})

test('the ▾ menu counts the pending checkbox hides as hidden', () => {
  const { widget } = setup()
  widget.toggleHidden('b')
  widget.toggleHidden('d')
  fireEvent.click(screen.getByRole('button', { name: 'Group menu' }))
  expect(valueItem('g1').getAttribute('aria-disabled')).toBe('true')
  expect(valueItem('g2').getAttribute('aria-disabled')).toBeNull()
})

describe('rows that copy another row, on a display with a narrowing of its own', () => {
  const parentOf = (name: string) => name.split('~')[0]!
  const Copies = Display.views(() => ({
    get discoveredRows() {
      return ['hg38', 'hg38~2', 'mm10'].map(name => ({ name }))
    },
    get rowAlias() {
      return parentOf
    },
  })).views(self => ({
    narrowRows<T extends { name: string }>(
      rows: T[],
      { kept, hidden }: RowNarrowing = self.rowNarrowing,
    ) {
      const names = (list: readonly string[], name: string) =>
        list.includes(name) || list.includes(parentOf(name))
      return rows.filter(
        ({ name }) =>
          (kept.length === 0 || names(kept, name)) && !names(hidden, name),
      )
    },
  }))
  const boxes = () =>
    screen
      .getAllByRole<HTMLInputElement>('checkbox', { name: /^Show (?!all)/ })
      .map(box => [box.getAttribute('aria-label'), box.disabled])

  test('the table lists the rows the display draws, and fixes the last one', () => {
    const { display } = setup({ kept: ['hg38~2'] }, Copies)
    expect(display.shownRows.map(row => row.name)).toEqual(['hg38~2'])
    expect(boxes()).toEqual([['Show hg38~2', true]])
  })

  test('ticking a copy of a hidden row shows the row and its copies', () => {
    const { display, widget } = setup({ hidden: ['hg38'] }, Copies)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show hg38~2' }))
    widget.flushHidden()
    expect(display.rowHidden).toEqual([])
    expect(display.shownRows.map(row => row.name)).toEqual([
      'hg38',
      'hg38~2',
      'mm10',
    ])
  })
})

test('a column rows.filter refuses sorts, and lists no values to untick', () => {
  const Sampled = Display.views(() => ({
    get discoveredRows() {
      return [
        { name: 'a', sample: 's2', group: 'g1' },
        { name: 'b', sample: 's1', group: 'g2' },
      ]
    },
  }))
  const { display } = setup({}, Sampled)
  fireEvent.click(screen.getByRole('button', { name: 'Sample menu' }))
  expect(screen.queryAllByRole('menuitemcheckbox')).toEqual([])
  fireEvent.click(screen.getByRole('menuitem', { name: 'Sort by sample' }))
  expect(display.arrangedRows.map(row => row.name)).toEqual(['b', 'a'])
})

// MAF's hidden reference: listed, since hiding it has an effect of its own, but
// no row on screen.
test('a row the display does not draw counts as no row left', () => {
  const NoA = Display.named('NoA').views(() => ({
    drawsRow: (row: { name: string }) => row.name !== 'a',
  }))
  setup({ hidden: ['b', 'd'] }, NoA)
  const box = (name: string) =>
    screen.getByRole<HTMLInputElement>('checkbox', { name })
  expect(box('Show a').disabled).toBe(false)
  expect(box('Show c').disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'a menu' }))
  expect(
    screen
      .getByRole('menuitem', { name: /Show only this row/ })
      .getAttribute('aria-disabled'),
  ).toBe('true')
})

test('a rename to the row id shows the id over the label the file gave', () => {
  const Labelled = Display.named('Labelled').views(() => ({
    get discoveredRows() {
      return [{ name: 'a', label: 'Mother' }, { name: 'b' }]
    },
  }))
  const { display } = setup({}, Labelled)
  const rename = (text: string) => {
    fireEvent.click(screen.getByRole('button', { name: 'a menu' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }))
    const input = screen.getByRole('textbox', { name: 'Rename a' })
    fireEvent.change(input, { target: { value: text } })
    fireEvent.keyDown(input, { key: 'Enter' })
  }
  rename('a')
  expect(display.arrangedRows[0]!.label).toBe('a')
  rename('Mother')
  expect(display.rowLabels).toEqual({})
  rename('Mum')
  rename('')
  expect(display.rowLabels).toEqual({})
  expect(display.arrangedRows[0]!.label).toBe('Mother')
})

test("a row's copies move to the top with it", () => {
  const WithCopies = Display.views(() => ({
    get discoveredRows() {
      return ['a', 'b', 'c', 'b~2'].map(name => ({ name }))
    },
    get rowAlias() {
      return (name: string) => name.split('~')[0]
    },
  }))
  const { display } = setup({}, WithCopies)
  fireEvent.click(screen.getByRole('button', { name: 'b menu' }))
  fireEvent.click(screen.getByText('Move to top'))
  expect(display.rowSort).toEqual(['b', 'b~2', 'a', 'c'])
})
