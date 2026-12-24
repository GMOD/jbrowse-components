import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { createTestSession } from '@jbrowse/web/testUtils'

import type { BreakpointViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

let warn: jest.SpyInstance

beforeEach(() => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  warn.mockRestore()
})

const warnings = () => warn.mock.calls.map(c => `${c[0]}`)

// `width` is a volatile with a default, so the init autorun fires at attach and
// the panels are already built by the time `launchView` resolves — which is why the
// assertions below read `views` rather than a pending blob.
async function open(snap: Record<string, unknown>) {
  return (await createTestSession().launchView(
    'BreakpointSplitView',
    snap,
  )) as BreakpointViewModel
}

const PANELS = [
  { assembly: 'volvox', loc: 'ctgA:1-100' },
  { assembly: 'volvox', loc: 'ctgA:200-300' },
]

test('a launch key written on the view object opens the panels', async () => {
  const view = await open({ views: PANELS })
  expect(view.views).toHaveLength(2)
  expect(view.views.map(v => v.launch)).toEqual(PANELS)
  expect(warnings()).toEqual([])
})

test("a panel's own LGV settings reach its view", async () => {
  const view = await open({
    views: [
      { ...PANELS[0], trackLabels: 'hidden', centerLine: { show: true } },
      PANELS[1],
    ],
  })
  expect(view.views.map(v => v.showCenterLine)).toEqual([true, false])
  expect(view.views[0]!.trackLabels).toBe('hidden')
  expect(warnings()).toEqual([])
})

// Nothing in this view's launch path mentions any of these names: v4 resolved
// the panel array and nothing else, so a declared property written beside it
// reached nothing.
test('a declared property lands natively, named nowhere in the launch path', async () => {
  const view = await open({
    views: PANELS,
    linkViews: true,
    interactiveOverlay: false,
  })
  expect(view.linkViews).toBe(true)
  expect(view.interactiveOverlay).toBe(false)
})

// A saved session carrying v4's whole-view `height` or the retired
// `showIntraviewLinks` opens quietly.
test('a retired setting is dropped without a warning', async () => {
  const view = await open({
    views: PANELS,
    height: 900,
    showIntraviewLinks: false,
  })
  expect(view.views).toHaveLength(2)
  expect(warnings()).toEqual([])
})

// The import form opens its panels long after the view was measured, and
// nothing measures it again unless the window resizes.
test('panels opened on a measured view take its width', async () => {
  const view = await open({})
  view.setWidth(1234)
  view.setViews(PANELS)
  expect(view.views.map(v => v.width)).toEqual([1234, 1234])
})

describe('the v4 nested form', () => {
  const DEPRECATED =
    'BreakpointSplitView nests its settings under "init", which is deprecated: write every setting directly on the view object.'

  // `init` was a BARE ARRAY here, the one unkeyed blob in the tree. A
  // positional list can only be the row list, so it is read as `views` rather
  // than classified per index.
  test('a bare array under init opens its panels', async () => {
    const view = await open({ init: PANELS })
    expect(view.views).toHaveLength(PANELS.length)
    expect(warnings()).toEqual([DEPRECATED])
  })

  test('the keyed nested form opens them too', async () => {
    expect((await open({ init: { views: PANELS } })).views).toHaveLength(
      PANELS.length,
    )
  })

  test('a declared property nested inside it lands', async () => {
    const view = await open({ init: { views: PANELS, linkViews: true } })
    expect(view.linkViews).toBe(true)
    expect(warnings()).toEqual([DEPRECATED])
  })
})

test('a key naming neither a launch key nor a property is named on attach', async () => {
  await open({ views: PANELS, showIntraViewLinks: false })
  expect(warnings()).toContain(
    'BreakpointSplitView ignored unknown key(s): showIntraViewLinks',
  )
})

test('an unknown key is reported once', async () => {
  await open({ showIntraViewLinks: false })
  expect(warnings()).toHaveLength(1)
})

// Read as work to do, `hasSomethingToShow` is true with no panels coming and
// the view sits on its spinner rather than dropping to the import form. And
// `initialized` has to hold on that form: AppReadyMarker reads a false as the
// app still loading, so an empty split view kept `data-app-phase` at `loading`
// for as long as it stayed open.
test('a typo alone leaves nothing pending', async () => {
  const view = await open({ showIntraViewLinks: false })
  expect(view.launch).toEqual({ unknown: { showIntraViewLinks: false } })
  expect(view.pendingLaunch).toBeUndefined()
  expect(view.hasSomethingToShow).toBe(false)
  expect(view.showLoading).toBe(false)
  expect(view.showImportForm).toBe(true)
  expect(view.initialized).toBe(true)
})

test('an empty split view is initialized', async () => {
  expect((await open({})).initialized).toBe(true)
})

describe('the rows discriminator', () => {
  const built = {
    type: 'LinearGenomeView',
    header: { show: false },
    displayedRegions: [
      { refName: 'ctgA', start: 0, end: 100, assemblyName: 'volvox' },
    ],
  }

  test('a row carrying `type` is a built snapshot MST restores', async () => {
    const view = await open({ views: [built, built] })
    expect(view.views).toHaveLength(2)
    expect(view.views.map(v => v.launch)).toEqual([undefined, undefined])
    expect(view.views[0]!.displayedRegions).toHaveLength(1)
  })

  test('a row without one is a recipe the launcher opens', async () => {
    const view = await open({ views: PANELS })
    expect(view.views.map(v => v.launch)).toEqual(PANELS)
    expect(view.views[0]!.displayedRegions).toHaveLength(0)
  })

  test('a mixed list is refused whole rather than split', async () => {
    const view = await open({ views: [built, { assembly: 'volvox' }] })
    expect(view.views).toHaveLength(0)
    expect(view.launch?.views).toBeUndefined()
    expect(view.pendingLaunch).toBeUndefined()
    expect(view.showImportForm).toBe(true)
    expect(warnings()).toContain(
      'BreakpointSplitView refused views: the list mixes built view snapshots with recipes to open one, and the rows index against the levels between them. Write all of them one way.',
    )
  })
})

// The launch state rides the snapshot only while there are no panels, so an
// autosave firing mid-load can still rebuild the view. A refused list is the
// state that stays empty, so it is what shows the branch.
test('the launch state persists only while the panels are missing', async () => {
  // postProcessSnapshot narrows `launch` out of the snapshot type, which is the
  // whole point of it; the cast is what lets the test look for it anyway
  const launchOf = (view: BreakpointViewModel) =>
    (getSnapshot(view) as { launch?: unknown }).launch
  const refused = await open({
    views: [{ type: 'LinearGenomeView' }, { assembly: 'volvox' }],
  })
  expect(launchOf(refused)).toBeDefined()
  expect(launchOf(await open({ views: PANELS }))).toBeUndefined()
})

describe('header.show', () => {
  test.each([
    [{}, true],
    [{ showHeader: false }, false],
    [{ showHeader: true }, true],
    [{ header: { show: false } }, false],
    [{ showHeader: false, header: { show: true } }, true],
    [{ showHeader: true, header: { show: false } }, false],
  ])('%j opens with the header %s', async (snap, show) => {
    const view = await open({ views: PANELS, ...snap })
    expect(view.showHeader).toBe(show)
    expect(warnings()).toEqual([])
    expect(getSnapshot(view)).not.toHaveProperty('showHeader')
  })

  test('a panel hides its header unless its recipe shows it', async () => {
    const view = await open({
      views: [
        PANELS[0],
        { ...PANELS[1], header: { overview: { show: false } } },
        { ...PANELS[1], hideHeaderOverview: true },
        { ...PANELS[1], hideHeader: false },
        { ...PANELS[1], header: { show: true } },
      ],
    })
    expect(view.views.map(v => v.showHeader)).toEqual([
      false,
      false,
      false,
      true,
      true,
    ])
    expect(view.views.map(v => v.showHeaderOverview)).toEqual([
      true,
      false,
      false,
      true,
      true,
    ])
  })
})
