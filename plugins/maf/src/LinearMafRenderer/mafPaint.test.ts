import { createCanvas } from '@napi-rs/canvas'

import { buildMafChannels } from './mafChannels.ts'
import { MAF_ROWS_MARKS, MAF_ROW_MARK } from './mafMarks.ts'
import { GAP_STROKE_OFFSET } from './rendering/types.ts'

import type { MarkContext2D } from '@jbrowse/render-core/marks'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'

const START = 1000
const END = 1010
const BLOCK_WIDTH = 200

function recordingCtx() {
  const rects: { x: number; y: number; w: number; h: number }[] = []
  const ctx = {
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      rects.push({ x, y, w, h })
    },
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    translate() {},
    moveTo() {},
    lineTo() {},
    bezierCurveTo() {},
    arc() {},
    ellipse() {},
    setLineDash() {},
    closePath() {},
    fill() {},
    strokeStyle: '',
    lineWidth: 1,
    strokeRect() {},
    stroke() {},
    scale() {},
    rotate() {},
  } satisfies MarkContext2D
  return { rects, ctx }
}

const A = 65

const NO_COLORS = {
  coverage: 0,
  baseA: 0,
  baseC: 0,
  baseG: 0,
  baseT: 0,
  baseN: 0,
  insertionIndicator: 0,
  softclipIndicator: 0,
  hardclipIndicator: 0,
}

function regionData(n: number, aln?: string) {
  return {
    blocks: [
      {
        startBp: START,
        endBp: START + n,
        refSeqBytes: new Uint8Array(n).fill(A),
        rows: [
          {
            rowIndex: 0,
            alignmentBytes:
              aln === undefined
                ? new Uint8Array(n).fill(A)
                : new TextEncoder().encode(aln),
          },
        ],
        empties: [],
      },
    ],
  }
}

const palette = {
  colorForBase: { a: 'green', c: 'blue', g: 'orange', t: 'red', n: 'grey' },
  matchColor: 'lightgrey',
  gapColor: 'white',
  unknownBaseColor: 'grey',
  insertionColor: 'purple',
  bridgeLineColor: 'grey',
  missingDataColor: 'lightyellow',
  conservationColor: 'grey',
  codonFill: { same: undefined, syn: 'blue', nonsyn: 'orange', stop: 'red' },
}

function state(binBp: number) {
  return {
    binBp,
    canvasWidth: BLOCK_WIDTH,
    canvasHeight: 100,
    rowsTop: 0,
    rowsHeight: 100,
    coverage: {
      height: 0,
      top: 0,
      domainMin: 0,
      domainMax: undefined,
      scaleType: 0 as const,
      symlogConstant: 1,
      minAlleleFraction: 0,
      showAlleles: true,
      showInterbase: true,
      colors: NO_COLORS,
    },
    conservation: { top: 0, height: 0, domain: [0, 1] as [number, number] },
    rowHeight: 10,
    rowProportion: 1,
    palette,
  }
}

function block(reversed: boolean): RenderBlock {
  return {
    displayedRegionIndex: 0,
    start: START,
    end: END,
    screenStartPx: 0,
    screenEndPx: BLOCK_WIDTH,
    reversed,
  }
}

function draw(reversed: boolean, n: number, binBp = 1, aln?: string) {
  const { ctx, rects } = recordingCtx()
  const s = state(binBp)
  const channels = buildMafChannels({
    blocks: regionData(n, aln).blocks,
    palette,
    matchColor: palette.matchColor,
    paints: { mismatches: true, everyBase: false },
    binBp,
  })
  MAF_ROW_MARK.paintBlock(ctx, { cells: channels }, block(reversed), s)
  return rects
}

// 20 px/bp, so a one-base error is 20px.
const PX_PER_BP = BLOCK_WIDTH / (END - START)
// a cell reaches this far under the opaque one it abuts
const SEAM = GAP_STROKE_OFFSET

// MAF paints one rect per run of same-colored reference bases, so it needs the
// same reversed-block pivot as the alignments pileup: `makeBpMapper(bp)` is a
// span's LEFT edge forward but its RIGHT edge reversed, and filling rightward
// from there covers the neighbouring bases.
describe('the MAF rows mark, cell geometry', () => {
  const cellFor = (reversed: boolean) => {
    const rects = draw(reversed, 1, 1)
    expect(rects).toHaveLength(1)
    return rects[0]!
  }

  test('forward block: cell covers its own base', () => {
    expect(cellFor(false).x).toBeCloseTo(0)
  })

  test('reversed block: cell covers its own base, not the neighbour', () => {
    // Reversed, START is the RIGHTMOST base: it spans [180,200], so its left
    // edge is 180. A painter using the bare bp→px mapper would put it at 200 —
    // off the block entirely, and one base wide of the truth.
    expect(cellFor(true).x).toBeCloseTo(BLOCK_WIDTH - PX_PER_BP)
  })
})

// The zoomed-out path samples one cell per `binBp` window and fills the whole
// window, so each rect is a multi-bp SPAN. Spans are only ever sub-pixel in
// production (encodeBinBp keeps a bin under half a CSS px), which is exactly
// why this would never be noticed by eye; PX_PER_BP is 20 here.
describe('the MAF rows mark, binned cells', () => {
  const BIN = 4
  const N = 8
  const TWO_BINS = 'AAAACCCC'

  test('forward block: bins tile left to right, one bin-span wide each', () => {
    const rects = draw(false, N, BIN, TWO_BINS)
    expect(rects).toHaveLength(2)
    expect(rects[0]!.x).toBeCloseTo(0)
    expect(rects[1]!.x).toBeCloseTo(BIN * PX_PER_BP)
    expect(rects[0]!.w).toBeCloseTo(BIN * PX_PER_BP + SEAM)
    expect(rects[1]!.w).toBeCloseTo(BIN * PX_PER_BP)
  })

  test('reversed block: a bin covers its own span, not the one after it', () => {
    const rects = draw(true, N, BIN, TWO_BINS)
    expect(rects).toHaveLength(2)
    expect(rects[0]!.x).toBeCloseTo(BLOCK_WIDTH - BIN * PX_PER_BP - SEAM)
    expect(rects[1]!.x).toBeCloseTo(BLOCK_WIDTH - 2 * BIN * PX_PER_BP)
    expect(rects[0]!.w).toBeCloseTo(BIN * PX_PER_BP + SEAM)
  })

  test('reversing mirrors the bins about the block, base for base', () => {
    // Not "the same screen span": reversed puts the lowest bp on the RIGHT, so
    // the 8 drawn bases move from the block's left 160px to its right 160px.
    // Exact mirrors are the strongest statement that no bin drifted.
    const spans = (reversed: boolean) =>
      draw(reversed, N, BIN, TWO_BINS)
        .map(r => [r.x, r.x + r.w] as const)
        .sort((a, b) => a[0] - b[0])

    const mirrored = spans(false)
      .map(([lo, hi]) => [BLOCK_WIDTH - hi, BLOCK_WIDTH - lo] as const)
      .sort((a, b) => a[0] - b[0])

    spans(true).forEach(([lo, hi], i) => {
      expect(lo).toBeCloseTo(mirrored[i]![0])
      expect(hi).toBeCloseTo(mirrored[i]![1])
    })
  })

  test('a trailing partial bin clamps to the block end', () => {
    const rects = draw(false, 6, BIN, 'AAAACC')
    expect(rects).toHaveLength(2)
    expect(rects[1]!.w).toBeCloseTo(2 * PX_PER_BP)
  })
})

describe('the MAF rows mark, runs', () => {
  test('a run of one color is one rect', () => {
    const rects = draw(false, 5, 1, 'AAAAA')
    expect(rects).toHaveLength(1)
    expect(rects[0]!.x).toBeCloseTo(0)
    expect(rects[0]!.w).toBeCloseTo(5 * PX_PER_BP)
  })

  test('a reversed run spans the same bases from the other end', () => {
    const rects = draw(true, 5, 1, 'AAAAA')
    expect(rects).toHaveLength(1)
    expect(rects[0]!.x).toBeCloseTo(BLOCK_WIDTH - 5 * PX_PER_BP)
    expect(rects[0]!.w).toBeCloseTo(5 * PX_PER_BP)
  })

  test('a color change ends the run', () => {
    const rects = draw(false, 5, 1, 'AACAA')
    expect(rects.map(r => r.x)).toEqual([0, 2 * PX_PER_BP, 3 * PX_PER_BP])
    expect(rects[0]!.w).toBeCloseTo(2 * PX_PER_BP + SEAM)
  })
})

// A gap run reaching either end of the block measures where the MAF was
// chunked, not the alignment, so those columns paint nothing at all — the same
// blank the sample gets in blocks it is absent from.
describe('the MAF rows mark, boundary gaps', () => {
  test('a trailing gap run paints no cells', () => {
    expect(draw(false, 5, 1, 'ACA--').map(r => r.x)).toEqual([
      0,
      PX_PER_BP,
      2 * PX_PER_BP,
    ])
  })

  test('a leading gap run paints no cells', () => {
    expect(draw(false, 5, 1, '--ACA')[0]!.x).toBeCloseTo(2 * PX_PER_BP)
  })

  test('an all-gap row paints nothing', () => {
    expect(draw(false, 5, 1, '-----')).toHaveLength(0)
  })

  test('an interior gap run still paints', () => {
    expect(draw(false, 5, 1, 'A--AC')).toHaveLength(4)
  })
})

// A field fills the row through spans of its own and the cells carry only the
// bases that paint, so the cells have to paint after the fill or the fill
// covers every mismatch.
test('the mismatches paint over a field fill', () => {
  const { ctx } = recordingCtx()
  const painted: { x: number; w: number; color: unknown }[] = []
  ctx.fillRect = (x: number, _y: number, w: number) => {
    painted.push({ x, w, color: ctx.fillStyle })
  }
  const cells = buildMafChannels({
    blocks: regionData(10, 'AACAAAAAAA').blocks,
    palette,
    matchColor: 'rgba(0,0,0,0)',
    paints: { mismatches: true, everyBase: false },
    binBp: 1,
  })
  const fill = {
    x: Uint32Array.of(START),
    x2: Uint32Array.of(END),
    row: Uint32Array.of(0),
    color: Uint32Array.of(0xff00ff00),
    count: 1,
  }
  const s = state(1)
  for (const mark of MAF_ROWS_MARKS) {
    mark.paintBlock(ctx, { cells, identity: fill }, block(false), s)
  }
  const mismatchX = (2 * BLOCK_WIDTH) / (END - START)
  const last = painted.findLast(
    r => r.x <= mismatchX + 1 && r.x + r.w >= mismatchX + 1,
  )
  expect(last?.color).not.toBe(painted[0]!.color)
  expect(painted[0]!.w).toBeGreaterThan(BLOCK_WIDTH / 2)
  expect(last?.w).toBeCloseTo(PX_PER_BP)
})

const TRANSLUCENT = 'rgba(0,0,0,0.12)'
const OPAQUE = '#d3d3d3'

// Mean blueness of a row with a mismatch at `divergence` of its bases, drawn
// `scale` times as wide; 32 puts every base over whole pixels, the true ink.
function mismatchInk(divergence: number, matchColor: string, scale: number) {
  const n = 600
  const width = 200 * scale
  let seed = 7
  const aln = Array.from({ length: n }, () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648 < divergence ? 'CGT'[seed % 3] : 'A'
  }).join('')
  const canvas = createCanvas(width, 10)
  const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, width, 10)
  const cells = buildMafChannels({
    blocks: regionData(n, aln).blocks,
    palette: {
      ...palette,
      colorForBase: { c: '#0000ff', g: '#0000fe', t: '#0000fd' },
    },
    matchColor,
    paints: { mismatches: true, everyBase: false },
    binBp: 1,
  })
  MAF_ROW_MARK.paintBlock(
    ctx,
    { cells },
    { ...block(false), end: START + n, screenEndPx: width },
    { ...state(1), canvasWidth: width },
  )
  const { data } = ctx.getImageData(0, 5, width, 1)
  let ink = 0
  for (let i = 0; i < data.length; i += 4) {
    ink += data[i + 2]! - data[i]!
  }
  return ink / width
}

test.each([
  [0.1, TRANSLUCENT],
  [0.5, TRANSLUCENT],
  [0.1, OPAQUE],
  [0.5, OPAQUE],
])(
  'sub-pixel mismatches, %s of the bases, paint their true ink over %s',
  (divergence, matchColor) => {
    const ratio =
      mismatchInk(divergence, matchColor, 1) /
      mismatchInk(divergence, matchColor, 32)
    expect(ratio).toBeGreaterThan(0.92)
    expect(ratio).toBeLessThan(1.08)
  },
)
