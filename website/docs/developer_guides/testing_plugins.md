---
title: Testing a plugin
description:
  Unit-testing adapters, models, and components, plus where browser tests fit
guide_category: Advanced topics
---

Unit tests of adapters and models, and jsdom tests of components, cover most
plugin code. Browser tests drive the built app. The tools depend on where the
plugin is developed:

<!-- prettier-ignore -->
| | A plugin from a [template](/docs/developer_guides/simple_plugin) | A plugin in the jbrowse-components repository |
| --- | --- | --- |
| Unit and jsdom tests | `pnpm test` runs vitest over `test/` | `pnpm test <directory>` runs Jest |
| End-to-end tests | `pnpm test:e2e` builds the bundle and loads it with Puppeteer in a nightly JBrowse, which the first run downloads | `pnpm test:browser` builds JBrowse Web and runs `browser-tests/` |
| Adapter tests below | apply, with vitest for Jest | apply |
| Session and component tests below | do not apply: `@jbrowse/web/testUtils` is not published. Render the component directly, as `test/HelloView.test.tsx` does | apply |

## Adapter tests

Construct the adapter from its config schema and read features. `Gff3Adapter`'s
own test, in full:

<!-- include: plugins/gff3/src/Gff3Adapter/Gff3Adapter.test.ts -->

```ts
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import Gff3Adapter from './Gff3Adapter.ts'
import configSchema from './configSchema.ts'

describe('adapter can fetch features from volvox.gff3', () => {
  let adapter: Gff3Adapter
  beforeEach(() => {
    adapter = new Gff3Adapter(
      configSchema.create({
        gffLocation: {
          localPath: require.resolve('../test_data/volvox.sort.gff3'),
        },
      }),
    )
  })
  it('test getfeatures on gff plain text adapter', async () => {
    const features = adapter.getFeatures({
      refName: 'ctgB',
      start: 0,
      end: 200000,
    })
    expect(await adapter.hasDataForRefName('ctgA')).toBe(true)
    expect(await adapter.hasDataForRefName('ctgB')).toBe(true)
    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    // There are only 4 features in ctgB
    expect(featuresArray.length).toBe(4)
    const featuresJsonArray = featuresArray.map(f => f.toJSON())
    expect(featuresJsonArray).toMatchSnapshot()
  })
})

describe('discontinuous feature parsing', () => {
  it('keeps every segment of a CDS that shares one ID across lines', async () => {
    const adapter = new Gff3Adapter(
      configSchema.create({
        gffLocation: {
          localPath: require.resolve('../test_data/disjoint_cds.gff3'),
        },
      }),
    )
    const features = adapter.getFeatures({
      refName: 'ctgA',
      start: 0,
      end: 1000,
    })
    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    const gene = featuresArray[0]!.toJSON()
    const mrna = gene.subfeatures![0]!
    const cds = mrna.subfeatures!.filter(f => f.type === 'CDS')
    expect(cds.length).toBe(3)
    expect(cds.map(f => f.start)).toEqual([0, 199, 399])
  })
})

describe('top-level discontinuous features', () => {
  it('folds a cDNA_match into one feature with a block per line', async () => {
    const adapter = new Gff3Adapter(
      configSchema.create({
        gffLocation: {
          localPath: require.resolve('../test_data/cdna_match.gff3'),
        },
      }),
    )
    const features = adapter.getFeatures({
      refName: 'ctgA',
      start: 0,
      end: 10000,
    })
    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    expect(featuresArray.map(f => f.get('type'))).toEqual([
      'gene',
      'cDNA_match',
      'match',
    ])
    const aln = featuresArray[1]!.toJSON()
    expect([aln.start, aln.end]).toEqual([999, 5000])
    expect(aln.subfeatures!.map(f => [f.type, f.start, f.end])).toEqual([
      ['cDNA_match', 999, 1200],
      ['cDNA_match', 1999, 2300],
      ['cDNA_match', 4499, 5000],
    ])
    expect(featuresArray[2]!.toJSON().subfeatures).toEqual([])
  })
})
```

- **`require.resolve`** finds the data file relative to the test file, not the
  working directory.
- **`getFeatures` returns an rxjs `Observable`.**
  `firstValueFrom(obs.pipe(toArray()))` makes it a promise of an array.
- **Snapshot `f.toJSON()`** to check every field, or assert on the fields the
  test is about, as the second block does.

## Model and session tests

In the jbrowse-components repository, `createTestSession` from
`@jbrowse/web/testUtils` builds a full root model with the core plugins and a
main-thread RPC driver, so you can exercise session actions, views, widgets, and
display models without a browser. Mock the worker factory, since jsdom has no
real workers:

<!-- include: plugins/data-management/src/AddTrackWidget/wrongAssembly.test.tsx -->

```tsx
import { getConfAssemblyNamesOrNone } from '@jbrowse/core/util/tracks'
import { createTestSession } from '@jbrowse/web/testUtils'

import { doSubmit } from './components/doSubmit.ts'

import type { AddTrackModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

function addAsm(session: ReturnType<typeof createTestSession>, name: string) {
  session.addAssemblyConf({
    name,
    sequence: {
      trackId: `ref-${name}`,
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          {
            refName: 'ctg',
            uniqueId: name,
            start: 0,
            end: 10,
            seq: 'acgtacgtac',
          },
        ],
      },
    },
  })
}

test('adding a track for an assembly not open in the view notifies the user', () => {
  const session = createTestSession()
  addAsm(session, 'asmA')
  addAsm(session, 'asmB')

  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'asmA', refName: 'ctg', start: 0, end: 10 },
    ],
  })

  const widget = session.addWidget('AddTrackWidget', 'addTrackWidget', {
    view: view.id,
  }) as AddTrackModel
  widget.setTrackData({ uri: 'foo.bam', locationType: 'UriLocation' })
  widget.setAssembly('asmB')

  doSubmit({ model: widget })

  // track is still added to the session...
  expect(
    session.tracks.some(t => getConfAssemblyNamesOrNone(t)[0] === 'asmB'),
  ).toBe(true)
  // ...but not shown in the asmA view, and the user is told why
  expect(view.tracks.length).toBe(0)
  expect(
    session.snackbarMessages.some(
      m => m.level === 'warning' && m.message.includes('asmB'),
    ),
  ).toBe(true)
})
```

- **`createTestSession` accepts** `sessionSnapshot`, `jbrowseConfig`,
  `adminMode` and `runtimePlugins`, which takes your own plugin. It returns the
  session, so `addView`, `addWidget`, `showWidget` and `addSessionTrackConf` are
  available.
- **A view you add afterwards has no width.** jsdom has no layout, so
  `view.width` throws
  `width undefined, make sure to check for model.initialized`. Declare the view
  in `sessionSnapshot`, which gives it 800 px, or call `view.setWidth(800)`
  after `addView`.
- **`FromConfigSequenceAdapter`** holds the assembly's sequence in the config,
  so the test makes no request.

## Component tests

Build a model with `createTestSession`, pass it to the component, and assert on
the DOM:

<!-- include: packages/app-core/src/AppWidgets/GridBookmarkWidget/components/GridBookmarkWidget.test.tsx -->

```tsx
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { fireEvent, render, screen } from '@testing-library/react'

import GridBookmarkWidget from './GridBookmarkWidget.tsx'

import type { GridBookmarkModel } from '../model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

function setup() {
  const session = createTestSession({
    sessionSnapshot: {
      views: [
        {
          type: 'LinearGenomeView',
          bpPerPx: 1,
          offsetPx: 0,
          displayedRegions: [
            { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 },
          ],
        },
      ],
    },
  })
  session.addHighlight({
    assemblyName: 'volvox',
    refName: 'ctgA',
    start: 0,
    end: 100,
    label: 'first region',
  })
  session.addHighlight({
    assemblyName: 'volvox',
    refName: 'ctgA',
    start: 200,
    end: 300,
  })
  const widget = session.addWidget(
    'GridBookmarkWidget',
    'GridBookmark',
  ) as GridBookmarkModel
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <GridBookmarkWidget model={widget} />
    </ThemeProvider>,
  )
  return { session, widget }
}

test('the list shows each highlight with its label', async () => {
  setup()
  expect(await screen.findByText('first region')).toBeTruthy()
  expect(screen.getByText('ctgA:1..100')).toBeTruthy()
  expect(screen.getByText('Add label...')).toBeTruthy()
})

test('a click on a label edits it, and Enter writes it to the highlight', async () => {
  const { session } = setup()
  fireEvent.click(await screen.findByText('Add label...'))
  const input = screen.getByRole('textbox', {
    name: 'Edit label of ctgA:201..300',
  })
  fireEvent.change(input, { target: { value: 'second region' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(session.highlights[1]!.label).toBe('second region')
  expect(screen.getByText('second region')).toBeTruthy()
})

test('the pencil edits a label, and emptying it clears it from the highlight', async () => {
  const { session } = setup()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Edit label of ctgA:1..100' }),
  )
  const input = screen.getByRole('textbox', {
    name: 'Edit label of ctgA:1..100',
  })
  fireEvent.change(input, { target: { value: '' } })
  fireEvent.blur(input)
  expect(session.highlights[0]!.label).toBeUndefined()
})

test('the header checkbox selects every highlight for the bulk actions', async () => {
  const { widget } = setup()
  fireEvent.click(
    await screen.findByRole('checkbox', { name: 'Select ctgA:1..100' }),
  )
  expect(widget.selectedHighlights).toHaveLength(1)
  expect(screen.getByText('1 selected')).toBeTruthy()
  const all = screen.getByRole<HTMLInputElement>('checkbox', {
    name: 'Select all highlights',
  })
  expect(all.dataset.indeterminate).toBe('true')
  fireEvent.click(all)
  expect(widget.selectedHighlights).toHaveLength(2)
  fireEvent.click(all)
  expect(widget.selectedHighlights).toHaveLength(0)
})

test('the Location header sorts by position', async () => {
  const { session } = setup()
  for (const start of [1_500_000, 999_000]) {
    session.addHighlight({
      assemblyName: 'volvox',
      refName: 'ctgA',
      start,
      end: start + 1,
    })
  }
  fireEvent.click(await screen.findByRole('button', { name: 'Location' }))
  expect(
    screen.getAllByText(/^ctgA:/).map(location => location.textContent),
  ).toEqual(['ctgA:1..100', 'ctgA:201..300', 'ctgA:999,001', 'ctgA:1,500,001'])
})
```

- **Wrap the component in a `ThemeProvider`** from `createJBrowseTheme`, as
  above. JBrowse components read the JBrowse theme, not Material UI's default.
- **jsdom's `Blob` has no `text()`.** Use `FileReader.readAsText`.
- **A virtualized tree or grid draws no rows** until you mock `useMeasure` to
  return a large height.

## Browser (end-to-end) tests

- **In a template**, `test/plugin.test.ts` serves the built bundle to a JBrowse
  that `test/setup.ts` starts, and saves screenshots under `test-screenshots/`.
- **In jbrowse-components**, the tests in `products/jbrowse-web/browser-tests/`
  compare rendered canvases against committed PNGs. `pnpm test:browser:update`
  rewrites them. `agent-docs/reference/TEST_INFRASTRUCTURE.md` describes the
  harness.

Wait on a signal, never on a fixed timeout:

- No element with `data-testid="loading-overlay"` is left: every track in the
  view has loaded.
- `data-display-drawn` is `true` on an element such as `synteny_canvas`: the
  display has drawn and is not fetching.

## Developer mode: the checks that speak up in a built app

Some mistakes in a display draw a plausible picture and throw no error:

- an `afterAttach` that calls `super`, which installs every fetch autorun twice
- a `reload()` that clears the error and leaves the fetch thinking its data is
  current
- two SVG figures of one view with the same ids

JBrowse checks for these at run time and reports each with its fix. In a JBrowse
you build yourself, the report is a `console.error`. In a deployed one, turn the
reports on in any of these ways:

- **Load your plugin from `localhost`.** Nothing else is needed.
- **Set `localStorage.jbrowseDeveloperMode = 1`** and reload. This works on any
  deployed JBrowse.
- **Set `configuration.preferences.developerMode`** in the site's `config.json`.

A violation then also shows as a warning in the session, naming the fix and
which of the three turned it on. If you embed views without a JBrowse app around
them, render `<Snackbar session={session} />` to see it.

## See also

- [](/docs/developer_guides/simple_plugin)
- [](/docs/developer_guides/creating_adapter)
- [](/docs/developer_guides/creating_widget)
