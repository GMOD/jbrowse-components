import {
  abgrToCssRgba,
  cssColorToABGR,
  normalizedRgbToABGR,
} from '@jbrowse/core/util/colorBits'
import { rampLutOf } from '@jbrowse/core/util/colorRamp'
import { paintMarkBlocks } from '@jbrowse/render-core/marks'
import {
  drawnRowHeightPx,
  rowBandOffsetPx,
} from '@jbrowse/render-core/shaders/rowRect'
import {
  snappedRowBottomPx,
  snappedRowTopPx,
} from '@jbrowse/render-core/shaders/rowSnap'
import {
  RENDERING_TYPE_DENSITY,
  RENDERING_TYPE_LINE,
  RENDERING_TYPE_LINE_CENTER,
  RENDERING_TYPE_SCATTER,
  RENDERING_TYPE_XYPLOT,
  SCALE_TYPE_LINEAR,
  SCALE_TYPE_LOG,
  getNiceDomain,
} from '@jbrowse/wiggle-core'

import { drawMinMaxBand } from './wiggleDrawFunctions.ts'
import { makeSummaryLayers } from './wiggleLayers.ts'
import { WIGGLE_MARKS } from './wiggleMarks.ts'

import type { MarkContext2D } from '@jbrowse/render-core/marks'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'
import type {
  SourceRenderData,
  WiggleGPURenderState,
  WiggleRenderingType,
} from '@jbrowse/wiggle-core'

// The Canvas2D half of the mark list — the on-screen fallback and the SVG
// export are this same call.
function paintWiggle(
  ctx: MarkContext2D,
  regions: ReadonlyMap<number, SourceRenderData[]>,
  blocks: RenderBlock[],
  state: WiggleGPURenderState,
) {
  paintMarkBlocks(ctx, WIGGLE_MARKS, regions, blocks, state)
}

function createMockCanvas() {
  const fillRectCalls: [number, number, number, number][] = []
  const rectCalls: [number, number, number, number][] = []
  const arcCalls: [number, number, number][] = []
  // The style in effect at each batch flush — how the per-instance color tests
  // tell one stroke/fill batch from the next.
  const strokeStyles: string[] = []
  const fillStyles: string[] = []
  const ctx = {
    fillRect: jest.fn((x: number, y: number, w: number, h: number) => {
      fillRectCalls.push([x, y, w, h])
    }),
    save: jest.fn(),
    restore: jest.fn(),
    beginPath: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    bezierCurveTo: jest.fn(),
    rect: jest.fn((x: number, y: number, w: number, h: number) => {
      rectCalls.push([x, y, w, h])
    }),
    arc: jest.fn((x: number, y: number, r: number) => {
      arcCalls.push([x, y, r])
    }),
    fill: jest.fn(() => {
      fillStyles.push(ctx.fillStyle)
    }),
    clip: jest.fn(),
    stroke: jest.fn(() => {
      strokeStyles.push(ctx.strokeStyle)
    }),
    strokeRect: jest.fn(),
    translate: jest.fn(),
    scale: jest.fn(),
    rotate: jest.fn(),
    closePath: jest.fn(),
    ellipse: jest.fn(),
    setLineDash: jest.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  }
  return {
    ctx,
    fillRectCalls,
    rectCalls,
    arcCalls,
    strokeStyles,
    fillStyles,
  }
}

function makeSource(
  scores: number[],
  startBps: number[],
  endBps: number[],
  // The rendering this layer was ENCODED for, which is what both backends
  // branch on. It has to match the state each test draws with, because
  // production cannot separate them: `buildSourceRenderData` reads one
  // `gpuProps.renderingType` to choose the layer set AND to stamp every layer
  // with it. A fixture that sets them apart describes a frame that only exists
  // mid-switch, and `draws the plot its layers were encoded for` below is the
  // test that owns that case.
  renderingType: WiggleRenderingType = RENDERING_TYPE_XYPLOT,
) {
  const positions = new Uint32Array(scores.length * 2)
  for (let i = 0; i < scores.length; i++) {
    positions[i * 2] = startBps[i]!
    positions[i * 2 + 1] = endBps[i]!
  }
  return {
    featurePositions: positions,
    featureScores: new Float32Array(scores),
    numFeatures: scores.length,
    color: [0.5, 0.5, 0.5] as [number, number, number],
    rowIndex: 0,
    renderingType,
  }
}

describe('the wiggle painters', () => {
  const defaultBlock = {
    displayedRegionIndex: 0,
    start: 0,
    end: 1000,
    screenStartPx: 0,
    screenEndPx: 800,
    reversed: false,
  }
  const defaultState = {
    domainY: [0, 10] as [number, number],
    scaleType: SCALE_TYPE_LINEAR,
    symlogConstant: 1,
    renderingType: RENDERING_TYPE_XYPLOT,
    canvasWidth: 800,
    canvasHeight: 200,
    numRows: 1,
    diameterPx: 2,
    lineWidth: 1,
    origin: 0,
    cuts: [0],
    innerColors: [],
    rampLut: null,
    rowFade: false,
    minBarHeightPx: 0,
  }

  // A bar the domain cut wears the clip strip on the row edge that cut it
  // (ADR-183), after every bar; a log axis has no bottom to cut.
  test('an xyplot bar past the domain wears the clip strip', () => {
    const { ctx, fillRectCalls } = createMockCanvas()
    const source = makeSource([5, 12, -3], [0, 300, 600], [300, 600, 900])
    paintWiggle(ctx, new Map([[0, [source]]]), [defaultBlock], defaultState)
    expect(fillRectCalls.slice(3).map(([, y, , h]) => [y, h])).toEqual([
      [0, 2],
      [198, 2],
    ])

    const log = createMockCanvas()
    paintWiggle(
      log.ctx,
      new Map([[0, [makeSource([0.5, 200], [0, 500], [500, 1000])]]]),
      [defaultBlock],
      { ...defaultState, domainY: [1, 100], scaleType: SCALE_TYPE_LOG },
    )
    expect(log.fillRectCalls.slice(2).map(([, y, , h]) => [y, h])).toEqual([
      [0, 2],
    ])
  })

  test('draws XY plot rectangles', () => {
    const { ctx, fillRectCalls } = createMockCanvas()
    Object.defineProperty(window, 'devicePixelRatio', {
      value: 1,
      writable: true,
    })

    const source = makeSource([5, 8], [0, 500], [500, 1000])

    paintWiggle(ctx, new Map([[0, [source]]]), [defaultBlock], defaultState)

    expect(ctx.save).toHaveBeenCalled()
    expect(ctx.clip).toHaveBeenCalled()
    expect(ctx.restore).toHaveBeenCalled()
    expect(fillRectCalls.length).toBe(2)
  })

  test('bicolor pivot moves the bar baseline and flips growth direction', () => {
    const { ctx, fillRectCalls } = createMockCanvas()
    Object.defineProperty(window, 'devicePixelRatio', {
      value: 1,
      writable: true,
    })

    // domain [0,10], height 200 → scoreToY(s) = (1 - s/10) * 200. Pivot 5 puts
    // the baseline at y=100: score 8 grows up (top y=40, h=60), score 2 grows
    // down (top y=100, h=60).
    const source = makeSource([8, 2], [0, 500], [500, 1000])

    paintWiggle(ctx, new Map([[0, [source]]]), [defaultBlock], {
      ...defaultState,
      origin: 5,
      cuts: [5],
      innerColors: [],
      rampLut: null,
      rowFade: false,
      minBarHeightPx: 0,
    })

    expect(fillRectCalls.length).toBe(2)
    expect(fillRectCalls[0]![1]).toBeCloseTo(40)
    expect(fillRectCalls[0]![3]).toBeCloseTo(60)
    expect(fillRectCalls[1]![1]).toBeCloseTo(100)
    expect(fillRectCalls[1]![3]).toBeCloseTo(60)
  })

  // Issue #4279: a score sitting on the origin has a zero-height bar, which
  // paints nothing and so reads like a hole in the track. The floor grows the
  // bar away from the origin - the twin of the shader's `barVertex` - and
  // leaves a bar already taller than the floor alone.
  test('a bar on the origin floors its height away from the origin', () => {
    const { ctx, fillRectCalls } = createMockCanvas()
    Object.defineProperty(window, 'devicePixelRatio', {
      value: 1,
      writable: true,
    })

    // domain [0,10], height 200 -> score 5 sits at y=100, the origin; 5.1 is
    // just above it (y=98), 4.9 just below (y=102), 8 well clear (y=40).
    const source = makeSource(
      [4.9, 5, 5.1, 8],
      [0, 250, 500, 750],
      [250, 500, 750, 1000],
    )
    const floored = {
      ...defaultState,
      origin: 5,
      cuts: [5],
      innerColors: [],
      rampLut: null,
      rowFade: false,
      minBarHeightPx: 4,
    }

    paintWiggle(ctx, new Map([[0, [source]]]), [defaultBlock], floored)

    expect(fillRectCalls.length).toBe(4)
    // below the origin: grows down from it
    expect(fillRectCalls[0]![1]).toBeCloseTo(100)
    expect(fillRectCalls[0]![3]).toBeCloseTo(4)
    // on the origin: no side yet, takes the positive (upward) one
    expect(fillRectCalls[1]![1]).toBeCloseTo(96)
    expect(fillRectCalls[1]![3]).toBeCloseTo(4)
    // above the origin: grows up from it
    expect(fillRectCalls[2]![1]).toBeCloseTo(96)
    expect(fillRectCalls[2]![3]).toBeCloseTo(4)
    // taller than the floor: untouched
    expect(fillRectCalls[3]![1]).toBeCloseTo(40)
    expect(fillRectCalls[3]![3]).toBeCloseTo(60)

    // 0 is the unfloored bar: the same score on the origin paints nothing
    const unfloored = createMockCanvas()
    paintWiggle(
      unfloored.ctx,
      new Map([[0, [makeSource([5], [0], [1000])]]]),
      [defaultBlock],
      { ...floored, minBarHeightPx: 0 },
    )
    expect(unfloored.fillRectCalls[0]![1]).toBeCloseTo(100)
    expect(unfloored.fillRectCalls[0]![3]).toBe(0)
  })

  test('skips regions with no data', () => {
    const { ctx } = createMockCanvas()
    Object.defineProperty(window, 'devicePixelRatio', {
      value: 1,
      writable: true,
    })

    paintWiggle(
      ctx,
      new Map(),
      [{ ...defaultBlock, displayedRegionIndex: 99 }],
      defaultState,
    )

    expect(ctx.save).not.toHaveBeenCalled()
  })

  test('handles density rendering type', () => {
    const { ctx, fillRectCalls } = createMockCanvas()
    Object.defineProperty(window, 'devicePixelRatio', {
      value: 1,
      writable: true,
    })

    const source = makeSource([5], [0], [1000], RENDERING_TYPE_DENSITY)

    paintWiggle(ctx, new Map([[0, [source]]]), [defaultBlock], {
      ...defaultState,
      renderingType: RENDERING_TYPE_DENSITY,
    })

    // The full row, not a score-scaled bar: the source has to carry the
    // rendering too, since the renderer branches on the LAYER's. Encoded as
    // xyplot this drew a 1/10-height bar and still counted one fillRect.
    expect(fillRectCalls.length).toBe(1)
    expect(fillRectCalls[0]![3]).toBe(defaultState.canvasHeight)
  })

  // A density row is rowRect's band, and the floor is the whole point of it:
  // 400 sources in a 200px canvas is a 0.5px row, which paints thinner than a
  // pixel and drops out between sample points. The shader has always floored
  // it; the painter drew the raw row height, so the two backends disagreed by
  // 2x on exactly the deep stacks density is for.
  // On the device grid, as spanMark places its rows: Canvas2D would seam two
  // rows meeting on a fractional px.
  test('a sub-pixel density row paints the shader band, floored and centered', () => {
    const { ctx, fillRectCalls } = createMockCanvas()
    Object.defineProperty(window, 'devicePixelRatio', {
      value: 1,
      writable: true,
    })

    const numRows = 400
    const rowHeight = defaultState.canvasHeight / numRows
    const source = {
      ...makeSource([5], [0], [1000], RENDERING_TYPE_DENSITY),
      rowIndex: 10,
    }

    paintWiggle(ctx, new Map([[0, [source]]]), [defaultBlock], {
      ...defaultState,
      renderingType: RENDERING_TYPE_DENSITY,
      numRows,
    })

    expect(rowHeight).toBeLessThan(1)
    const [, y, , h] = fillRectCalls[0]!
    const row = 10 + rowBandOffsetPx(rowHeight, 1) / rowHeight
    expect(y).toBe(snappedRowTopPx(row, rowHeight, 0, 1))
    expect(h).toBe(
      snappedRowBottomPx(row, rowHeight, drawnRowHeightPx(rowHeight, 1), 0, 1) -
        y,
    )
    expect(h).toBeGreaterThanOrEqual(1)
  })

  test('handles line rendering type', () => {
    const { ctx } = createMockCanvas()
    Object.defineProperty(window, 'devicePixelRatio', {
      value: 1,
      writable: true,
    })

    const source = makeSource(
      [5, 8],
      [0, 500],
      [500, 1000],
      RENDERING_TYPE_LINE,
    )

    paintWiggle(ctx, new Map([[0, [source]]]), [defaultBlock], {
      ...defaultState,
      renderingType: RENDERING_TYPE_LINE,
    })

    expect(ctx.beginPath).toHaveBeenCalled()
    expect(ctx.stroke).toHaveBeenCalled()
  })

  test('scatter draws a point for a wide bin, not a bar', () => {
    const { ctx, rectCalls, arcCalls } = createMockCanvas()
    Object.defineProperty(window, 'devicePixelRatio', {
      value: 1,
      writable: true,
    })

    // 0..1000bp spans the whole 800px block, far wider than the 2px point, but
    // scatter always draws a point marker centered on the midpoint (bp 500 →
    // 400px), never a bar spanning the bin
    const source = makeSource([5], [0], [1000], RENDERING_TYPE_SCATTER)

    paintWiggle(ctx, new Map([[0, [source]]]), [defaultBlock], {
      ...defaultState,
      renderingType: RENDERING_TYPE_SCATTER,
    })

    // a single point-size square, not a wide bar (exclude the full-height clip
    // rect); default 2px point is below the small-point threshold → crisp square
    const squares = rectCalls.filter(
      ([, , , h]) => h === defaultState.diameterPx,
    )
    expect(squares.length).toBe(1)
    expect(squares[0]![2]).toBe(defaultState.diameterPx)
    // centered on the bp midpoint: x = cx - radius = 400 - 1
    expect(squares[0]![0]).toBeCloseTo(399)
    expect(arcCalls.length).toBe(0)
  })

  test('scatter draws a small square for tiny point-like bins', () => {
    const { ctx, rectCalls, arcCalls } = createMockCanvas()
    Object.defineProperty(window, 'devicePixelRatio', {
      value: 1,
      writable: true,
    })

    // a zero-width feature at bp 500 → x = 400px; the default 2px point is
    // below the small-point threshold, so a crisp square is drawn (not a disc)
    const source = makeSource([5], [500], [500], RENDERING_TYPE_SCATTER)

    paintWiggle(ctx, new Map([[0, [source]]]), [defaultBlock], {
      ...defaultState,
      renderingType: RENDERING_TYPE_SCATTER,
    })

    const squares = rectCalls.filter(
      ([, , , h]) => h === defaultState.diameterPx,
    )
    expect(squares.length).toBe(1)
    expect(arcCalls.length).toBe(0)
    // centered on the bp: x = cx - radius = 400 - 1
    expect(squares[0]![0]).toBeCloseTo(399)
  })

  test('scatter draws an AA disc for larger point sizes', () => {
    const { ctx, rectCalls, arcCalls } = createMockCanvas()
    Object.defineProperty(window, 'devicePixelRatio', {
      value: 1,
      writable: true,
    })

    const source = makeSource([5], [500], [500], RENDERING_TYPE_SCATTER)

    paintWiggle(ctx, new Map([[0, [source]]]), [defaultBlock], {
      ...defaultState,
      renderingType: RENDERING_TYPE_SCATTER,
      diameterPx: 8,
    })

    expect(arcCalls.length).toBe(1)
    const [cx, , r] = arcCalls[0]!
    expect(cx).toBeCloseTo(400)
    expect(r).toBeCloseTo(4)
    // no square rows (only the full-height clip rect)
    expect(rectCalls.filter(([, , , h]) => h === 8).length).toBe(0)
  })

  // Regression: a reversed block maps feature start→right edge, end→left edge,
  // so x1 > x2. The fill must span the full mirrored cell, not collapse to the
  // WIGGLE_MIN_PX floor anchored at the wrong edge.
  //
  // bpRange [0,1000]→screen [0,800] reversed: bp 0→800px, bp 500→400px, so the
  // true cell is [400,800]. The bar is anchored on the bin's *start* (x1=800,
  // matching extendToMinWidthX in wiggle.slang) and widened away from it, so the
  // CANVAS_SEAM_PX overhang lands at 399.2 — past the bp-500 edge, which is
  // the seam with the next bin genomically. Forward it overhangs the other way,
  // for the same reason: a bar always bleeds into its genomic successor.
  test.each([
    ['xyplot', RENDERING_TYPE_XYPLOT],
    ['density', RENDERING_TYPE_DENSITY],
  ])(
    'reversed block fills the full mirrored cell (%s)',
    (_name, renderingType) => {
      const { ctx, fillRectCalls } = createMockCanvas()
      Object.defineProperty(window, 'devicePixelRatio', {
        value: 1,
        writable: true,
      })

      const source = makeSource([5], [0], [500], renderingType)

      paintWiggle(
        ctx,
        new Map([[0, [source]]]),
        [{ ...defaultBlock, reversed: true }],
        { ...defaultState, renderingType },
      )

      expect(fillRectCalls.length).toBe(1)
      const [x, , w] = fillRectCalls[0]!
      expect(x).toBeCloseTo(399.2)
      expect(w).toBeCloseTo(400.8)
      // The anchored start edge is exact; only the fudge overhangs.
      expect(x + w).toBeCloseTo(800)
    },
  )

  // The case the start-edge anchor exists for. Zoomed out to 100kb over 800px a
  // 1bp bin is 0.008px, so even with the fudge it hits the WIGGLE_MIN_PX floor
  // and the anchor decides the whole placement. bp 50000 sits at x=400 in both
  // orientations, so the bar hangs off the opposite side of it depending on
  // which way the block runs — and both match the [x1, x1±1.5] the shader's
  // extendToMinWidthX produces exactly, the fudge being absorbed by the floor.
  test.each([
    ['forward', false, 400],
    ['reversed', true, 398.5],
  ])(
    'sub-floor bin is floored away from its start edge (%s)',
    (_n, rev, x0) => {
      const { ctx, fillRectCalls } = createMockCanvas()
      Object.defineProperty(window, 'devicePixelRatio', {
        value: 1,
        writable: true,
      })

      paintWiggle(
        ctx,
        new Map([[0, [makeSource([5], [50000], [50001])]]]),
        [{ ...defaultBlock, end: 100000, reversed: rev }],
        defaultState,
      )

      expect(fillRectCalls.length).toBe(1)
      const [x, , w] = fillRectCalls[0]!
      expect(w).toBeCloseTo(1.5)
      expect(x).toBeCloseTo(x0)
    },
  )

  test('reversed block centers a scatter point on the mirrored midpoint', () => {
    const { ctx, rectCalls } = createMockCanvas()
    Object.defineProperty(window, 'devicePixelRatio', {
      value: 1,
      writable: true,
    })

    // feature 0..500bp reversed: bp 0→800px, bp 500→400px, midpoint → 600px
    const source = makeSource([5], [0], [500], RENDERING_TYPE_SCATTER)

    paintWiggle(
      ctx,
      new Map([[0, [source]]]),
      [{ ...defaultBlock, reversed: true }],
      { ...defaultState, renderingType: RENDERING_TYPE_SCATTER },
    )

    const squares = rectCalls.filter(
      ([, , , h]) => h === defaultState.diameterPx,
    )
    expect(squares.length).toBe(1)
    // centered on the mirrored midpoint: x = 600 - radius = 599
    expect(squares[0]![0]).toBeCloseTo(599)
  })

  test('multi-row sources render at correct vertical offsets', () => {
    const { ctx, fillRectCalls } = createMockCanvas()
    Object.defineProperty(window, 'devicePixelRatio', {
      value: 1,
      writable: true,
    })

    const source0 = { ...makeSource([5], [0], [1000]), rowIndex: 0 }
    const source1 = { ...makeSource([8], [0], [1000]), rowIndex: 1 }

    paintWiggle(ctx, new Map([[0, [source0, source1]]]), [defaultBlock], {
      ...defaultState,
      numRows: 2,
    })

    expect(fillRectCalls.length).toBe(2)
    // First source in top half (0-100px), second in bottom half (100-200px)
    expect(fillRectCalls[0]![1]).toBeLessThan(100)
    expect(fillRectCalls[1]![1]).toBeGreaterThanOrEqual(100)
  })
})

// Test parameters: bpRange [0,1000]→screen [0,800], domain [0,10], height 200.
// x = bp * 0.8, scoreY = (1 - score/10) * 200, zeroY = 200.
const lineBlock = {
  displayedRegionIndex: 0,
  start: 0,
  end: 1000,
  screenStartPx: 0,
  screenEndPx: 800,
  reversed: false,
}
const lineState = {
  domainY: [0, 10] as [number, number],
  scaleType: SCALE_TYPE_LINEAR,
  symlogConstant: 1,
  renderingType: RENDERING_TYPE_LINE,
  canvasWidth: 800,
  canvasHeight: 200,
  numRows: 1,
  diameterPx: 2,
  lineWidth: 1,
  origin: 0,
  cuts: [0],
  innerColors: [] as [number, number, number][],
  rampLut: null,
  rowFade: false,
  minBarHeightPx: 0,
}
const zeroY = 200
const score5Y = 100
// Computed with same formula as renderer to stay consistent under float rounding.
const score8Y = (1 - 8 / 10) * 200

describe('drawLine path commands', () => {
  test('a gap rises from and drops to the gap score', () => {
    const { ctx } = createMockCanvas()
    paintWiggle(
      ctx,
      new Map([
        [
          0,
          [
            {
              ...makeSource([8], [0], [100], RENDERING_TYPE_LINE),
              gapScore: 5,
            },
          ],
        ],
      ]),
      [lineBlock],
      lineState,
    )
    const moves = ctx.moveTo.mock.calls as [number, number][]
    const lines = ctx.lineTo.mock.calls as [number, number][]
    expect(moves[0]).toEqual([0, score5Y])
    expect(lines.at(-1)).toEqual([80, score5Y])
  })

  test('isolated feature: rise at x1, horizontal, drop at x2', () => {
    const { ctx } = createMockCanvas()
    paintWiggle(
      ctx,
      new Map([[0, [makeSource([5], [0], [100], RENDERING_TYPE_LINE)]]]),
      [lineBlock],
      lineState,
    )

    const moves = ctx.moveTo.mock.calls as [number, number][]
    const lines = ctx.lineTo.mock.calls as [number, number][]
    // Single connected polyline: anchor at zero, rise, horizontal, drop.
    expect(moves).toHaveLength(1)
    expect(lines).toHaveLength(3)

    expect(moves[0]).toEqual([0, zeroY])
    expect(lines[0]).toEqual([0, score5Y])
    expect(lines[1]).toEqual([80, score5Y])
    expect(lines[2]).toEqual([80, zeroY])
  })

  test('adjacent pair: transition at junction, drop only at end', () => {
    const { ctx } = createMockCanvas()
    paintWiggle(
      ctx,
      new Map([
        [0, [makeSource([5, 8], [0, 100], [100, 200], RENDERING_TYPE_LINE)]],
      ]),
      [lineBlock],
      lineState,
    )

    const moves = ctx.moveTo.mock.calls as [number, number][]
    const lines = ctx.lineTo.mock.calls as [number, number][]
    // Single connected polyline since adjacent: one moveTo, five lineTo.
    expect(moves).toHaveLength(1)
    expect(lines).toHaveLength(5)

    // Rise from zero for first feature
    expect(moves[0]).toEqual([0, zeroY])
    expect(lines[0]).toEqual([0, score5Y])
    expect(lines[1]).toEqual([80, score5Y])

    // Vertical step at junction x=80 from prev scoreY (proves adjacency)
    expect(lines[2]![0]).toBe(80)
    expect(lines[2]![1]).toBeCloseTo(score8Y)
    expect(lines[3]![0]).toBe(160)
    expect(lines[3]![1]).toBeCloseTo(score8Y)

    // Drop to zero only at end (x=160)
    expect(lines[4]).toEqual([160, zeroY])
  })

  test('non-adjacent features: each has its own rise from zero and drop to zero', () => {
    const { ctx } = createMockCanvas()
    // gap between bp 100 and 300
    paintWiggle(
      ctx,
      new Map([
        [0, [makeSource([5, 8], [0, 300], [100, 400], RENDERING_TYPE_LINE)]],
      ]),
      [lineBlock],
      lineState,
    )

    const moves = ctx.moveTo.mock.calls as [number, number][]
    const lines = ctx.lineTo.mock.calls as [number, number][]
    // Two disjoint runs: 2 moveTos, each run has rise/horiz/drop = 3 lineTos.
    expect(moves).toHaveLength(2)
    expect(lines).toHaveLength(6)

    // Feature 0: anchor at zero, rise, horizontal, drop
    expect(moves[0]).toEqual([0, zeroY])
    expect(lines[0]).toEqual([0, score5Y])
    expect(lines[1]).toEqual([80, score5Y])
    expect(lines[2]).toEqual([80, zeroY])

    // Feature 1 rise from zero at x=240 (proves gap handling)
    expect(moves[1]).toEqual([240, zeroY])
    expect(lines[3]![0]).toBe(240)
    expect(lines[3]![1]).toBeCloseTo(score8Y)
    expect(lines[5]).toEqual([320, zeroY])
  })
})

// Whiskers attaches a per-instance packed color to every layer it emits, and
// the shader colors each instance from it. Only drawXYPlot used to read it, so
// line / linecenter / scatter painted a whole band in one tint — an on-screen
// (GPU) vs Canvas2D-fallback vs SVG-export divergence on signed data.
describe('per-instance colors reach every Canvas2D draw fn', () => {
  const red = cssColorToABGR('red')
  const blue = cssColorToABGR('blue')

  function drawTwoTone(renderingType: WiggleRenderingType) {
    const mock = createMockCanvas()
    const { ctx } = mock
    // adjacent so the step-line stays one run: only the color splits the batch
    const source = {
      ...makeSource([5, 8], [0, 100], [100, 200], renderingType),
      colorsAbgr: new Uint32Array([red, blue]),
    }
    paintWiggle(ctx, new Map([[0, [source]]]), [lineBlock], {
      ...lineState,
      renderingType,
    })
    return mock
  }

  test('scatter fills one batch per color', () => {
    const { fillStyles } = drawTwoTone(RENDERING_TYPE_SCATTER)
    expect(fillStyles).toEqual([abgrToCssRgba(red), abgrToCssRgba(blue)])
  })

  test('xyplot switches fillStyle per feature', () => {
    const { ctx, fillRectCalls } = drawTwoTone(RENDERING_TYPE_XYPLOT)
    expect(fillRectCalls).toHaveLength(2)
    expect(ctx.fillStyle).toBe(abgrToCssRgba(blue))
  })

  // A line with one color on both sides of the pivot strokes once.
  test('a single-color line draws in one batch', () => {
    const mock = createMockCanvas()
    paintWiggle(
      mock.ctx,
      new Map([
        [0, [makeSource([5, 8], [0, 100], [100, 200], RENDERING_TYPE_LINE)]],
      ]),
      [lineBlock],
      lineState,
    )
    expect(mock.strokeStyles).toEqual(['rgba(128,128,128,1)'])
  })
})

test.each([
  ['xyplot', RENDERING_TYPE_XYPLOT],
  ['density', RENDERING_TYPE_DENSITY],
] as const)(
  'a %s gradient sets the fill only where the color changes',
  (_, renderingType) => {
    const { ctx } = createMockCanvas()
    let fill = ''
    let sets = 0
    Object.defineProperty(ctx, 'fillStyle', {
      get: () => fill,
      set: (value: string) => {
        sets++
        fill = value
      },
    })
    const source = makeSource(
      [5, 5, 5, 8],
      [0, 100, 200, 300],
      [100, 200, 300, 400],
      renderingType,
    )
    paintWiggle(ctx, new Map([[0, [source]]]), [lineBlock], {
      ...lineState,
      renderingType,
      rampLut: rampLutOf({ scheme: 'viridis' }),
      rowFade: false,
      minBarHeightPx: 0,
    })
    expect(sets).toBe(2)
  },
)

// A file stores 0.7 as float32 0.69999998, and the shader compares it with a
// float32 cut, so a bin on the cut is at it.
test('a line on a cut takes the color above it, as the shader does', () => {
  const mock = createMockCanvas()
  const source = {
    ...makeSource([0.7, 0.7], [0, 100], [100, 200], RENDERING_TYPE_LINE_CENTER),
    negColor: [1, 0, 0] as [number, number, number],
  }
  paintWiggle(mock.ctx, new Map([[0, [source]]]), [lineBlock], {
    ...lineState,
    renderingType: RENDERING_TYPE_LINE_CENTER,
    domainY: [0, 1],
    cuts: [0.7],
  })
  expect(mock.strokeStyles).toEqual(['rgba(128,128,128,1)'])
})

// The interpolated line bridges non-adjacent bins on purpose: sporadic gaps in
// reduced BigWig data must not dash it, and a chord across a hole reads as
// continuous with its neighbours, so one moveTo opens the only run.
test('drawLineCenter draws a chord across a hole', () => {
  const mock = createMockCanvas()
  // block maps 1000bp onto 800px: centers at 50, 150 and 700bp => 40, 120
  // and 560px, past a 550bp hole
  paintWiggle(
    mock.ctx,
    new Map([
      [
        0,
        [
          makeSource(
            [5, 5, 5],
            [0, 100, 650],
            [100, 200, 750],
            RENDERING_TYPE_LINE_CENTER,
          ),
        ],
      ],
    ]),
    [lineBlock],
    { ...lineState, renderingType: RENDERING_TYPE_LINE_CENTER },
  )
  const moves = mock.ctx.moveTo.mock.calls as [number, number][]
  const lines = mock.ctx.lineTo.mock.calls as [number, number][]
  expect(moves).toHaveLength(1)
  expect(moves[0]![0]).toBeCloseTo(40)
  expect(lines.map(l => l[0])).toEqual([40, 120, 560])
})

// The sub-1 log domain, end to end through the draw rather than through the
// normalizer: getNiceDomain deliberately keeps a log domain under 1 (a
// mappability track, a methylation fraction, any normalized ratio), and both
// backends used to floor the log at 1, so every bar in such a track drew with
// zero height along the baseline while the axis spread its ticks down the full
// plot. Nothing in the repo renders one — no config, fixture or figure spec has
// a log track under 1 — so this is where it gets looked at.
describe('a log domain entirely under 1', () => {
  const domainY = getNiceDomain({
    zero: true,
    scaleType: 'log',
    domain: [0.01, 0.5],
    bounds: [undefined, undefined],
  })
  const logState = {
    domainY,
    scaleType: SCALE_TYPE_LOG,
    symlogConstant: 1,
    renderingType: RENDERING_TYPE_XYPLOT,
    canvasWidth: 800,
    canvasHeight: 200,
    numRows: 1,
    diameterPx: 2,
    lineWidth: 1,
    origin: 0,
    cuts: [0],
    innerColors: [],
    rampLut: null,
    rowFade: false,
    minBarHeightPx: 0,
  }

  function barHeights(scores: number[]) {
    const { ctx } = createMockCanvas()
    const starts = scores.map((_, i) => i * 100)
    paintWiggle(
      ctx,
      new Map([
        [
          0,
          [
            makeSource(
              scores,
              starts,
              starts.map(s => s + 100),
            ),
          ],
        ],
      ]),
      [lineBlock],
      logState,
    )
    return (ctx.fillRect.mock.calls as [number, number, number, number][]).map(
      ([, , , h]) => h,
    )
  }

  test('the domain nices to a real span under 1', () => {
    expect(domainY).toEqual([0.0078125, 0.5])
  })

  test('scans across the domain draw at increasing heights', () => {
    // one octave apart, so on a base-2 log axis the steps are even
    const heights = barHeights([0.015625, 0.0625, 0.25])
    expect(heights).toHaveLength(3)
    for (let i = 1; i < heights.length; i++) {
      expect(heights[i]!).toBeGreaterThan(heights[i - 1]!)
    }
    // and none of them collapsed onto the baseline, which is the whole bug
    expect(Math.min(...heights)).toBeGreaterThan(0)
  })

  test('the domain endpoints reach the floor and the ceiling', () => {
    const [atMin, atMax] = barHeights([domainY[0], domainY[1]])
    expect(atMin).toBe(0)
    expect(atMax).toBe(200)
  })
})

// The one frame where the layer and the state disagree. Encode and render are
// separate autoruns and render is registered first, so a plot-type switch shows
// a state that has moved over a region that has not — and the painters have to
// answer it the way the GPU passes do, by drawing what the layers were
// encoded FOR. Reading `state` instead pairs the new painter with the old
// layers, which is neither plot: the layer SET is chosen by the rendering
// (`buildSourceRenderData`'s `filled` splits whiskers by sign).
//
// Only this test may build a source whose rendering differs from its state.
describe('a plot-type switch mid-frame', () => {
  test('draws the plot its layers were encoded for, not the state’s', () => {
    const { ctx, fillRectCalls } = createMockCanvas()
    Object.defineProperty(window, 'devicePixelRatio', {
      value: 1,
      writable: true,
    })

    // Layers encoded for xyplot; the state has already moved to linecenter.
    const source = makeSource(
      [5, 8],
      [0, 500],
      [500, 1000],
      RENDERING_TYPE_XYPLOT,
    )

    paintWiggle(ctx, new Map([[0, [source]]]), [lineBlock], {
      ...lineState,
      renderingType: RENDERING_TYPE_LINE_CENTER,
    })

    // Bars, because that is what these layers are. A stroked path here would be
    // the interpolated line drawn over whiskers bands split for stacking.
    expect(fillRectCalls).toHaveLength(2)
    expect(ctx.stroke).not.toHaveBeenCalled()
  })
})

describe('the whiskers band', () => {
  // 1000bp over 800px, domain [0, 10] over 200px: y(s) = (1 - s / 10) * 200
  const block = {
    displayedRegionIndex: 0,
    start: 0,
    end: 1000,
    screenStartPx: 0,
    screenEndPx: 800,
    reversed: false,
  }
  const state = {
    domainY: [0, 10] as [number, number],
    scaleType: SCALE_TYPE_LINEAR,
    symlogConstant: 1,
    renderingType: RENDERING_TYPE_LINE,
    canvasWidth: 800,
    canvasHeight: 200,
    numRows: 1,
    diameterPx: 2,
    lineWidth: 1,
    origin: 0,
    cuts: [0],
    innerColors: [] as [number, number, number][],
    rampLut: null,
    rowFade: false,
    minBarHeightPx: 0,
  }
  const posColor: [number, number, number] = [0, 0, 1]
  const negColor: [number, number, number] = [1, 0, 0]

  function bandLayer(
    max: number[],
    min: number[],
    starts: number[],
    ends: number[],
    renderingType: WiggleRenderingType,
  ): SourceRenderData {
    return {
      ...makeSource(max, starts, ends, renderingType),
      color: posColor,
      negColor,
      band: { minScores: new Float32Array(min) },
    }
  }

  function paint(
    layers: SourceRenderData[],
    renderingType: WiggleRenderingType,
    overrides: Partial<typeof state> = {},
  ) {
    const mock = createMockCanvas()
    paintWiggle(mock.ctx, new Map([[0, layers]]), [block], {
      ...state,
      renderingType,
      ...overrides,
    })
    return mock
  }

  const points = (calls: number[][]) =>
    calls.map(c => [
      Math.round(c[0]! * 1000) / 1000,
      Math.round(c[1]! * 1000) / 1000,
    ])

  test('a step band runs along each bin max and back along each bin min', () => {
    const { ctx, fillStyles } = paint(
      [bandLayer([8, 6], [2, 4], [0, 100], [100, 200], RENDERING_TYPE_LINE)],
      RENDERING_TYPE_LINE,
    )
    expect(points(ctx.moveTo.mock.calls)).toEqual([[0, 40]])
    expect(points(ctx.lineTo.mock.calls)).toEqual([
      [0, 40],
      [80, 40],
      [80, 80],
      [160, 80],
      [160, 120],
      [80, 120],
      [80, 160],
      [0, 160],
    ])
    expect(ctx.closePath).toHaveBeenCalledTimes(1)
    expect(fillStyles).toEqual(['rgba(0,0,255,0.3)'])
    // the block's own clip only: nothing to split at the pivot
    expect(ctx.clip).toHaveBeenCalledTimes(1)
  })

  test('a step band breaks where the bins stop touching', () => {
    const { ctx } = paint(
      [bandLayer([8, 6], [2, 4], [0, 150], [100, 200], RENDERING_TYPE_LINE)],
      RENDERING_TYPE_LINE,
    )
    expect(points(ctx.moveTo.mock.calls)).toEqual([
      [0, 40],
      [120, 80],
    ])
  })

  // Centers at 50, 150 and 700bp => 40, 120 and 560px, the band spanning the
  // 550bp hole as the stroke does
  test('an interpolated band joins bin midpoints across a hole', () => {
    const { ctx } = paint(
      [
        bandLayer(
          [8, 6, 9],
          [2, 4, 1],
          [0, 100, 650],
          [100, 200, 750],
          RENDERING_TYPE_LINE_CENTER,
        ),
      ],
      RENDERING_TYPE_LINE_CENTER,
    )
    expect(points(ctx.moveTo.mock.calls)).toEqual([[40, 40]])
    expect(points(ctx.lineTo.mock.calls)).toEqual([
      [120, 80],
      [560, 20],
      [560, 180],
      [120, 120],
      [40, 160],
    ])
  })

  test('a band crossing the pivot fills above in the pos color and below in the neg color', () => {
    const { ctx, fillStyles, rectCalls } = paint(
      [bandLayer([5], [-5], [0], [100], RENDERING_TYPE_LINE)],
      RENDERING_TYPE_LINE,
      { domainY: [-10, 10] },
    )
    expect(fillStyles).toEqual(['rgba(0,0,255,0.3)', 'rgba(255,0,0,0.3)'])
    expect(ctx.clip).toHaveBeenCalledTimes(3)
    const clipRects = rectCalls.filter(r => r[2] === 2e6)
    expect(clipRects.map(r => r[1] + r[3])).toContain(100)
    expect(clipRects.map(r => r[1])).toContain(100)
  })

  test('a band crossing two cuts fills each band between them in its color', () => {
    const { fillStyles, rectCalls } = paint(
      [bandLayer([5], [-5], [0], [100], RENDERING_TYPE_LINE)],
      RENDERING_TYPE_LINE,
      {
        domainY: [-10, 10],
        cuts: [-2, 2],
        innerColors: [[0, 1, 0]],
        rampLut: null,
        rowFade: false,
        minBarHeightPx: 0,
      },
    )
    expect(fillStyles).toEqual([
      'rgba(0,0,255,0.3)',
      'rgba(0,255,0,0.3)',
      'rgba(255,0,0,0.3)',
    ])
    const clipRects = rectCalls.filter(r => r[2] === 2e6)
    expect(clipRects.map(r => [r[1], r[1] + r[3]])).toEqual([
      [-1, 80],
      [80, 120],
      [120, 201],
    ])
  })

  test('an interpolated band fills a color band it crosses between two bins', () => {
    const { fillStyles } = paint(
      [
        bandLayer(
          [-5, 8],
          [-8, 5],
          [0, 100],
          [100, 200],
          RENDERING_TYPE_LINE_CENTER,
        ),
      ],
      RENDERING_TYPE_LINE_CENTER,
      {
        domainY: [-10, 10],
        cuts: [-2, 2],
        innerColors: [[0, 1, 0]],
        rampLut: null,
        rowFade: false,
        minBarHeightPx: 0,
      },
    )
    expect(fillStyles).toEqual([
      'rgba(0,0,255,0.3)',
      'rgba(0,255,0,0.3)',
      'rgba(255,0,0,0.3)',
    ])
  })

  test('the band stays under the mean stroke, and the stroke skips the band layer', () => {
    const band = bandLayer(
      [8, 6],
      [2, 4],
      [0, 100],
      [100, 200],
      RENDERING_TYPE_LINE,
    )
    const mean = makeSource([5, 5], [0, 100], [100, 200], RENDERING_TYPE_LINE)
    const { ctx, fillStyles, strokeStyles } = paint(
      [band, mean],
      RENDERING_TYPE_LINE,
    )
    expect(fillStyles).toHaveLength(1)
    expect(strokeStyles).toHaveLength(1)
    expect(ctx.fill.mock.invocationCallOrder[0]).toBeLessThan(
      ctx.stroke.mock.invocationCallOrder[0]!,
    )
  })

  test('a cut snaps to the row device grid, not the window one', () => {
    const { ctx, rectCalls } = createMockCanvas()
    drawMinMaxBand({
      ctx,
      source: bandLayer([9], [1], [0], [1000], RENDERING_TYPE_LINE),
      block,
      rowHeight: 40,
      rowTop: 0,
      dpr: 2,
      domainY: [0, 10],
      scaleType: SCALE_TYPE_LINEAR,
      symlogConstant: 1,
      origin: 0,
      cuts: [3.35],
      bandColors: [normalizedRgbToABGR(1, 0, 0), normalizedRgbToABGR(0, 0, 1)],
      rampLut: null,
      rowFade: false,
      rampMid: undefined,
      interpolated: false,
    })
    expect(rectCalls.map(([, y]) => y)).toContain(26.5)
  })
})

// A line plot takes its color from the side of the pivot the line is on, not
// from a bin, so a segment crossing the pivot changes color at the crossing.
// Domain [-10, 10] over 200px puts the pivot at y 100 and y(s) = 100 - 10s.
describe('line plots color by pivot side', () => {
  const state = { ...lineState, domainY: [-10, 10] as [number, number] }

  function paintSigned(renderingType: WiggleRenderingType) {
    const mock = createMockCanvas()
    const source = {
      ...makeSource([5, -5], [0, 100], [100, 200], renderingType),
      color: [0, 0, 1] as [number, number, number],
      negColor: [1, 0, 0] as [number, number, number],
    }
    paintWiggle(mock.ctx, new Map([[0, [source]]]), [lineBlock], {
      ...state,
      renderingType,
    })
    const pts = (calls: number[][]) =>
      calls.map(c => [
        Math.round(c[0]! * 1000) / 1000,
        Math.round(c[1]! * 1000) / 1000,
      ])
    return {
      strokeStyles: mock.strokeStyles,
      moves: pts(mock.ctx.moveTo.mock.calls),
      lines: pts(mock.ctx.lineTo.mock.calls),
    }
  }

  test('the interpolated line splits at its crossing', () => {
    const { strokeStyles, moves, lines } = paintSigned(
      RENDERING_TYPE_LINE_CENTER,
    )
    expect(strokeStyles).toEqual(['rgba(0,0,255,1)', 'rgba(255,0,0,1)'])
    expect(moves).toEqual([
      [40, 50],
      [80, 100],
    ])
    expect(lines).toEqual([
      [40, 50],
      [80, 100],
      [120, 150],
    ])
  })

  // A point exactly on the pivot counts as above it; the line arriving there
  // from below must start the above-side stroke at that point, not at the
  // last place the above side left off.
  function opsThroughZero(renderingType: WiggleRenderingType) {
    const mock = createMockCanvas()
    const source = {
      ...makeSource(
        [5, -5, 0, 5],
        [0, 100, 200, 300],
        [100, 200, 300, 400],
        renderingType,
      ),
      color: [0, 0, 1] as [number, number, number],
      negColor: [1, 0, 0] as [number, number, number],
    }
    paintWiggle(mock.ctx, new Map([[0, [source]]]), [lineBlock], {
      ...state,
      renderingType,
    })
    const tagged = (op: string, fn: jest.Mock) =>
      fn.mock.calls.map((c: number[], k: number) => ({
        order: fn.mock.invocationCallOrder[k]!,
        op: `${op}(${Math.round(c[0]!)},${Math.round(c[1]!)})`,
      }))
    return [...tagged('M', mock.ctx.moveTo), ...tagged('L', mock.ctx.lineTo)]
      .sort((a, b) => a.order - b.order)
      .map(o => o.op)
  }

  test('an interpolated line through exactly zero restarts at zero', () => {
    expect(opsThroughZero(RENDERING_TYPE_LINE_CENTER)).toEqual([
      'M(40,50)',
      'L(40,50)',
      'L(80,100)',
      'M(200,100)',
      'L(280,50)',
      'M(80,100)',
      'L(120,150)',
      'L(200,100)',
    ])
  })

  test('a step line through exactly zero restarts at zero', () => {
    expect(opsThroughZero(RENDERING_TYPE_LINE)).toEqual([
      'M(0,100)',
      'L(0,50)',
      'L(80,50)',
      'L(80,100)',
      'M(160,100)',
      'L(240,100)',
      'L(240,50)',
      'L(320,50)',
      'L(320,100)',
      'M(80,100)',
      'L(80,150)',
      'L(160,150)',
      'L(160,100)',
    ])
  })

  test('a line crossing two cuts takes each band color between them', () => {
    const mock = createMockCanvas()
    const source = {
      ...makeSource([5, -5], [0, 100], [100, 200], RENDERING_TYPE_LINE_CENTER),
      color: [0, 0, 1] as [number, number, number],
      negColor: [1, 0, 0] as [number, number, number],
    }
    paintWiggle(mock.ctx, new Map([[0, [source]]]), [lineBlock], {
      ...state,
      renderingType: RENDERING_TYPE_LINE_CENTER,
      cuts: [-2, 2],
      innerColors: [[0, 1, 0]],
      rampLut: null,
      rowFade: false,
      minBarHeightPx: 0,
    })
    const pts = (calls: number[][]) =>
      calls.map(c => [
        Math.round(c[0]! * 1000) / 1000,
        Math.round(c[1]! * 1000) / 1000,
      ])
    expect(mock.strokeStyles).toEqual([
      'rgba(0,0,255,1)',
      'rgba(0,255,0,1)',
      'rgba(255,0,0,1)',
    ])
    expect(pts(mock.ctx.moveTo.mock.calls)).toEqual([
      [40, 50],
      [64, 80],
      [96, 120],
    ])
    expect(pts(mock.ctx.lineTo.mock.calls)).toEqual([
      [40, 50],
      [64, 80],
      [96, 120],
      [120, 150],
    ])
  })

  test('the step line splits its vertical steps at the pivot', () => {
    const { strokeStyles, moves, lines } = paintSigned(RENDERING_TYPE_LINE)
    expect(strokeStyles).toEqual(['rgba(0,0,255,1)', 'rgba(255,0,0,1)'])
    expect(moves).toEqual([
      [0, 100],
      [160, 100],
      [80, 100],
    ])
    expect(lines).toEqual([
      [0, 50],
      [80, 50],
      [80, 100],
      [80, 150],
      [160, 150],
      [160, 100],
    ])
  })
})

// A threshold the score domain excludes. Domain [0, 10] with the cut at 15: no
// bin reaches it, so no rendering may paint the above-cut color.
//
// The xyplot never did — `bandColorsAbgr` bands raw scores. The line family
// bands screen y, and a cut outside the domain used to normalize to the same
// clamped row edge that a score at the top of the domain does, so the tie read
// as crossed and the same data changed color when the user switched plot type.
// Both sides answer here, because a test written from either one alone passes
// against the version that disagreed.
describe('a cut outside the domain parts nothing', () => {
  const posColor: [number, number, number] = [0, 0, 1]
  const negColor: [number, number, number] = [1, 0, 0]
  const scores = [10, 4]
  const starts = [0, 100]
  const ends = [100, 200]
  const cutState = { ...lineState, cuts: [15] }
  const below = 'rgba(255,0,0,1)'
  const above = 'rgba(0,0,255,1)'

  const bandOf = (abgr: number) =>
    abgr === normalizedRgbToABGR(...negColor)
      ? below
      : abgr === normalizedRgbToABGR(...posColor)
        ? above
        : `unknown ${abgr}`

  function xyplotBands() {
    const featurePositions = new Uint32Array(scores.length * 2)
    for (let i = 0; i < scores.length; i++) {
      featurePositions[i * 2] = starts[i]!
      featurePositions[i * 2 + 1] = ends[i]!
    }
    const featureScores = new Float32Array(scores)
    const [layer] = makeSummaryLayers({
      data: {
        featurePositions,
        featureScores,
        featureMinScores: featureScores,
        featureMaxScores: featureScores,
        numFeatures: scores.length,
        hasSummaryScores: false,
      },
      summaryField: 'score',
      extent: 'none',
      posColor,
      negColor,
      origin: 0,
      cuts: cutState.cuts,
      innerColors: [],
      renderingType: RENDERING_TYPE_XYPLOT,
      gradient: false,
    })
    return [...layer!.colorsAbgr!].map(bandOf)
  }

  function lineBands(renderingType: WiggleRenderingType) {
    const mock = createMockCanvas()
    const source = {
      ...makeSource(scores, starts, ends, renderingType),
      color: posColor,
      negColor,
    }
    paintWiggle(mock.ctx, new Map([[0, [source]]]), [lineBlock], {
      ...cutState,
      renderingType,
    })
    return mock.strokeStyles
  }

  test('the xyplot leaves every bar below it', () => {
    expect(xyplotBands()).toEqual([below, below])
  })

  test('the step line agrees with the xyplot', () => {
    expect(lineBands(RENDERING_TYPE_LINE)).toEqual([...new Set(xyplotBands())])
  })

  test('the interpolated line agrees with the xyplot', () => {
    expect(lineBands(RENDERING_TYPE_LINE_CENTER)).toEqual([
      ...new Set(xyplotBands()),
    ])
  })

  // A peak clipped at the top of a [0, 10] plot still scores past the cut at
  // 15: the line colors it by its score, as the bar does, and not by the row
  // edge it is drawn on.
  test('a score past the domain keeps its side of the cut', () => {
    const peak = [20, 4]
    for (const renderingType of [
      RENDERING_TYPE_LINE,
      RENDERING_TYPE_LINE_CENTER,
    ]) {
      const mock = createMockCanvas()
      paintWiggle(
        mock.ctx,
        new Map([
          [
            0,
            [
              {
                ...makeSource(peak, starts, ends, renderingType),
                color: posColor,
                negColor,
              },
            ],
          ],
        ]),
        [lineBlock],
        { ...cutState, renderingType },
      )
      expect(mock.strokeStyles).toEqual([above, below])
    }
  })

  test('the step line colors its level run by the score and its rise by the row', () => {
    const mock = createMockCanvas()
    paintWiggle(
      mock.ctx,
      new Map([
        [
          0,
          [
            {
              ...makeSource([20], [0], [100], RENDERING_TYPE_LINE),
              color: posColor,
              negColor,
            },
          ],
        ],
      ]),
      [lineBlock],
      { ...cutState, renderingType: RENDERING_TYPE_LINE },
    )
    // the level run at the clipped top is above the cut, and the rise and
    // drop, every pixel of which shows a value under 10, are below it
    expect(mock.strokeStyles).toEqual([above, below])
    const lines = mock.ctx.lineTo.mock.calls as [number, number][]
    expect(lines).toContainEqual([80, 0])
    expect(lines).toContainEqual([0, 0])
  })

  test('a cut inside the domain still parts both renderings', () => {
    const inside = { ...cutState, cuts: [6] }
    const mock = createMockCanvas()
    paintWiggle(
      mock.ctx,
      new Map([
        [
          0,
          [
            {
              ...makeSource(scores, starts, ends, RENDERING_TYPE_LINE_CENTER),
              color: posColor,
              negColor,
            },
          ],
        ],
      ]),
      [lineBlock],
      { ...inside, renderingType: RENDERING_TYPE_LINE_CENTER },
    )
    expect(mock.strokeStyles).toEqual([above, below])
  })
})
