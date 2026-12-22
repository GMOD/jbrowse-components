import PluginManager from '@jbrowse/core/PluginManager'
import { polarToCartesian } from '@jbrowse/core/util'
import TimeTraveller from '@jbrowse/core/util/TimeTraveller'
import { getSnapshot, types } from '@jbrowse/mobx-state-tree'

import stateModelFactory from './model.ts'
import { figureGutterPx, maxLabelGutterPx } from './rulerLabels.ts'
import { bpToRadians } from './slices.ts'

import type { Region } from '@jbrowse/core/util/types'

const resizeHandlePx = 6

function region(refName: string, length: number): Region {
  return { assemblyName: 'test', refName, start: 0, end: length }
}

// the smallest tree the view can live in: getSession only looks for a parent
// carrying rpcManager + configuration, and the view itself only asks the
// assembly manager whether its assembly finished loading
function mountView(snapshot: Record<string, unknown> = {}) {
  const pluginManager = new PluginManager()
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const Session = types
    .model('Session', {
      view: stateModelFactory(pluginManager),
    })
    .volatile(() => ({
      rpcManager: {},
      configuration: {},
      assemblyManager: {
        get: () => ({ initialized: true, isCircularRefName: () => false }),
      },
    }))
  return Session.create({ view: { type: 'CircularView', ...snapshot } }).view
}

function createView({
  regions,
  width = 800,
  height = 400,
}: {
  regions: Region[]
  width?: number
  height?: number
}) {
  const view = mountView()
  view.setWidth(width)
  view.setHeight(height)
  view.setDisplayedRegions(regions)
  return view
}

test('a chromosome answers as far out as its own label, not the longest', () => {
  const view = createView({
    regions: [
      ...Array.from({ length: 23 }, (_, i) => region(`${i + 1}`, 50_000_000)),
      region('chr17_KI270729v1_random', 50_000_000),
    ],
    height: 800,
  })
  const reaches = (index: number, px: number) => {
    const { startRadians, endRadians } = view.staticSlices[index]!
    return view.bandAt(
      ...polarToCartesian(
        view.radiusPx + px,
        (startRadians + endRadians) / 2 + view.offsetRadians,
      ),
    )
  }
  expect(reaches(0, 30)).toBe(view.staticSlices[0]!.key)
  expect(reaches(0, 100)).toBeUndefined()
  expect(reaches(23, 100)).toBe(view.staticSlices[23]!.key)
})

test('a fitted figure exactly fills the smaller dimension of its box', () => {
  const view = createView({ regions: [region('chr1', 1_000_000)] })
  expect(view.figureSize).toBeCloseTo(400)
})

// the inter-slice gaps are part of the circumference, so a figure fitted
// without budgeting for them overshoots its box by sliceCount*spacingPx/PI and
// gets clipped — with 24 chromosomes that is ~76px off the bottom
test('the inter-slice gaps come out of the fit budget', () => {
  const view = createView({
    regions: Array.from({ length: 24 }, (_, i) =>
      region(`chr${i + 1}`, 50_000_000),
    ),
  })
  expect(view.staticSlices).toHaveLength(24)
  expect(view.figureSize).toBeCloseTo(400)
})

// contigs too narrow to see collapse into elision slices, so the number of
// gaps to budget for is not the number of displayed regions, and only settles
// once bpPerPx does
test('the fit accounts for regions elided at the fitted zoom', () => {
  const view = createView({
    regions: [
      region('chr1', 50_000_000),
      region('chr2', 50_000_000),
      ...Array.from({ length: 100 }, (_, i) => region(`scaffold${i}`, 1000)),
    ],
  })
  expect(view.staticSlices.length).toBeLessThan(102)
  expect(view.figureSize).toBeCloseTo(400)
})

// the mirrored second genome lists its unplaced contigs first, straight after
// the first genome's
test('an elided run stops at the assembly boundary', () => {
  const view = createView({
    regions: [
      region('chr1', 50_000_000),
      region('scaffoldA1', 1000),
      region('scaffoldA2', 1000),
      { ...region('scaffoldB1', 1000), assemblyName: 'other' },
      { ...region('scaffoldB2', 1000), assemblyName: 'other' },
      { ...region('chr1', 50_000_000), assemblyName: 'other' },
    ],
  })
  expect(
    view.elidedRegions.map(r =>
      r.elided ? r.regions.map(x => x.assemblyName) : r.assemblyName,
    ),
  ).toEqual(['test', ['test', 'test'], ['other', 'other'], 'other'])
})

test('a taller-than-wide box fits to its width', () => {
  const view = createView({
    regions: [region('chr1', 1_000_000)],
    width: 300,
    height: 900,
  })
  expect(view.figureSize).toBeCloseTo(300)
})

test('the figure is centered in the box', () => {
  const view = createView({ regions: [region('chr1', 1_000_000)] })
  const [originX, originY] = view.figureOriginXY
  expect(originX).toBeCloseTo((800 - 400) / 2)
  expect(originY).toBeCloseTo(0)
})

// The SV inspector's circular pane: a full-height column beside the
// spreadsheet, so the fit is width-bound and every spare pixel is vertical.
// Split evenly the plot floats in the middle of its own pane.
test('a taller-than-wide box hangs the figure from the top', () => {
  const view = createView({
    regions: [region('chr1', 1_000_000)],
    width: 300,
    height: 900,
  })
  expect(view.figureSize).toBeCloseTo(300)
  const [originX, originY] = view.figureOriginXY
  expect(originX).toBeCloseTo(0)
  expect(originY).toBe(0)
})

// The top-hang belongs to the tall pane and nowhere else. A WIDE box has
// vertical slack too as soon as the user zooms out below the fit, and hanging
// from the top there pinned a shrinking circle to the top edge with half the box
// blank underneath.
test('a wider-than-tall box keeps the figure centered when zoomed out', () => {
  const view = createView({ regions: [region('chr1', 1_000_000)] })
  view.zoomOutButton()
  view.zoomOutButton()
  view.zoomOutButton()
  const [, originY] = view.figureOriginXY
  expect(view.figureSize).toBeLessThan(view.height / 1.5)
  expect(originY).toBeCloseTo((view.height - view.figureSize) / 2)
})

// and the tall pane still hangs, which is the whole reason the rule exists
test('a taller-than-wide box still hangs the figure from the top zoomed out', () => {
  const view = createView({
    regions: [region('chr1', 1_000_000)],
    width: 300,
    height: 900,
  })
  view.zoomOutButton()
  const [, originY] = view.figureOriginXY
  expect(view.figureSize).toBeLessThan(300)
  expect(originY).toBe(0)
})

// and the case the centering is still there for: a figure bigger than its box
// overflows top and bottom equally rather than only off the bottom.
//
// Reached by zooming rather than by shrinking the box. A short box used to
// produce an oversized figure on its own, because a fixed 80px of padding took
// the whole half-box and left the radius on its `minimumRadiusPx` floor — which
// was the bug `effectivePaddingPx` fixes, not a case worth keeping as a
// fixture. Zooming past the box is the way a reader actually gets here.
test('a figure bigger than its box still overflows evenly', () => {
  const view = createView({ regions: [region('chr1', 1_000_000)] })
  view.setBpPerPx(view.bpPerPx / 4)
  const [, originY] = view.figureOriginXY
  expect(view.figureSize).toBeGreaterThan(view.height)
  expect(originY).toBeCloseTo((view.height - view.figureSize) / 2)
  expect(originY).toBeLessThan(0)
})

// zooming toward a point keeps the base under the cursor under the cursor, on
// a chromosome past a gap too, whose angle moves as the gap takes less of the
// circle.
//
// The tall box is its own case, and the default 800x400 hides it: there the
// figure exactly fills the height, so it is bigger than the box the moment you
// zoom in and the middle stays put. In a box TALLER than the figure the figure
// hangs from the top, so growing it slides the circle's middle down by half the
// growth — compensating only the cursor offset dragged the drawing down with it,
// in exactly the SV inspector pane the top-hang was added for.
test.each([
  { width: 800, height: 400 },
  { width: 300, height: 900 },
])('zoomToPoint holds a base still in $width×$height', ({ width, height }) => {
  const view = createView({
    regions: [region('chr1', 1_000_000), region('chr2', 300_000)],
    width,
    height,
  })
  const screenXY = () => {
    const [cx, cy] = view.circleCenterXY
    const [, chr2] = view.staticSlices
    const [dx, dy] = polarToCartesian(
      view.radiusPx,
      bpToRadians(chr2!, 100_000) + view.offsetRadians,
    )
    return { dx, dy, x: cx + dx, y: cy + dy }
  }
  const before = screenXY()
  const oldRadiusPx = view.radiusPx
  view.zoomToPoint(view.bpPerPx / 2, before.dx, before.dy)
  expect(view.radiusPx).toBeGreaterThan(oldRadiusPx)
  const after = screenXY()
  expect(after.x).toBeCloseTo(before.x)
  expect(after.y).toBeCloseTo(before.y)
})

// and the tall case is only a test of anything while the grown figure is STILL
// inside its box — once it overflows, the middle is pinned again and the bug
// this covers cannot show
test('the tall-box zoom above stays inside the box', () => {
  const view = createView({
    regions: [region('chr1', 1_000_000)],
    width: 300,
    height: 900,
  })
  view.zoomToPoint(view.bpPerPx / 2, 0, 0)
  expect(view.figureSize).toBeGreaterThan(300)
  expect(view.figureSize).toBeLessThan(900)
})

// where the rim point at `angle` sits in the view's box
function rimAt(view: ReturnType<typeof createView>, angle: number) {
  const [cx, cy] = view.circleCenterXY
  return [
    cx + view.radiusPx * Math.cos(angle),
    cy + view.radiusPx * Math.sin(angle),
  ] as const
}

// zooming on the circle's middle took the ruler and every ring off screen
// within four clicks, and left a circle with no chords blank
test.each([
  { width: 800, height: 400 },
  { width: 300, height: 900 },
])(
  'the zoom in button keeps the top of the rim in place in $width×$height',
  ({ width, height }) => {
    const view = createView({
      regions: [region('chr1', 1_000_000)],
      width,
      height,
    })
    const [x, y] = rimAt(view, -Math.PI / 2)
    const fitRadiusPx = view.radiusPx
    for (let i = 0; i < 6; i++) {
      view.zoomInButton()
    }
    expect(view.radiusPx).toBeGreaterThan(fitRadiusPx * 7)
    const [afterX, afterY] = rimAt(view, -Math.PI / 2)
    expect(afterX).toBeCloseTo(x)
    expect(afterY).toBeCloseTo(y)
  },
)

// The gaps' shrinking share slides a turned circle a few px sideways as it
// zooms, and a zoom out lands a rounding error short of the fitted scale
describe.each([
  { width: 800, height: 400 },
  { width: 300, height: 900 },
  { width: 400, height: 600 },
])('the buttons on a genome in $width×$height', ({ width, height }) => {
  const megabases = [
    249, 242, 198, 190, 182, 171, 159, 145, 138, 134, 135, 133, 114, 107, 102,
    90, 83, 80, 59, 64, 47, 51, 156, 57,
  ]
  test.each([0, 1, 4, 9])(
    'turned %i times keep the rim in view, and return to the fit',
    turns => {
      const view = createView({
        regions: megabases.map((mb, i) => region(`chr${i + 1}`, mb * 1e6)),
        width,
        height,
      })
      for (let i = 0; i < turns; i++) {
        view.rotateClockwiseButton()
      }
      const fitted = view.circleCenterXY
      for (let i = 0; i < 9; i++) {
        view.zoomInButton()
        const [cx, cy] = view.circleCenterXY
        const topY = cy - view.radiusPx
        expect(topY).toBeGreaterThanOrEqual(0)
        expect(topY).toBeLessThan(height / 2)
        expect(Math.abs(cx - width / 2)).toBeLessThan(view.radiusPx / 4)
      }
      for (let i = 0; i < 9; i++) {
        view.zoomOutButton()
      }
      expect(view.circleCenterXY).toEqual(fitted)
    },
  )
})

test('a rotate button on a large circle carries the rim half the view', () => {
  const view = createView({ regions: [region('chr1', 1_000_000)] })
  view.setBpPerPx(view.minBpPerPx)
  const before = view.offsetRadians
  view.rotateClockwiseButton()
  expect((view.offsetRadians - before) * view.radiusPx).toBeCloseTo(200)
  view.rotateCounterClockwiseButton()
  expect(view.offsetRadians).toBeCloseTo(before)
})

test('zooming back out by the button centers the circle again', () => {
  const view = createView({ regions: [region('chr1', 1_000_000)] })
  view.zoomToPoint(view.bpPerPx / 3, view.radiusPx, 0)
  for (let i = 0; i < 6; i++) {
    view.zoomOutButton()
  }
  expect(view.circleCenterXY).toEqual([400, 200])
})

test.each(['zoomInButton', 'zoomOutButton'] as const)(
  '%s after a zoom to the cursor on the rim holds that rim still',
  button => {
    const view = createView({ regions: [region('chr1', 1_000_000)] })
    view.zoomToPoint(view.bpPerPx / 8, view.radiusPx, 0)
    const [x, y] = rimAt(view, 0)
    const oldRadiusPx = view.radiusPx
    view[button]()
    expect(view.radiusPx).not.toBeCloseTo(oldRadiusPx)
    const [cx, cy] = view.circleCenterXY
    // to the half px, since the button holds the nearest rim, not this point
    expect(Math.hypot(x - cx, y - cy)).toBeCloseTo(view.radiusPx, 0)
  },
)

test.each(['zoomInButton', 'zoomOutButton'] as const)(
  '%s after a zoom to a chord holds the view middle still',
  button => {
    const view = createView({ regions: [region('chr1', 1_000_000)] })
    view.zoomToPoint(view.bpPerPx / 20, 50, -20)
    const figurePointAtMiddle = () => {
      const [cx, cy] = view.circleCenterXY
      return [
        (view.width / 2 - cx) / view.radiusPx,
        (view.height / 2 - cy) / view.radiusPx,
      ]
    }
    const [beforeX, beforeY] = figurePointAtMiddle()
    const oldRadiusPx = view.radiusPx
    view[button]()
    expect(view.radiusPx).not.toBeCloseTo(oldRadiusPx)
    const [afterX, afterY] = figurePointAtMiddle()
    expect(afterX).toBeCloseTo(beforeX!)
    expect(afterY).toBeCloseTo(beforeY!)
  },
)

// without the pan, a zoomed circle opened again on the blank middle of itself
test('a zoomed circle opened again shows what it was zoomed to', () => {
  const regions = [region('chr1', 1_000_000), region('chr2', 1_000_000)]
  const view = createView({ regions })
  view.zoomInButton()
  view.zoomToPoint(view.bpPerPx / 8, 150, -100)

  const [x, y] = view.circleCenterXY

  const reopened = mountView(getSnapshot(view))
  reopened.setWidth(800)
  expect(reopened.radiusPx).toBeCloseTo(view.radiusPx)
  expect(reopened.circleCenterXY[0]).toBeCloseTo(x)
  expect(reopened.circleCenterXY[1]).toBeCloseTo(y)

  // a wider window has the same place in its middle
  reopened.setWidth(1200)
  expect(reopened.circleCenterXY[0]).toBeCloseTo(x + 200)
  expect(reopened.circleCenterXY[1]).toBeCloseTo(y)
})

describe('undo', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
  })

  function viewWithHistory() {
    const view = createView({
      regions: [region('chr1', 1_000_000), region('chr2', 1_000_000)],
    })
    const undo = TimeTraveller.create({}, { targetStore: view })
    undo.initialize()
    return { view, undo }
  }
  // the history records once the view has been still for a while
  const settle = () => {
    jest.advanceTimersByTime(1000)
  }

  test('takes the circle back to where it was', () => {
    const { view, undo } = viewWithHistory()
    view.zoomToPoint(view.bpPerPx / 4, 150, -100)
    settle()
    const [x, y] = view.circleCenterXY
    view.resetView()
    settle()
    undo.undo()
    expect(view.circleCenterXY[0]).toBeCloseTo(x)
    expect(view.circleCenterXY[1]).toBeCloseTo(y)
  })

  test('still reaches an edit made before any number of zooms', () => {
    const { view, undo } = viewWithHistory()
    view.filterRegions(r => r.refName === 'chr1')
    settle()
    for (let i = 0; i < 25; i++) {
      view.resetView()
      settle()
      view.zoomToPoint(view.bpPerPx / 4, 150, -100)
      settle()
    }
    while (undo.canUndo) {
      undo.undo()
    }
    expect(view.displayedRegions).toHaveLength(2)
  })
})

describe('a fitted circle keeps to its box', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
  })

  test('through an undo across a resize, which leaves the redo', () => {
    const view = createView({
      regions: [region('chr1', 1_000_000), region('chr2', 1_000_000)],
    })
    const undo = TimeTraveller.create({}, { targetStore: view })
    undo.initialize()
    view.filterRegions(r => r.refName === 'chr1')
    jest.advanceTimersByTime(1000)
    view.setWidth(250)
    undo.undo()
    jest.advanceTimersByTime(1000)
    expect(view.displayedRegions).toHaveLength(2)
    expect(view.figureSize).toBeCloseTo(250)
    expect(undo.canRedo).toBe(true)
  })
})

test('zooming in and back out by the buttons fits the box again', () => {
  const view = createView({
    regions: [region('chr1', 3_000_000), region('chr2', 1_000_000)],
  })
  for (let i = 0; i < 5; i++) {
    view.zoomInButton()
  }
  for (let i = 0; i < 5; i++) {
    view.zoomOutButton()
  }
  view.setWidth(250)
  expect(view.figureSize).toBeCloseTo(250)
})

test('resetView refits and clears the zoom-to-cursor pan', () => {
  const view = createView({ regions: [region('chr1', 1_000_000)] })
  view.zoomToPoint(view.bpPerPx / 4, 100, 0)
  expect(view.autoFit).toBe(false)
  expect(view.panX).not.toBe(0)

  view.resetView()
  expect(view.autoFit).toBe(true)
  expect(view.panX).toBe(0)
  expect(view.panY).toBe(0)
  expect(view.figureSize).toBeCloseTo(400)
})

// A restored session hands the view its `displayedRegions` before anything has
// measured it, and the SvInspectorView then sizes the circle's height in one
// autorun while sizing its width in another that only runs when the circle is
// actually shown. So `setHeight` lands first, `autoFit` calls `fitToWindow`,
// and `self.width` throws by design because nothing has set volatileWidth —
// surfacing as an uncaught mobx reaction error ("SvInspectorView height
// binding") that kills the binding, leaving the subviews unsized.
test('height before width does not throw, and the fit lands once width arrives', () => {
  const pluginManager = new PluginManager()
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const Session = types
    .model('Session', {
      view: stateModelFactory(pluginManager),
    })
    .volatile(() => ({
      rpcManager: {},
      configuration: {},
      assemblyManager: {
        get: () => ({ initialized: true, isCircularRefName: () => false }),
      },
    }))
  const { view } = Session.create({ view: { type: 'CircularView' } })

  // the restored-session order: regions, then height, with no width yet
  view.setDisplayedRegions([region('chr1', 1_000_000)])
  expect(view.autoFit).toBe(true)
  expect(() => {
    view.setHeight(400)
  }).not.toThrow()

  // deferred, not skipped: the measurement arriving is what performs the fit
  view.setWidth(800)
  expect(view.figureSize).toBeCloseTo(400)
})

// `paddingPx` and `spacingPx` are fixed pixel counts sized for a circle with a
// window to itself, and both come out of the radius. In a narrow pane — the SV
// inspector's circle gets about a third of the width — they took most of it.
describe('the fixed-pixel geometry gives way in a small box', () => {
  const chromosomes = Array.from({ length: 24 }, (_, i) =>
    region(`chr${i + 1}`, 130_000_000),
  )

  test('a roomy circle keeps its declared spacing, and pads for its labels alone', () => {
    const view = createView({ regions: chromosomes, width: 800, height: 800 })
    expect(view.effectivePaddingPx).toBe(
      maxLabelGutterPx(chromosomes.map(r => r.refName)) + resizeHandlePx,
    )
    expect(view.ring.spacingPx).toBe(view.spacingPx)
  })

  test('a narrow pane draws a bigger circle than the fixed padding allowed', () => {
    const small = createView({ regions: chromosomes, width: 475, height: 316 })
    // beats what a flat 80px left it, which is the whole complaint
    expect(small.radiusPx).toBeGreaterThan(316 / 2 - 80)
    // and gives way all the way down to what its labels reach
    expect(small.effectivePaddingPx).toBe(
      maxLabelGutterPx(chromosomes.map(r => r.refName)) + resizeHandlePx,
    )
  })

  test('the inter-chromosome gaps cannot take a quarter of the ring', () => {
    const small = createView({ regions: chromosomes, width: 475, height: 316 })
    const gaps = chromosomes.length * small.ring.spacingPx
    expect(gaps / small.circumferencePx).toBeLessThan(0.26)
  })

  // the fit and the zoom-out clamp read one limit, and the gaps are the
  // ones the drawn slices have, so a box too short for any circle draws the
  // least one rather than the one its fit's spacing would have allowed
  test('a box too short for a circle draws the least one', () => {
    const short = createView({ regions: chromosomes, width: 800, height: 100 })
    expect(short.bpPerPx).toBe(short.maxBpPerPx)
    expect(short.radiusPx).toBeCloseTo(short.fitLayout.radiusPx, 9)
    expect(short.radiusPx).toBeLessThan(short.minimumRadiusPx * 1.35)
  })

  test('the slices are laid out on the gap the circumference charged for', () => {
    const small = createView({ regions: chromosomes, width: 475, height: 316 })
    const last = small.staticSlices.at(-1)!
    // the ring closes: the final slice ends one gap short of a full turn
    const gapRadians = small.ring.spacingPx / small.radiusPx
    expect(last.endRadians + gapRadians).toBeCloseTo(2 * Math.PI, 5)
  })
})

// The centre sits at `radiusPx + padding`, so a label reaching further than the
// padding is drawn at a negative x and clipped by the box. Shrinking the padding
// for a small box did exactly that to the SV tutorial's figure.
test('the padding grows past the declared one to hold its labels', () => {
  const accessions = Array.from({ length: 24 }, (_, i) =>
    region(`NC_0000${String(i + 1).padStart(2, '0')}.11`, 130_000_000),
  )
  const view = createView({ regions: accessions, width: 800, height: 800 })
  const reach =
    maxLabelGutterPx(accessions.map(r => r.refName)) + resizeHandlePx
  expect(reach).toBeGreaterThan(view.paddingPx)
  expect(view.effectivePaddingPx).toBe(reach)
})

// past half the half-box a label is clipped rather than the circle crushed
test('labels never take more than half the half-box', () => {
  const long = Array.from({ length: 24 }, (_, i) =>
    region(`NC_0000${i + 1}.11_alt_scaffold`, 130_000_000),
  )
  const view = createView({ regions: long, width: 475, height: 316 })
  expect(view.effectivePaddingPx).toBe(316 / 4)
})

// at the fit the two long names elide into one short label; a zoom that draws
// them grows the padding for them, and the circle stays where it was on screen
test('a zoom that un-elides a long label pads for it in place', () => {
  const regions = [
    ...Array.from({ length: 20 }, (_, i) => region(`chr${i + 1}`, 100_000_000)),
    region('verylongcontigname_1', 12_000_000),
    region('verylongcontigname_2', 12_000_000),
  ]
  const view = createView({ regions, width: 600, height: 600 })
  const fitPadding = view.effectivePaddingPx
  expect(view.elisionMask).toContain('1')
  view.zoomToPoint(view.bpPerPx / 4, 0, 0)
  expect(view.elisionMask).not.toContain('1')
  expect(view.effectivePaddingPx).toBe(
    Math.min(
      maxLabelGutterPx(regions.map(r => r.refName)) + resizeHandlePx,
      600 / 4,
    ),
  )
  expect(view.effectivePaddingPx).toBeGreaterThan(fitPadding)
  expect(view.circleCenterXY).toEqual([300, 300])
})

// hg19's chr6_ssto_hap7 draws only once zoomed, with a longer name than the fit
// left room for, and the button held the rim where that name was cut off
test.each([
  { width: 600, height: 600, turns: 0 },
  { width: 600, height: 600, turns: 3 },
  { width: 800, height: 400, turns: 0 },
  { width: 300, height: 900, turns: 0 },
])(
  'the zoom in button makes room above the rim for a longer label in $width×$height, turned $turns times',
  ({ width, height, turns }) => {
    const view = createView({
      regions: [
        ...Array.from({ length: 20 }, (_, i) =>
          region(`chr${i + 1}`, 100_000_000),
        ),
        region('verylongcontigname_1', 12_000_000),
        region('verylongcontigname_2', 12_000_000),
      ],
      width,
      height,
    })
    for (let i = 0; i < turns; i++) {
      view.rotateClockwiseButton()
    }
    const fitGutter = figureGutterPx(view)
    const fitted = view.circleCenterXY
    let longestGutter = 0
    for (let i = 0; i < 7; i++) {
      view.zoomInButton()
      const gutter = figureGutterPx(view)
      longestGutter = Math.max(longestGutter, gutter)
      const [, cy] = view.circleCenterXY
      expect(cy - view.radiusPx).toBeGreaterThan(gutter)
      expect(cy - view.radiusPx).toBeLessThanOrEqual(height / 2 + 1e-6)
    }
    expect(longestGutter).toBeGreaterThan(fitGutter)
    for (let i = 0; i < 7; i++) {
      view.zoomOutButton()
    }
    expect(view.circleCenterXY).toEqual(fitted)
  },
)

function openView(snapshot: Record<string, unknown>) {
  const pluginManager = new PluginManager()
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const Session = types
    .model('Session', { views: types.array(stateModelFactory(pluginManager)) })
    .volatile(() => ({ rpcManager: {}, configuration: {} }))
  return Session.create({ views: [{ type: 'CircularView', ...snapshot }] })
    .views[0]!
}

function openEmbeddedView() {
  const pluginManager = new PluginManager()
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const Session = types
    .model('Session', { view: stateModelFactory(pluginManager) })
    .volatile(() => ({ rpcManager: {}, configuration: {} }))
    .views(self => ({
      get views() {
        return [self.view]
      },
    }))
  return Session.create({ view: { type: 'CircularView' } }).view
}

describe('the height a view opens at', () => {
  test('a default height grows square to the first measured width', () => {
    const view = openView({})
    view.setWidth(500)
    expect(view.height).toBe(500)
  })

  test('the square stops short of the window', () => {
    const view = openView({})
    view.setWidth(5000)
    expect(view.height).toBe(window.innerHeight - 150)
  })

  test('a later width leaves the height alone', () => {
    const view = openView({})
    view.setWidth(500)
    view.setWidth(600)
    expect(view.height).toBe(500)
  })

  test('an authored height is kept', () => {
    const view = openView({ height: 300 })
    view.setWidth(500)
    expect(view.height).toBe(300)
  })

  test('an embedded view keeps the default height', () => {
    const view = openEmbeddedView()
    view.setWidth(900)
    expect(view.height).toBe(400)
  })

  test('a height set before the first width is kept', () => {
    const view = openView({})
    view.setHeight(450)
    view.setWidth(900)
    expect(view.height).toBe(450)
  })
})

test('a closed section of the key stays closed until the key is shown again', () => {
  const view = createView({ regions: [region('chr1', 1000)] })
  view.setShowLegend(true)
  view.dismissLegendSection('track0-color')
  view.dismissLegendSection('tracks')
  expect(view.dismissedLegendSections).toEqual(['track0-color', 'tracks'])
  view.setShowLegend(false)
  expect(view.dismissedLegendSections).toEqual(['track0-color', 'tracks'])
  view.setShowLegend(true)
  expect(view.dismissedLegendSections).toEqual([])
})
