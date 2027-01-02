import { getSession } from '@jbrowse/core/util'
import { findMenuItem, sequenceAssembly } from '@jbrowse/display-test-utils'
import { applySnapshot } from '@jbrowse/mobx-state-tree'
import {
  createTestSession,
  createTestSessionAsync,
} from '@jbrowse/web/testUtils'
import { when } from 'mobx'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// self-vs-self layout: both axes show ctgA at bpPerPx=1, offsetPx=0. borderY is
// now derived from the axis labels, so tests read model.viewHeight rather than
// assuming a fixed border.
async function setup({ vviewReversed = false } = {}) {
  const session = (await createTestSessionAsync({
    sessionSnapshot: {
      views: [
        {
          type: 'DotplotView',
          height: 600,
          assemblyNames: ['volvox', 'volvox'],
          hview: {
            bpPerPx: 1,
            offsetPx: 0,
            displayedRegions: [
              { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 },
            ],
          },
          vview: {
            bpPerPx: 1,
            offsetPx: 0,
            displayedRegions: [
              {
                assemblyName: 'volvox',
                refName: 'ctgA',
                start: 0,
                end: 1000,
                reversed: vviewReversed,
              },
            ],
          },
        },
      ],
    },
  })) as any
  session.addAssemblyConf(sequenceAssembly('volvox', { ctgA: 1000 }))
  return session.views[0]
}

test('getHHighlightCoords maps a region to px on the horizontal axis', async () => {
  const model = await setup()
  expect(
    model.getHHighlightCoords({ refName: 'ctgA', start: 100, end: 200 }),
  ).toEqual({ left: 100, width: 100 })
})

test('getVHighlightCoords flips the band into screen space', async () => {
  const model = await setup()
  // top = viewHeight - (left 100 + width 100)
  expect(
    model.getVHighlightCoords({ refName: 'ctgA', start: 100, end: 200 }),
  ).toEqual({ top: model.viewHeight - 200, height: 100 })
})

test('off-axis region returns undefined', async () => {
  const model = await setup()
  expect(
    model.getHHighlightCoords({ refName: 'ctgZ', start: 100, end: 200 }),
  ).toBeUndefined()
  expect(
    model.getVHighlightCoords({ refName: 'ctgZ', start: 100, end: 200 }),
  ).toBeUndefined()
})

// The two axes of a dotplot are two different assemblies, and the pixel lookup
// under these getters compares refNames only — so a `chr1` shared by the target
// and query assemblies used to band BOTH axes for a highlight belonging to one.
function asmConf(name: string, aliases: string[] = []) {
  return {
    ...sequenceAssembly(name, { chr1: 1000 }),
    aliases,
  }
}

async function setupTwoAssemblies() {
  const session = createTestSession() as any
  session.addAssemblyConf(asmConf('hg38', ['GRCh38']))
  session.addAssemblyConf(asmConf('mm10'))
  await session.assemblyManager.waitForAssembly('hg38')
  await session.assemblyManager.waitForAssembly('mm10')
  const region = (assemblyName: string) => ({
    assemblyName,
    refName: 'chr1',
    start: 0,
    end: 1000,
  })
  const view = await session.launchView('DotplotView', {
    height: 600,
    assemblyNames: ['hg38', 'mm10'],
    hview: { bpPerPx: 1, offsetPx: 0, displayedRegions: [region('hg38')] },
    vview: { bpPerPx: 1, offsetPx: 0, displayedRegions: [region('mm10')] },
  })
  view.setWidth(800)
  return view
}

test('a highlight naming one axis assembly does not band the other axis', async () => {
  const model = await setupTwoAssemblies()
  const span = { refName: 'chr1', start: 100, end: 200 }

  expect(
    model.getHHighlightCoords({ ...span, assemblyName: 'hg38' }),
  ).toBeDefined()
  expect(
    model.getVHighlightCoords({ ...span, assemblyName: 'hg38' }),
  ).toBeUndefined()

  expect(
    model.getHHighlightCoords({ ...span, assemblyName: 'mm10' }),
  ).toBeUndefined()
  expect(
    model.getVHighlightCoords({ ...span, assemblyName: 'mm10' }),
  ).toBeDefined()
})

test('an alias of the axis assembly still bands that axis', async () => {
  const model = await setupTwoAssemblies()
  const span = { refName: 'chr1', start: 100, end: 200, assemblyName: 'GRCh38' }
  expect(model.getHHighlightCoords(span)).toBeDefined()
  expect(model.getVHighlightCoords(span)).toBeUndefined()
})

// a region handed to the coords methods may omit it (a session highlight
// never does — coerceHighlight stamps the axis it named, else the h axis)
test('a highlight with no assemblyName bands both axes', async () => {
  const model = await setupTwoAssemblies()
  const span = { refName: 'chr1', start: 100, end: 200 }
  expect(model.getHHighlightCoords(span)).toBeDefined()
  expect(model.getVHighlightCoords(span)).toBeDefined()
})

test('addHighlightFromMouseCoords bands the drag rect on both axes', async () => {
  const model = await setup()
  const { viewHeight } = model
  // drag from (100, viewHeight-200) to (300, viewHeight-400): x-span 100-300 on
  // the h axis, y-span 200-400 on the v axis (which lays out bottom-to-top)
  model.addHighlightFromMouseCoords(
    [100, viewHeight - 200],
    [300, viewHeight - 400],
  )
  expect(model.highlights).toEqual([
    { assemblyName: 'volvox', refName: 'ctgA', start: 100, end: 300 },
    { assemblyName: 'volvox', refName: 'ctgA', start: 200, end: 400 },
  ])
})

test('addHighlightFromMouseCoords clamps a drag past the region edges', async () => {
  const model = await setup()
  const { viewHeight } = model
  // ctgA is 0-1000 at bpPerPx=1, so both ends of this drag run off the region.
  // Both axes are volvox, so the two spans are one region, and the one entry
  // bands both axes
  model.addHighlightFromMouseCoords(
    [-50, viewHeight + 50],
    [1200, viewHeight - 1200],
  )
  expect(model.highlights).toEqual([
    { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 },
  ])
})

// auto-diagonalize reverses query regions, so the vertical axis routinely has
// them. bp then decreases with screen position, and taking the drag's ends in
// gesture order emitted start > end — a backwards region that gets persisted.
test('addHighlightFromMouseCoords orders the band on a reversed region', async () => {
  const model = await setup({ vviewReversed: true })
  const { viewHeight } = model
  model.addHighlightFromMouseCoords(
    [100, viewHeight - 200],
    [300, viewHeight - 400],
  )
  for (const h of model.highlights) {
    expect(h.start).toBeLessThan(h.end)
  }
  // the reversed axis maps px 200..400 to bp 600..800 (1000 - px)
  expect(model.highlights[1]).toEqual({
    assemblyName: 'volvox',
    refName: 'ctgA',
    start: 600,
    end: 800,
  })
})

// Two regions on the h axis, the first reversed — the shape auto-diagonalize
// leaves behind. A drag that runs off the first region and into the second is
// clamped to the edge of the one it started in, and on a reversed region that
// edge is `start`: bp decreases as the drag travels right. Clamping to `end`
// unconditionally banded the complement of what was selected.
async function setupTwoHRegions() {
  const session = (await createTestSessionAsync({
    sessionSnapshot: {
      views: [
        {
          type: 'DotplotView',
          height: 600,
          assemblyNames: ['volvox', 'volvox'],
          hview: {
            bpPerPx: 1,
            offsetPx: 0,
            displayedRegions: [
              {
                assemblyName: 'volvox',
                refName: 'ctgA',
                start: 0,
                end: 1000,
                reversed: true,
              },
              { assemblyName: 'volvox', refName: 'ctgB', start: 0, end: 1000 },
            ],
          },
          vview: {
            bpPerPx: 1,
            offsetPx: 0,
            displayedRegions: [
              { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 },
            ],
          },
        },
      ],
    },
  })) as any
  return session.views[0]
}

test('a drag off a reversed region clamps to the edge it was heading for', async () => {
  const model = await setupTwoHRegions()
  const { viewHeight } = model
  // px 800 is bp 200 of the reversed ctgA; px 1500 is inside ctgB
  model.addHighlightFromMouseCoords([800, viewHeight - 100], [1500, 0])
  expect(model.highlights[0]).toEqual({
    assemblyName: 'volvox',
    refName: 'ctgA',
    start: 0,
    end: 200,
  })
})

// Wheel zoom anchors on a plot-area point in the same top-down component px the
// drag handlers use, and the flip into the bottom-up vertical axis is the
// model's — the handler used to do it against a separately measured element
// height, which is the grid cell (it grows when an error banner appears), not
// the plot.
test('zoomAt zooms both axes and holds the locus under the anchor', async () => {
  const model = await setup()
  const { viewHeight } = model
  const anchor: [number, number] = [200, viewHeight - 300]
  const before = {
    x: model.hview.pxToBp(anchor[0]).coord0,
    y: model.vview.pxToBp(viewHeight - anchor[1]).coord0,
  }

  model.zoomAt(0.5, anchor)

  // one factor for both axes, which is what keeps wheel zoom ratio-preserving
  expect(model.hview.bpPerPx).toBe(0.5)
  expect(model.vview.bpPerPx).toBe(0.5)
  // offsetPx rounds to whole px, so the anchored locus can drift by under a px
  expect(model.hview.pxToBp(anchor[0]).coord0).toBeCloseTo(before.x, 0)
  expect(model.vview.pxToBp(viewHeight - anchor[1]).coord0).toBeCloseTo(
    before.y,
    0,
  )
})

// Turning the lock on squares the axes through the autorun alone — the menu
// checkbox used to call squareView() as well, which re-ran it over
// already-equal axes and re-centered them through centerAt's offsetPx rounding.
test('locking the aspect ratio squares the axes on its own', async () => {
  const model = await setup()
  model.setWidth(800)
  model.hview.setBpPerPx(2)
  expect(model.hview.bpPerPx).not.toBe(model.vview.bpPerPx)

  model.setRatio(1)
  expect(model.hview.bpPerPx).toBe(model.vview.bpPerPx)

  // and it keeps them squared as one axis is zoomed independently
  model.vview.setBpPerPx(4)
  expect(model.hview.bpPerPx).toBe(model.vview.bpPerPx)
})

// A locked plot runs both axes at ONE bpPerPx, and it has to be the larger of
// the two fits for the longer genome to fit at all — which is legitimately past
// the shorter axis' own. Clamping each axis to its own instead pulled the
// shorter one back in while the longer one held, and the lock autorun then
// squared the pair to the average of the two.
async function setupUnequalAxes() {
  const session = (await createTestSessionAsync({
    sessionSnapshot: {
      views: [
        {
          type: 'DotplotView',
          height: 600,
          assemblyNames: ['volvox', 'volvox'],
          hview: {
            bpPerPx: 1,
            offsetPx: 0,
            displayedRegions: [
              {
                assemblyName: 'volvox',
                refName: 'ctgA',
                start: 0,
                end: 100000,
              },
            ],
          },
          vview: {
            bpPerPx: 1,
            offsetPx: 0,
            displayedRegions: [
              {
                assemblyName: 'volvox',
                refName: 'ctgA',
                start: 0,
                end: 400000,
              },
            ],
          },
        },
      ],
    },
  })) as any
  const view = session.views[0]
  view.setWidth(800)
  view.setRatio(1)
  view.showAllRegions()
  return view
}

test('zooming out on a locked plot at full extent does nothing', async () => {
  const model = await setupUnequalAxes()
  const full = model.hview.bpPerPx
  // the shared fit is the longer genome's, past the h axis' own
  expect(full).toBe(model.vview.fitBpPerPx)
  expect(full).toBeGreaterThan(model.hview.fitBpPerPx)

  model.zoomOut()

  // it used to clamp the h axis to its own fit and land the pair on the average
  // of the two — so a click meaning "show me more" showed less
  expect(model.hview.bpPerPx).toBe(full)
  expect(model.vview.bpPerPx).toBe(full)
})

test('a locked plot zooms back out to the full extent it started at', async () => {
  const model = await setupUnequalAxes()
  const full = model.hview.bpPerPx
  for (let i = 0; i < 3; i++) {
    model.zoomIn()
  }
  expect(model.hview.bpPerPx).toBeLessThan(full)
  for (let i = 0; i < 8; i++) {
    model.zoomOut()
  }
  // showAllRegions was the only way back: the pair converged on the average of
  // the two fits and no number of clicks moved it
  expect(model.hview.bpPerPx).toBe(full)
  expect(model.vview.bpPerPx).toBe(full)
})

test('an unlocked plot still stops each axis at its own fit', async () => {
  const model = await setupUnequalAxes()
  model.setRatio(undefined)
  for (let i = 0; i < 8; i++) {
    model.zoomOut()
  }
  expect(model.hview.bpPerPx).toBe(model.hview.fitBpPerPx)
  expect(model.vview.bpPerPx).toBe(model.vview.fitBpPerPx)
})

// The plot is wider than it is tall, so fitting the same bp span to each axis'
// own length gives two zooms, and the lock then averaged them: the shorter axis
// came out cropped to part of the box the user drew.
test('a box zoom on a locked plot keeps the whole box on both axes', async () => {
  const model = await setup()
  model.setWidth(800)
  model.setRatio(1)
  const { viewHeight } = model
  expect(model.viewWidth).not.toBe(viewHeight)

  model.zoomInToMouseCoords([100, viewHeight - 100], [300, viewHeight - 300])

  const { hview, vview } = model
  expect(hview.bpPerPx).toBe(vview.bpPerPx)
  expect(hview.pxToBp(0).coord0).toBeLessThanOrEqual(100)
  expect(hview.pxToBp(model.viewWidth).coord0).toBeGreaterThanOrEqual(299)
  expect(vview.pxToBp(0).coord0).toBeLessThanOrEqual(100)
  expect(vview.pxToBp(viewHeight).coord0).toBeGreaterThanOrEqual(299)
})

test('a drag under the 3px threshold adds no highlight', async () => {
  const model = await setup()
  model.addHighlightFromMouseCoords([100, 100], [102, 102])
  expect(model.highlights).toHaveLength(0)
})

test('settled gates on autoDiagonalize completion when requested', async () => {
  const model = await setup()
  model.markCanvasDrawn()
  // nothing requested: settled once the canvas is drawn (no displays loading)
  expect(model.settled).toBe(true)

  // an init-time reorder is requested: the plot is NOT done until it completes,
  // so a screenshot/browser-test can't capture the pre-diagonalize plot
  model.beginAutoDiagonalize(true)
  expect(model.settled).toBe(false)

  // reorder resolved successfully: settled is released
  model.finishAutoDiagonalize()
  expect(model.settled).toBe(true)
})

// Each init apply re-declares the gate. Without that, a superseded init that
// requested a reorder and then skipped it leaves it raised with nothing coming,
// and `settled` never fires again — a capture hangs instead of failing.
test('a following init re-declares the autoDiagonalize gate', async () => {
  const model = await setup()
  model.markCanvasDrawn()

  model.beginAutoDiagonalize(true)
  expect(model.settled).toBe(false)

  // superseded by an init that wants no reorder: the request is withdrawn
  model.beginAutoDiagonalize(false)
  expect(model.settled).toBe(true)

  // and a completed pass can't satisfy the gate for the next requesting init,
  // which would let a capture commit the new, un-reordered plot
  model.finishAutoDiagonalize()
  model.beginAutoDiagonalize(true)
  expect(model.settled).toBe(false)
})

// An init that hasn't been applied yet means the tracks it names don't exist,
// and a plot with no displays settles vacuously — so the gate has to hold on
// `init` itself, not just on what the displays report.
test('settled gates on an unapplied init', async () => {
  const model = await setup()
  model.markCanvasDrawn()
  expect(model.settled).toBe(true)

  // no width in this fixture, so the init autorun never fires and this stays
  // pending — the same state the real apply passes through
  model.setLaunch({ views: [{ assembly: 'volvox' }, { assembly: 'volvox' }] })
  expect(model.settled).toBe(false)
})

// One assemblyName leaves the vertical axis with no regions —
// initializeDisplayedRegions walks the two axes in step with the array — so
// `initialized` never comes true and the view used to sit on "Loading" forever
// with the assembly it was waiting for already loaded
test('a snapshot naming one assembly says so instead of spinning', async () => {
  const session = (await createTestSessionAsync({
    sessionSnapshot: {
      views: [{ type: 'DotplotView', height: 600, assemblyNames: ['volvox'] }],
    },
  })) as any
  const model = session.views[0]
  expect(`${model.error}`).toContain('exactly two assemblyNames')
  // an error is the import form with a banner, never the loading screen
  expect(model.showImportForm).toBe(true)
  expect(model.showLoading).toBe(false)
})

test('two assemblyNames is not an error, and neither is none', async () => {
  expect((await setup()).error).toBeFalsy()
  const session = (await createTestSessionAsync({
    sessionSnapshot: { views: [{ type: 'DotplotView' }] },
  })) as any
  // no names at all is the import form, not a malformed view
  expect(session.views[0].error).toBeFalsy()
})

// "Return to import form" is the one route to the form that isn't a submit, so
// it was the one that left the previous submit's banner standing over a form
// with nothing wrong with it.
test('returning to the import form drops the banner with the view', async () => {
  const model = await setup()
  expect(findMenuItem(model.menuItems(), 'Export image...')).toBeDefined()
  model.setError(new Error('could not resolve track'))
  expect(model.showImportForm).toBe(true)
  expect(model.menuItems()).toEqual([])

  model.clearView()

  expect(model.error).toBeFalsy()
  expect(model.showImportForm).toBe(true)
  expect(model.assemblyNames).toHaveLength(0)
})

test('returning to the import form drops the picks', async () => {
  const model = await setup()
  model.togglePickedOut('query', 'ctgA')
  model.clearView()
  expect(model.pickedOut).toEqual([])

  model.togglePickedOut('query', 'ctgA')
  model.setColorField('strand')
  model.clearView()
  model.setColorField('query')
  expect(model.pickedOut).toEqual([])
})

test('the plot draws the session highlights on its axes, and keeps them past a return to the import form', async () => {
  const model = await setup()
  const session = getSession(model)
  const h = { refName: 'ctgA', start: 0, end: 10, assemblyName: 'volvox' }
  session.addHighlight(h)
  session.addHighlight({ ...h, assemblyName: 'otherAssembly' })
  expect(model.highlights).toEqual([h])

  model.clearView()
  expect(model.highlights).toEqual([])
  expect(session.highlights).toHaveLength(2)
})

test('each axis bounds its scroll by its own plot dimension', async () => {
  const model = await setup()
  model.setWidth(800)
  expect(model.hview.minOffset).toBe(30 - model.viewWidth)
  expect(model.vview.minOffset).toBe(30 - model.viewHeight)
})

test('a dragged rect opens a synteny view whose rows span it at full width', async () => {
  const model = await setup()
  model.setWidth(800)
  const launchView = jest
    .spyOn(getSession(model), 'launchView')
    .mockResolvedValue(undefined as never)
  const y = (bp: number) => model.viewHeight - bp
  model.launchLinearSyntenyView([100, y(600)], [300, y(200)])
  const [type, snap] = launchView.mock.calls[0]!
  expect(type).toBe('LinearSyntenyView')
  const [top, bottom] = (
    snap as { views: { bpPerPx: number; offsetPx: number }[] }
  ).views
  expect(top!.bpPerPx * 800).toBeCloseTo(200)
  expect(top!.offsetPx * top!.bpPerPx).toBeCloseTo(100, 0)
  expect(bottom!.bpPerPx * 800).toBeCloseTo(400)
  expect(bottom!.offsetPx * bottom!.bpPerPx).toBeCloseTo(200, 0)
})

test('the synteny view a dragged rect opens paints and filters as the plot does', async () => {
  const model = await setup()
  model.setWidth(800)
  model.setColorField('query')
  model.setTrackColor('t1', '#123456')
  model.setHideUnlabelled(true)
  model.setLowerBound('length', 500)
  model.setResolution('coarse')
  const session = getSession(model) as unknown as { views: unknown[] }
  model.launchLinearSyntenyView([100, 100], [300, 300])
  await when(() => session.views.length === 2)
  const synteny = session.views[1] as typeof model
  expect(synteny.colorField).toBe('query')
  expect(synteny.trackColors.get('t1')).toBe('#123456')
  expect(synteny.hideUnlabelled).toBe(true)
  expect(synteny.minLength).toBe(500)
  expect(synteny.resolution).toBe('coarse')
})

// a read-vs-ref plot's track carries its config itself (ADR-084)
test('a track with an inline config goes along to the synteny view', async () => {
  const model = await setup()
  model.setWidth(800)
  await model.launchTrack('inline', {
    inlineConf: {
      type: 'SyntenyTrack',
      trackId: 'inline',
      name: 'read vs ref',
      assemblyNames: ['volvox', 'volvox'],
      adapter: { type: 'FromConfigAdapter', features: [] },
    },
  })
  const session = getSession(model) as any
  model.launchLinearSyntenyView([100, 100], [300, 300])
  await when(() => session.views.length === 2)
  const [track] = session.views[1].levels[0].tracks
  expect(track.configuration.trackId).toBe('inline')
  expect(track.displays[0].configuration.displayId).toBe(
    'inline-LinearSyntenyDisplay',
  )
})

test('closing a view leaves a temporary assembly another open view is on', async () => {
  const model = await setup()
  const session = getSession(model) as any
  session.addTemporaryAssembly(sequenceAssembly('read', { read: 100 }))
  const names = () => session.temporaryAssemblies.map((a: any) => a.name)
  const spec = { assemblyNames: ['volvox', 'read'] }
  const first = await session.launchView('DotplotView', spec)
  const second = await session.launchView('DotplotView', spec)
  session.removeView(first)
  expect(names()).toEqual(['read'])
  session.removeView(second)
  expect(names()).toEqual([])
})

test('clearing the session views together gives their temporary assembly back', async () => {
  const model = await setup()
  const session = getSession(model) as any
  session.addTemporaryAssembly(sequenceAssembly('read', { read: 100 }))
  const spec = { assemblyNames: ['volvox', 'read'] }
  await session.launchView('DotplotView', spec)
  await session.launchView('DotplotView', spec)
  applySnapshot(session.views, [])
  expect(session.temporaryAssemblies).toHaveLength(0)
})

test('hiding tick labels gives their margin back to the plot', async () => {
  const region = {
    assemblyName: 'volvox',
    refName: 'ctgA',
    start: 0,
    end: 12_345_678,
  }
  const session = (await createTestSessionAsync({
    sessionSnapshot: {
      views: [
        {
          type: 'DotplotView',
          height: 600,
          assemblyNames: ['volvox', 'volvox'],
          hview: { bpPerPx: 1, offsetPx: 0, displayedRegions: [region] },
          vview: { bpPerPx: 1, offsetPx: 0, displayedRegions: [region] },
        },
      ],
    },
  })) as any
  const model = session.views[0]
  const { borderX, borderY } = model
  model.setAxisLabels(false)
  expect(model.borderX).toBeLessThan(borderX)
  expect(model.borderY).toBeLessThan(borderY)
})
