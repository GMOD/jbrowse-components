import { autorun } from 'mobx'

import {
  MAX_CANVAS_DIM_PX,
  MAX_DPR,
  bpAtPx,
  bpAtPxExact,
  backingScale,
  bpProjection,
  devicePxSpan,
  forEachClippedBlock,
  getDpr,
  getPreparedCanvas2D,
  makeBpMapper,
  makeCellLeftMapper,
  maxCanvasCssPx,
  projectBp,
  regionAtPixel,
  spanLeft,
  spanRect,
  syncCanvasSize,
  withClip,
} from './canvas2dUtils.ts'

import type { BpRegionBounds } from './renderBlock.ts'

function makeFakeCanvas(ctx: unknown) {
  const calls = { setTransform: 0, clearRect: 0 }
  const fakeCtx = {
    setTransform() {
      calls.setTransform++
    },
    clearRect() {
      calls.clearRect++
    },
  }
  const canvas = {
    width: 0,
    height: 0,
    style: {},
    getContext: () => (ctx === undefined ? fakeCtx : ctx),
  }
  return { canvas, fakeCtx, calls }
}

test('returns null when the canvas ref is null', () => {
  expect(getPreparedCanvas2D(null, 100, 20)).toBeNull()
})

test('returns null when getContext yields null', () => {
  const { canvas } = makeFakeCanvas(null)
  expect(
    getPreparedCanvas2D(canvas as unknown as HTMLCanvasElement, 100, 20),
  ).toBeNull()
})

test('returns the prepared context and applies the DPR backing-store sizing', () => {
  const { canvas, fakeCtx, calls } = makeFakeCanvas(undefined)
  const ctx = getPreparedCanvas2D(
    canvas as unknown as HTMLCanvasElement,
    100,
    20,
  )
  expect(ctx).toBe(fakeCtx)
  // prepareCanvas ran: backing store sized to CSS * dpr (dpr=1 in jsdom) and
  // the transform/clear were applied.
  expect(canvas.width).toBe(100)
  expect(canvas.height).toBe(20)
  expect(calls.setTransform).toBe(1)
  expect(calls.clearRect).toBe(1)
})

test('devicePxSpan edge-rounds so the right edge never exceeds round(cssEnd*dpr)', () => {
  // width-rounding round(3*1.5)=5 gives right edge 1496+5=1501; edge-rounding
  // pins it to round(1000*1.5)=1500.
  expect(devicePxSpan(997, 1000, 1.5)).toEqual({ start: 1496, width: 4 })
})

test('devicePxSpan produces abutting spans with no seam or overlap', () => {
  const dpr = 1.5
  for (let b = 100; b < 140; b++) {
    const left = devicePxSpan(b - 1, b, dpr)
    const right = devicePxSpan(b, b + 1, dpr)
    expect(left.start + left.width).toBe(right.start)
  }
})

test('clamps an oversized backing store to the safe max instead of throwing', () => {
  const canvas = {
    width: 0,
    height: 0,
    style: {} as { width?: string; height?: string },
  }
  syncCanvasSize(
    canvas as unknown as HTMLCanvasElement,
    1000,
    MAX_CANVAS_DIM_PX + 5000,
  )
  // backing store capped to the limit, but CSS size stays the requested value
  expect(canvas.height).toBe(MAX_CANVAS_DIM_PX)
  expect(canvas.width).toBe(1000)
  expect(canvas.style.height).toBe(`${MAX_CANVAS_DIM_PX + 5000}px`)
})

// The clamp above is only half the story: what the caller does with the ratio
// afterwards is what decides whether a clamped canvas draws at reduced
// resolution or not at all. `syncCanvasSize` reports the scale each axis
// ACTUALLY got, and on the clamped axis that is below `getDpr()` — a caller
// deriving its rects from the true dpr instead asks for a viewport taller than
// the attachment, which WebGPU rejects, blanking the track with no error
// anywhere. Measured on a retina panel 2026-08-22.
test('the reported scale follows the backing store, not the screen', () => {
  const canvas = document.createElement('canvas')
  const cssHeight = MAX_CANVAS_DIM_PX + 5000
  const { scale } = syncCanvasSize(canvas, 1000, cssHeight)
  // unclamped axis: exactly the device ratio
  expect(scale.x).toBe(getDpr())
  // clamped axis: whatever fits, which is less
  expect(scale.y).toBe(MAX_CANVAS_DIM_PX / cssHeight)
  expect(scale.y).toBeLessThan(getDpr())
  // and the rect a caller builds from it lands inside the store
  expect(Math.round(cssHeight * scale.y)).toBe(MAX_CANVAS_DIM_PX)
})

function withDpr<T>(dpr: number, run: () => T) {
  const before = window.devicePixelRatio
  window.devicePixelRatio = dpr
  try {
    return run()
  } finally {
    window.devicePixelRatio = before
  }
}

// 1266 CSS px at dpr 1.25 is 1582.5 device px: a box that size made the
// browser stretch the 1583 px store into it and resample every column.
test('the CSS box spans the whole device px the store holds', () => {
  withDpr(1.25, () => {
    const canvas = document.createElement('canvas')
    canvas.style.width = '1266px'
    const { scale } = syncCanvasSize(canvas, 1266, 361)
    expect(canvas.width).toBe(1583)
    expect(canvas.height).toBe(451)
    expect(scale).toEqual({ x: 1.25, y: 1.25 })
    expect(backingScale(1266)).toBe(1.25)
    for (const [extent, min, max, backing] of [
      [canvas.style.width, canvas.style.minWidth, canvas.style.maxWidth, 1583],
      [
        canvas.style.height,
        canvas.style.minHeight,
        canvas.style.maxHeight,
        451,
      ],
    ] as const) {
      expect(Number.parseFloat(extent) * 1.25).toBeCloseTo(backing, 9)
      expect(min).toBe(extent)
      expect(max).toBe(extent)
    }
  })
})

// The Canvas2D twin of the pivot inside the shaders' extendToMinWidthX. When a
// mark is widened to a floor, both must grow it away from the feature's start,
// or the fallback painter and the shader disagree by up to that floor on
// reversed blocks.
describe('spanLeft', () => {
  test('a span already wider than the floor is unaffected by the pivot', () => {
    // width === |dx|, so the result is just min(x1, x2) either way.
    expect(spanLeft(10, 20, 10)).toBe(10)
    expect(spanLeft(20, 10, 10)).toBe(10)
  })

  test('forward: the widened mark grows right off the anchored start', () => {
    expect(spanLeft(10, 10.5, 2)).toBe(10)
  })

  test('reversed: the widened mark grows left off the anchored start', () => {
    // Flipped, x1 is the feature's start *and* its right edge, so the mark hangs
    // to the left of it. Anchoring min(x1, x2) would put it at 9.5 — sliding the
    // mark toward the block's end, which is the bug this pivot exists to stop.
    expect(spanLeft(10, 9.5, 2)).toBe(8)
    expect(spanLeft(500, 499, 2)).toBe(498)
  })

  test('a zero-length span has no orientation and grows right', () => {
    // Matches the shader, where dx == 0 takes the +minWidth branch.
    expect(spanLeft(10, 10, 2)).toBe(10)
  })

  test('the anchored start edge always bounds the painted span', () => {
    for (const [x1, x2] of [
      [10, 10.5],
      [10, 9.5],
    ] as const) {
      const left = spanLeft(x1, x2, 2)
      expect([left, left + 2]).toContain(x1)
    }
  })
})

// spanLeft's pivot and the min-width floor as one value, for the consumers that
// want the numbers rather than a fill. A painter and the hover box that has to
// line up with it are the pair this exists for.
describe('spanRect', () => {
  const forward = (bp: number) => bp
  const reversed = (bp: number) => 1000 - bp

  test('with no floor it is plain screen ordering', () => {
    expect(spanRect(forward, 100, 140)).toEqual({ left: 100, width: 40 })
    expect(spanRect(reversed, 100, 140)).toEqual({ left: 860, width: 40 })
  })

  test('a sub-pixel span grows away from startBp, on both orientations', () => {
    // Forward the start is the left edge, so the mark grows right from 100.
    expect(spanRect(forward, 100, 100.5, 2)).toEqual({ left: 100, width: 2 })
    // Reversed the start is the RIGHT edge (x=900), so it grows left to 898.
    // Anchoring the leftmost edge instead would put it at 899.5 — the slide
    // that shows only on flipped regions.
    expect(spanRect(reversed, 100, 100.5, 2)).toEqual({ left: 898, width: 2 })
  })

  test('the reversed rect mirrors the forward one about the block', () => {
    const f = spanRect(forward, 100, 140, 2)
    const r = spanRect(reversed, 100, 140, 2)
    expect(r.width).toBe(f.width)
    expect(r.left + r.width).toBe(1000 - f.left)
  })

  test('it is spanLeft paired with the floor it was widened by', () => {
    for (const [a, b] of [
      [100, 140],
      [100, 100.5],
      [140, 140],
    ] as const) {
      for (const toX of [forward, reversed]) {
        const { left, width } = spanRect(toX, a, b, 2)
        expect(width).toBe(Math.max(2, Math.abs(toX(b) - toX(a))))
        expect(left).toBe(spanLeft(toX(a), toX(b), width))
      }
    }
  })
})

describe('makeBpMapper', () => {
  function twoLiteralMakeBpMapper(bounds: BpRegionBounds) {
    const { start, end, screenStartPx, screenEndPx, reversed } = bounds
    const span = end - start
    const w = screenEndPx - screenStartPx
    return reversed
      ? (bp: number) => screenEndPx - ((bp - start) / span) * w
      : (bp: number) => screenStartPx + ((bp - start) / span) * w
  }

  function seeded(seed: number) {
    let s = seed
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0
      return s / 4294967296
    }
  }

  function logUniform(rand: () => number, lo: number, hi: number) {
    return lo * (hi / lo) ** rand()
  }

  const edgeBlocks: BpRegionBounds[] = [
    { start: 100, end: 110, screenStartPx: 0, screenEndPx: 100 },
    {
      start: 14468.99356617647,
      end: 14499.99356617647,
      screenStartPx: 0,
      screenEndPx: 1088,
    },
    { start: 1000, end: 6000, screenStartPx: 12.25, screenEndPx: 12.55 },
    { start: 0, end: 248_956_422, screenStartPx: 0, screenEndPx: 1600 },
    {
      start: 2 ** 31 - 7919.5,
      end: 2 ** 31 + 4096.25,
      screenStartPx: -333.3333,
      screenEndPx: 1234.5678,
    },
    {
      start: 2 ** 32 - 20_001,
      end: 2 ** 32 - 1,
      screenStartPx: 800.1,
      screenEndPx: 1600,
    },
    { start: 5000, end: 5000, screenStartPx: 10, screenEndPx: 20 },
    { start: 5000, end: 5010, screenStartPx: 20, screenEndPx: 20 },
    { start: 5000, end: 5000, screenStartPx: 20, screenEndPx: 20 },
  ]

  function randomBlock(rand: () => number): BpRegionBounds {
    const start = Math.floor(rand() * 2 ** 32) + (rand() < 0.5 ? rand() : 0)
    const span = logUniform(rand, 1, 20_000)
    const screenStartPx = (rand() - 0.5) * 8000
    return {
      start,
      end: start + (rand() < 0.5 ? Math.ceil(span) : span),
      screenStartPx,
      screenEndPx: screenStartPx + logUniform(rand, 1e-3, 8000),
    }
  }

  function bpsAcross({ start, end }: BpRegionBounds) {
    const bps = [start - 1, start, end, end + 1]
    const step = Math.max(0.5, (end - start) / 20_000)
    for (let bp = Math.floor(start) - 2; bp <= Math.ceil(end) + 2; bp += step) {
      bps.push(bp)
    }
    return bps
  }

  test('returns the two-literal mapper it replaced, bit for bit', () => {
    const rand = seeded(2026)
    const blocks = [
      ...edgeBlocks,
      ...Array.from({ length: 100 }, () => randomBlock(rand)),
    ]
    const mismatches: string[] = []
    let checked = 0
    for (const block of blocks) {
      for (const bounds of [block, { ...block, reversed: true }]) {
        const expected = twoLiteralMakeBpMapper(bounds)
        const toX = makeBpMapper(bounds)
        const projection = bpProjection(bounds)
        for (const bp of bpsAcross(bounds)) {
          const want = expected(bp)
          const got = toX(bp)
          const projected = projectBp(projection, bp)
          if (!Object.is(got, want) || !Object.is(projected, want)) {
            mismatches.push(
              `${JSON.stringify(bounds)} bp ${bp}: ${got} and ${projected} against ${want}`,
            )
          }
          checked++
        }
      }
    }
    expect(mismatches.slice(0, 5)).toEqual([])
    expect(checked).toBeGreaterThan(500_000)
  })
})

// The pivot every Canvas2D per-base cell painter needs. `makeBpMapper(bp)` is
// the cell's left edge only on a forward block; reversed, bp runs leftward so it
// lands on the cell's RIGHT edge and a rect filled rightward from it covers the
// wrong base. One base of error: invisible zoomed out, glaring zoomed in, and
// only on flipped regions.
describe('makeCellLeftMapper', () => {
  // bp 100..110 across [0,100] => 10 px/bp. bp 100 owns [0,10] forward; it's the
  // rightmost base reversed, owning [90,100].
  const span: BpRegionBounds = {
    start: 100,
    end: 110,
    screenStartPx: 0,
    screenEndPx: 100,
  }

  test('forward: identical to makeBpMapper (no shift)', () => {
    const cellLeft = makeCellLeftMapper(span)
    const bpToPx = makeBpMapper(span)
    for (const bp of [100, 105, 109]) {
      expect(cellLeft(bp)).toBeCloseTo(bpToPx(bp))
    }
  })

  test('forward: left edge of the base cell', () => {
    const cellLeft = makeCellLeftMapper(span)
    expect(cellLeft(100)).toBeCloseTo(0)
    expect(cellLeft(105)).toBeCloseTo(50)
  })

  test('reversed: left edge of that same base, one cell left of makeBpMapper', () => {
    const rev = { ...span, reversed: true }
    const cellLeft = makeCellLeftMapper(rev)
    const bpToPx = makeBpMapper(rev)
    // bp 100 spans [90,100]: makeBpMapper gives its right edge (100).
    expect(bpToPx(100)).toBeCloseTo(100)
    expect(cellLeft(100)).toBeCloseTo(90)
    expect(cellLeft(105)).toBeCloseTo(40)
  })

  test('cells tile without gap or overlap in both orientations', () => {
    for (const reversed of [false, true]) {
      const cellLeft = makeCellLeftMapper({ ...span, reversed })
      const pxPerBp = 10
      for (let bp = 100; bp < 109; bp++) {
        const here = cellLeft(bp)
        const next = cellLeft(bp + 1)
        // Neighboring cells sit exactly one cell apart, sign set by orientation.
        expect(Math.abs(next - here)).toBeCloseTo(pxPerBp)
      }
    }
  })

  test('honors screenStartPx offset and fractional zoom', () => {
    // 10bp across 5px => 0.5 px/bp, offset by 20.
    const tiny = { start: 100, end: 110, screenStartPx: 20, screenEndPx: 25 }
    expect(makeCellLeftMapper(tiny)(100)).toBeCloseTo(20)
    expect(makeCellLeftMapper({ ...tiny, reversed: true })(100)).toBeCloseTo(
      24.5,
    )
  })
})

// The inverse of makeCellLeftMapper — which base a pixel landed on — so it
// carries the same one-base pivot, and the same flipped-region trap.
describe('bpAtPx', () => {
  // bp 100..110 across [0,100] => 10 px/bp, one whole base per 10 columns
  const span: BpRegionBounds = {
    start: 100,
    end: 110,
    screenStartPx: 0,
    screenEndPx: 100,
  }

  test('every pixel of a base cell resolves back to that base, both orientations', () => {
    for (const reversed of [false, true]) {
      const bounds = { ...span, reversed }
      const cellLeft = makeCellLeftMapper(bounds)
      for (let bp = 100; bp < 110; bp++) {
        const left = cellLeft(bp)
        expect(bpAtPx(left, bounds)).toBe(bp)
        expect(bpAtPx(left + 5, bounds)).toBe(bp)
        expect(bpAtPx(left + 9.99, bounds)).toBe(bp)
      }
    }
  })

  test('the first pixel column names the base painted there', () => {
    // reversed, flooring the raw inverse gave 110 here — outside the block
    expect(bpAtPx(0, { ...span, reversed: true })).toBe(109)
    expect(bpAtPx(0, span)).toBe(100)
  })

  test('never leaves the block over its full width', () => {
    for (const reversed of [false, true]) {
      for (let px = 0; px < 100; px += 0.5) {
        const bp = bpAtPx(px, { ...span, reversed })
        expect(bp).toBeGreaterThanOrEqual(100)
        expect(bp).toBeLessThan(110)
      }
    }
  })

  test('honors screenStartPx offset', () => {
    const offset = { ...span, screenStartPx: 20, screenEndPx: 120 }
    expect(bpAtPx(20, offset)).toBe(100)
    expect(bpAtPx(20, { ...offset, reversed: true })).toBe(109)
  })

  // The bounds a hit test is actually handed. A block's edges are laid out in
  // PIXELS, so `visibleBlocks` reports bp edges with a fraction on them
  // (`14468.99356617647` is a real one, off the 31bp window
  // `alignments_sort_by_base` opens), and every test above hides that by
  // starting on a whole base.
  //
  // Returning a base means returning an integer. Flooring the offset and adding
  // a fractional anchor carried the fraction straight out, and the callers that
  // index a base by equality then matched nothing at all — the pileup drew a
  // mismatch column its own right-click could not find.
  describe('an anchor that is not on a base boundary', () => {
    const frac: BpRegionBounds = {
      start: 14468.99356617647,
      end: 14499.99356617647,
      screenStartPx: 0,
      screenEndPx: 1088,
    }

    test('names a whole base', () => {
      for (const reversed of [false, true]) {
        for (let px = 0; px < 1088; px += 0.5) {
          expect(Number.isInteger(bpAtPx(px, { ...frac, reversed }))).toBe(true)
        }
      }
    })

    // A quarter, half and three quarters into each cell rather than at its
    // edges: a fractional anchor puts every base boundary at a fractional
    // pixel, and no double-precision spelling resolves the boundary pixel
    // itself both ways (the boundary the painter rounded to can sit either side
    // of the true one). Against an exact rational oracle over 3.7M samples on
    // such anchors this spelling misses 696, all of them that pixel; the
    // shipped one missed all 3,076,480. On a whole-base anchor both are exact.
    test('every pixel of a cell resolves back to the base painted there', () => {
      for (const reversed of [false, true]) {
        const bounds = { ...frac, reversed }
        const cellLeft = makeCellLeftMapper(bounds)
        const pxPerBp = 1088 / 31
        for (let bp = 14469; bp < 14499; bp++) {
          const left = cellLeft(bp)
          for (const into of [0.25, 0.5, 0.75]) {
            expect(bpAtPx(left + into * pxPerBp, bounds)).toBe(bp)
          }
        }
      }
    })

    test('the column a 1bp highlight is drawn in names that base', () => {
      // getHighlightCoords' own arithmetic: the band's left edge and its
      // centre, which is where an anchored click lands. Both sat one base low.
      const toX = makeBpMapper(frac)
      const left = toX(14480)
      expect(bpAtPx(left, frac)).toBe(14480)
      expect(bpAtPx(left + (toX(14481) - left) / 2, frac)).toBe(14480)
    })

    // Splitting the anchor is what the tests above ask for, but returning an
    // integer is not: `Math.floor(start + offset)` passes every one of them and
    // is a whole base out here. `start + offset` is 8.006433823529411 past
    // 14468.99356617647, which is BELOW 14477 exactly and rounds to it — the
    // sum's ULP at genome scale is coarser than the gap it has to resolve, so
    // the boundary the anchor's own fraction puts near this pixel swallows it.
    // Adding only the sub-base remainder keeps the sum at 8.999999999999678,
    // which floors where the exact value does. That is the whole reason for the
    // split rather than the one-line spelling, so it gets a case of its own.
    test('the genome-scale addend stays out of the rounded sum', () => {
      expect(bpAtPx(281, frac)).toBe(14476)
      expect(14468.99356617647 + (281 * 31) / 1088).toBe(14477)
    })
  })

  // A pixel that lands EXACTLY on a base boundary must name the base starting
  // there. These are not contrived floats — each px below divides the block at
  // a whole base: 560 * 90 / 800 = 63, and 1408 * 75 / 1920 = 55, both exact in
  // real arithmetic.
  //
  // They are also what the previous spelling got wrong. It formed
  // `frac = px / width` and floored `frac * span`, which rounds twice: 560/800
  // is 0.7, not representable, and 0.7 * 90 comes out 62.99999999999999, so the
  // cursor sitting on base 63's first column reported base 62 — and 27 instead
  // of 26 with the region flipped. `bpAtPx` multiplies before dividing, so the
  // one division is the only rounding and an exact quotient stays exact.
  //
  // Measured against an exact rational oracle over 11.6M realistic samples
  // (integer through eighth-pixel cursor positions, chr1-scale starts, 1bp to
  // 3Mb spans, both orientations, fractional block offsets), the fused form is
  // exact on all of them and the `frac` form named the wrong base 4202 times.
  test.each([
    // [spanBp, width, px, forward base, reversed base]
    [90, 800, 560, 63, 26],
    [75, 1920, 1408, 55, 19],
  ])(
    'a pixel on an exact base boundary names that base (%ibp over %ipx)',
    (spanBp, width, px, forwardBp, reversedBp) => {
      const bounds: BpRegionBounds = {
        start: 0,
        end: spanBp,
        screenStartPx: 0,
        screenEndPx: width,
      }
      expect(bpAtPx(px, bounds)).toBe(forwardBp)
      expect(bpAtPx(px, { ...bounds, reversed: true })).toBe(reversedBp)
    },
  )

  // The same property as a sweep, so a future rewrite has to hold it everywhere
  // rather than at the two points above. Integer-only oracle: `i` and `spanBp`
  // are integers so the numerator is exact and the division is one rounded step.
  //
  // **`start: 0` is load-bearing here.** A chr1-scale start hides the very error
  // this is for: the old spelling ended in `Math.floor(start + frac * span)`,
  // and adding a genome-scale addend coarsens the sum's ULP far past the drift
  // in `frac * span`, so the wrong value often rounds back to the right one. The
  // large-start row is kept as well, since that masking is luck rather than a
  // guarantee.
  test.each([0, 155_000_000])(
    'agrees with exact integer arithmetic across whole blocks (start %i)',
    start => {
      for (const [spanBp, width] of [
        [90, 800],
        [75, 1920],
        [37, 997],
        [799, 1233],
      ] as const) {
        for (const reversed of [false, true]) {
          const bounds: BpRegionBounds = {
            start,
            end: start + spanBp,
            screenStartPx: 0,
            screenEndPx: width,
            reversed,
          }
          for (let i = 0; i < width * 2; i++) {
            const idx = Math.floor((i * spanBp) / (width * 2))
            const expected = reversed
              ? bounds.end - 1 - idx
              : bounds.start + idx
            expect(bpAtPx(i / 2, bounds)).toBe(expected)
          }
        }
      }
    },
  )
})

describe('bpAtPxExact', () => {
  const span: BpRegionBounds = {
    start: 100,
    end: 110,
    screenStartPx: 0,
    screenEndPx: 100,
  }

  test('inverts makeBpMapper on both orientations', () => {
    for (const reversed of [false, true]) {
      const bounds = { ...span, reversed }
      const toX = makeBpMapper(bounds)
      for (let bp = 100; bp <= 110; bp += 0.25) {
        expect(bpAtPxExact(toX(bp), bounds)).toBeCloseTo(bp, 10)
      }
    }
  })

  test('runs bp leftward on a reversed block', () => {
    expect(bpAtPxExact(0, span)).toBe(100)
    expect(bpAtPxExact(100, span)).toBe(110)
    expect(bpAtPxExact(0, { ...span, reversed: true })).toBe(110)
    expect(bpAtPxExact(100, { ...span, reversed: true })).toBe(100)
  })

  test('answers a fraction where bpAtPx answers a base', () => {
    expect(bpAtPxExact(15, span)).toBe(101.5)
    expect(bpAtPx(15, span)).toBe(101)
  })

  // Why the two are separate functions rather than one plus a floor. Forward
  // they agree; reversed, flooring the fractional answer names the neighbouring
  // base on every column that is not a cell's rightmost.
  test('flooring it stops matching bpAtPx once the block is reversed', () => {
    for (let px = 0; px < 100; px += 0.5) {
      expect(Math.floor(bpAtPxExact(px, span))).toBe(bpAtPx(px, span))
    }
    const rev = { ...span, reversed: true }
    expect(Math.floor(bpAtPxExact(15, rev))).toBe(108)
    expect(bpAtPx(15, rev)).toBe(108)
    expect(Math.floor(bpAtPxExact(10, rev))).toBe(109)
    expect(bpAtPx(10, rev)).toBe(108)
  })

  test('extrapolates past the block rather than clamping', () => {
    expect(bpAtPxExact(-10, span)).toBe(99)
    expect(bpAtPxExact(110, span)).toBe(111)
  })
})

describe('regionAtPixel', () => {
  // Adjacent regions share a pixel, which is the whole reason the upper bound
  // is exclusive: an inclusive one matches both and `find` hands back the
  // earlier region, which then owns every click meant for the later region's
  // first column.
  const first = { screenStartPx: 0, screenEndPx: 100, displayedRegionIndex: 0 }
  const second = {
    screenStartPx: 100,
    screenEndPx: 200,
    displayedRegionIndex: 1,
  }

  test('gives the shared pixel to the later region', () => {
    expect(regionAtPixel([first, second], 99.9)).toBe(first)
    expect(regionAtPixel([first, second], 100)).toBe(second)
  })

  test('answers undefined off either end, and for no regions at all', () => {
    const none: (typeof first)[] = []
    expect(regionAtPixel([first, second], -0.5)).toBeUndefined()
    expect(regionAtPixel([first, second], 200)).toBeUndefined()
    expect(regionAtPixel(none, 5)).toBeUndefined()
  })

  test('hands back the region object the caller passed in', () => {
    expect(regionAtPixel([first, second], 150)).toBe(second)
  })
})

test('syncCanvasSize keeps CSS size in step once the backing store clamps', () => {
  const canvas = document.createElement('canvas')
  const overCss = (MAX_CANVAS_DIM_PX + 1000) / getDpr()
  const evenMoreCss = (MAX_CANVAS_DIM_PX + 2000) / getDpr()

  syncCanvasSize(canvas, overCss, 100)
  expect(canvas.width).toBe(MAX_CANVAS_DIM_PX)
  expect(canvas.style.width).toBe(`${overCss}px`)

  // The backing store is pinned at the clamp, so it reports no change — but the
  // element still has to lay out at the new CSS width.
  syncCanvasSize(canvas, evenMoreCss, 100)
  expect(canvas.width).toBe(MAX_CANVAS_DIM_PX)
  expect(canvas.style.width).toBe(`${evenMoreCss}px`)
})

describe('getDpr', () => {
  const original = globalThis.devicePixelRatio

  function setDpr(value: number) {
    Object.defineProperty(globalThis, 'devicePixelRatio', {
      value,
      writable: true,
      configurable: true,
    })
  }

  afterEach(() => {
    setDpr(original)
  })

  test('passes through ratios up to the cap', () => {
    setDpr(1)
    expect(getDpr()).toBe(1)
    setDpr(1.5)
    expect(getDpr()).toBe(1.5)
    setDpr(MAX_DPR)
    expect(getDpr()).toBe(MAX_DPR)
  })

  // Cost scales with dpr², and nobody resolves past 2x. Capping inside getDpr
  // rather than at each call site is what keeps the backing store, the scissor
  // rects derived from it, and the variant-matrix shader uniform on one ratio.
  test('caps ratios above MAX_DPR', () => {
    setDpr(3)
    expect(getDpr()).toBe(MAX_DPR)
    setDpr(4)
    expect(getDpr()).toBe(MAX_DPR)
  })

  // The budget a content-sized display divides among its rows. A constant
  // captured at module load would keep the 1x value after a window moved to a
  // hi-DPI screen, and the displays read it from a computed precisely so the
  // cap follows.
  test('maxCanvasCssPx is the dpr-scaled CSS budget, and follows the dpr', () => {
    setDpr(1)
    expect(maxCanvasCssPx()).toBe(MAX_CANVAS_DIM_PX)
    setDpr(2)
    expect(maxCanvasCssPx()).toBe(MAX_CANVAS_DIM_PX / 2)
    // capped like every other dpr read, so this stops falling at 3x
    setDpr(4)
    expect(maxCanvasCssPx()).toBe(MAX_CANVAS_DIM_PX / MAX_DPR)
  })

  // What the budget is for: a canvas sized to exactly it must not clamp.
  test('a canvas at the budget is within the backing-store limit', () => {
    setDpr(2)
    const canvas = document.createElement('canvas')
    syncCanvasSize(canvas, 100, maxCanvasCssPx())
    expect(canvas.height).toBe(MAX_CANVAS_DIM_PX)
    expect(canvas.style.height).toBe(`${maxCanvasCssPx()}px`)
  })

  test('reads the ratio where the environment has no matchMedia', () => {
    const environmentMatchMedia = window.matchMedia
    Reflect.deleteProperty(window, 'matchMedia')
    setDpr(1.5)
    const seen: number[] = []
    const dispose = autorun(() => {
      seen.push(getDpr())
    })
    expect(seen).toEqual([1.5])
    dispose()
    window.matchMedia = environmentMatchMedia
  })
})

// A browser fires `change` on a resolution query when the window crosses to a
// screen of another ratio, often with no CSS resize, so nothing else wakes a
// render autorun.
describe('getDpr inside a reaction', () => {
  const original = globalThis.devicePixelRatio
  const environmentMatchMedia = window.matchMedia

  class FakeMediaQueryList extends EventTarget implements MediaQueryList {
    onchange = null

    constructor(
      readonly media: string,
      public matches: boolean,
    ) {
      super()
    }

    addListener() {}
    removeListener() {}
  }

  const lists: FakeMediaQueryList[] = []

  function moveToScreen(ratio: number) {
    Object.defineProperty(globalThis, 'devicePixelRatio', {
      value: ratio,
      writable: true,
      configurable: true,
    })
    for (const list of lists) {
      const matches = list.media === `(resolution: ${ratio}dppx)`
      if (list.matches !== matches) {
        list.matches = matches
        list.dispatchEvent(new Event('change'))
      }
    }
  }

  beforeEach(() => {
    moveToScreen(1)
    window.matchMedia = (media: string) => {
      const list = new FakeMediaQueryList(
        media,
        media === `(resolution: ${devicePixelRatio}dppx)`,
      )
      lists.push(list)
      return list
    }
  })

  afterEach(() => {
    lists.length = 0
    window.matchMedia = environmentMatchMedia
    moveToScreen(original)
  })

  test('re-runs on every move to a screen of another ratio', () => {
    const seen: number[] = []
    const dispose = autorun(() => {
      seen.push(getDpr())
    })
    moveToScreen(2)
    moveToScreen(1.5)
    moveToScreen(3)
    expect(seen).toEqual([1, 2, 1.5, MAX_DPR])
    dispose()
  })

  test('installs nothing until a reaction reads it', () => {
    expect(getDpr()).toBe(1)
    expect(lists).toEqual([])
  })
})

describe('withClip', () => {
  function makeRecordingCtx() {
    const log: string[] = []
    const rects: number[][] = []
    return {
      log,
      rects,
      ctx: {
        save: () => log.push('save'),
        restore: () => log.push('restore'),
        beginPath: () => log.push('beginPath'),
        clip: () => log.push('clip'),
        rect: (x: number, y: number, w: number, h: number) => {
          log.push('rect')
          rects.push([x, y, w, h])
        },
      },
    }
  }

  test('clips to the given rect around the paint', () => {
    const { ctx, log, rects } = makeRecordingCtx()
    withClip(ctx, 5, 10, 20, 30, () => {
      log.push('paint')
    })
    expect(log).toEqual([
      'save',
      'beginPath',
      'rect',
      'clip',
      'paint',
      'restore',
    ])
    expect(rects[0]).toEqual([5, 10, 20, 30])
  })

  test('paints nothing into an empty rect', () => {
    const { ctx, log } = makeRecordingCtx()
    withClip(ctx, 0, 10, 20, 0, () => {
      log.push('paint')
    })
    withClip(ctx, 0, 10, 0, 20, () => {
      log.push('paint')
    })
    expect(log).toEqual([])
  })

  test('restores when paint throws', () => {
    const { ctx, log } = makeRecordingCtx()
    expect(() => {
      withClip(ctx, 0, 0, 1, 1, () => {
        throw new Error('boom')
      })
    }).toThrow('boom')
    expect(log.at(-1)).toBe('restore')
  })

  // The nesting case is the one a hand-rolled pairing gets wrong: a display
  // whose bands each clip inside a block clip. An inner throw has to unwind
  // both, or the block's clip outlives the frame too.
  test('unwinds every level when an inner paint throws', () => {
    const { ctx, log } = makeRecordingCtx()
    expect(() => {
      withClip(ctx, 0, 0, 100, 100, () => {
        withClip(ctx, 0, 0, 100, 10, () => {
          throw new Error('boom')
        })
      })
    }).toThrow('boom')
    expect(log.filter(c => c === 'save')).toHaveLength(2)
    expect(log.filter(c => c === 'restore')).toHaveLength(2)
  })
})

describe('forEachClippedBlock', () => {
  function makeRecordingCtx() {
    const log: string[] = []
    const rects: number[][] = []
    return {
      log,
      rects,
      ctx: {
        save: () => log.push('save'),
        restore: () => log.push('restore'),
        beginPath: () => log.push('beginPath'),
        clip: () => log.push('clip'),
        rect: (x: number, y: number, w: number, h: number) => {
          log.push('rect')
          rects.push([x, y, w, h])
        },
      },
    }
  }

  const block = (displayedRegionIndex: number, screenStartPx: number) => ({
    displayedRegionIndex,
    start: 0,
    end: 100,
    screenStartPx,
    screenEndPx: screenStartPx + 100,
    reversed: false,
  })

  test('clips to the block span and the caller-supplied height', () => {
    const { ctx, log, rects } = makeRecordingCtx()
    forEachClippedBlock(
      ctx,
      [block(0, 10)],
      1000,
      42,
      () => 'data',
      () => {
        log.push('paint')
      },
    )
    expect(log).toEqual([
      'save',
      'beginPath',
      'rect',
      'clip',
      'paint',
      'restore',
    ])
    expect(rects[0]).toEqual([10, 0, 100, 42])
  })

  test('skips the block entirely when select returns undefined', () => {
    const { ctx, log } = makeRecordingCtx()
    forEachClippedBlock(
      ctx,
      [block(0, 10)],
      1000,
      50,
      () => undefined,
      () => {
        log.push('paint')
      },
    )
    // Not merely "paint never ran" — nothing may reach the context at all, so
    // an empty block costs neither a real context's clip round trip nor a
    // queued group on SvgCanvas.
    expect(log).toEqual([])
  })

  test('skips an off-screen block without opening a clip', () => {
    const { ctx, log } = makeRecordingCtx()
    forEachClippedBlock(
      ctx,
      [block(0, -500)],
      100,
      50,
      () => 'data',
      () => {
        log.push('paint')
      },
    )
    expect(log).toEqual([])
  })

  test('pairs save/restore per painted block and passes each block through', () => {
    const { ctx, log } = makeRecordingCtx()
    const seen: number[] = []
    forEachClippedBlock(
      ctx,
      [block(0, 0), block(1, 100), block(2, 200)],
      1000,
      50,
      b => (b.displayedRegionIndex === 1 ? undefined : b.displayedRegionIndex),
      idx => {
        seen.push(idx)
      },
    )
    expect(seen).toEqual([0, 2])
    expect(log.filter(c => c === 'save')).toHaveLength(2)
    expect(log.filter(c => c === 'restore')).toHaveLength(2)
  })

  test('restores even when paint throws, so the clip cannot leak', () => {
    const { ctx, log } = makeRecordingCtx()
    expect(() => {
      forEachClippedBlock(
        ctx,
        [block(0, 0)],
        1000,
        50,
        () => 'data',
        () => {
          throw new Error('boom')
        },
      )
    }).toThrow('boom')
    expect(log).toContain('restore')
  })
})
