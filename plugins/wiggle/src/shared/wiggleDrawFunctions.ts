import {
  abgrBlue,
  abgrGreen,
  abgrRed,
  abgrToCssRgba,
  normalizedRgbToABGR,
  setAbgrFill,
} from '@jbrowse/core/util/colorBits'
import {
  CANVAS_SEAM_PX,
  CappedPath,
  makeBpMapper,
  spanLeft,
  withClip,
} from '@jbrowse/render-core/canvas2dUtils'
import {
  BandPen,
  interleavedSpans,
  makeAbgrFill,
  rampAsThreshold,
  rowLineFrame,
  thresholdBandOf,
  traceCenter,
  traceStep,
} from '@jbrowse/render-core/marks'
import {
  SCALE_TYPE_LOG,
  SCALE_TYPE_SYMLOG,
  makeUnclampedScoreNormalizer,
} from '@jbrowse/render-core/scoreScale'
import {
  clipSide,
  clipStripTopPx,
} from '@jbrowse/render-core/shaders/clipStrip'
import {
  CLIP_STRIP_COLOR,
  CLIP_STRIP_PX,
} from '@jbrowse/render-core/shaders/clipStripConsts'
import {
  drawnRowHeightPx,
  rowBandOffsetPx,
} from '@jbrowse/render-core/shaders/rowRect'
import {
  snappedRowBottomPx,
  snappedRowTopPx,
} from '@jbrowse/render-core/shaders/rowSnap'
import { appendPointMarker, makeScoreNormalizer } from '@jbrowse/wiggle-core'

import { WIGGLE_MIN_PX } from '../util.ts'
import { makeDensityLutFillFn, makeRowFadeFn } from './getDensityColor.ts'
import { WHISKER_BAND_OPACITY } from './shaders/wiggleBand.consts.generated.ts'

import type {
  LineFrame,
  MarkContext2D,
  MarkValueScaleType,
} from '@jbrowse/render-core/marks'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'
import type { ScaleTypeCode } from '@jbrowse/render-core/scoreScale'
import type { SourceRenderData } from '@jbrowse/wiggle-core'

// One source's features painted into one block's row. Shared by every render
// mode; each mode adds its own color/size fields (see the per-fn args below).
// Built once per source per block, so spreading into it isn't a hot path.
export interface RowDraw {
  ctx: MarkContext2D
  source: SourceRenderData
  block: RenderBlock
  rowHeight: number
  rowTop: number
  // device px per CSS px of the canvas, the grid row edges snap to
  dpr: number
  domainY: [number, number]
  scaleType: ScaleTypeCode
  // symlog's linear-region width, already resolved from the domain. Unread by
  // the other scales, but carried on every row draw so the Canvas2D fallback
  // and the SVG export normalize with the number the shader was handed.
  symlogConstant: number
  // The score xyplot bars grow from.
  origin: number
  // Where a line's and band's color changes, ascending, and
  // the color of each band between two of them.
  cuts: number[]
  // Each band's packed ABGR color, lowest first, one more than `cuts`: the
  // row's own color past the outer cuts, the plot's inner colors between them.
  bandColors: number[]
  // A gradient's table: bars, points and density color through it, matching
  // the LUT texture the GPU samples, and the row's own color goes unused.
  rampLut: Uint8Array | null
  // The score at the gradient's middle stop.
  rampMid: number | undefined
  // With no gradient, a heatmap fades each cell's own color from white at
  // `rampMid` by its score.
  rowFade: boolean
}

// `-1` can't collide with a u32 ABGR value.
const NO_COLOR = -1

// A score's y in its row, clamped to the row unless `unclamped`, which places
// a cut the domain excludes off the row rather than on its edge
function makeScoreToY(
  { rowHeight, domainY, scaleType, symlogConstant }: RowDraw,
  { unclamped = false } = {},
) {
  const normalize = (
    unclamped ? makeUnclampedScoreNormalizer : makeScoreNormalizer
  )(domainY[0], domainY[1], scaleType, symlogConstant)
  return (score: number) => (1 - normalize(score)) * rowHeight
}

// drawXYPlot, drawDensity and drawScatter each pick a feature's fill (ramp,
// per-feature ABGR, flat) inline: one shared chooser would be a per-feature
// call in three hot loops, and scatter's change also flushes its path
// (declined 2026-11-08).
function makeRampFill({
  domainY,
  scaleType,
  symlogConstant,
  rampLut,
  rampMid,
}: RowDraw) {
  return rampLut
    ? makeDensityLutFillFn(
        domainY[0],
        domainY[1],
        scaleType,
        rampLut,
        rampMid,
        symlogConstant,
      )
    : undefined
}

// A cell's faded color by its index: its own band color, else the row's.
function makeRowFade({
  domainY,
  scaleType,
  symlogConstant,
  rampMid,
  rowFade,
  source,
}: RowDraw) {
  return rowFade
    ? rowFadeAt(
        makeRowFadeFn(
          domainY[0],
          domainY[1],
          scaleType,
          rampMid,
          symlogConstant,
        ),
        source,
      )
    : undefined
}

function rowFadeAt(
  fade: (score: number, abgr: number) => number,
  { colorsAbgr, color, featureScores }: SourceRenderData,
) {
  const own = normalizedRgbToABGR(...color)
  return (i: number) => fade(featureScores[i]!, colorsAbgr?.[i] ?? own)
}

export function drawXYPlot(
  row: RowDraw & { rgb: string; minBarHeightPx: number },
) {
  const {
    ctx,
    source,
    block,
    rowHeight,
    rowTop,
    domainY,
    scaleType,
    origin,
    minBarHeightPx,
    rgb,
  } = row
  const scoreToY = makeScoreToY(row)
  const originY = scoreToY(origin) + rowTop
  const positions = source.featurePositions
  const scores = source.featureScores
  const rampFill = makeRampFill(row)
  const colorsAbgr = rampFill ? undefined : source.colorsAbgr
  const setAbgrFillOnChange = makeAbgrFill(ctx)
  let lastFill = ''
  if (!colorsAbgr && !rampFill) {
    ctx.fillStyle = rgb
  }
  const toX = makeBpMapper(block)
  const n = source.numFeatures
  let clipped = false
  for (let i = 0; i < n; i++) {
    if (rampFill) {
      const fill = rampFill(scores[i]!)
      if (fill !== lastFill) {
        ctx.fillStyle = fill
        lastFill = fill
      }
    } else if (colorsAbgr) {
      setAbgrFillOnChange(colorsAbgr[i]!)
    }
    const x1 = toX(positions[i * 2]!)
    const x2 = toX(positions[i * 2 + 1]!)
    const score = scores[i]!
    const scoreY = scoreToY(score) + rowTop
    const w = Math.max(WIGGLE_MIN_PX, Math.abs(x2 - x1) + CANVAS_SEAM_PX)
    // bar grows from the score baseline (originY) up or down to the score, and
    // is floored away from that baseline so a score sitting on it still paints
    // — the twin of the same floor in wiggle.slang, off the same number
    const h = Math.max(minBarHeightPx, Math.abs(originY - scoreY))
    const top = scoreY <= originY ? originY - h : originY
    ctx.fillRect(spanLeft(x1, x2, w), top, w, h)
    clipped ||= clipSide(score, domainY[0], domainY[1], scaleType) !== 0
  }
  if (!clipped) {
    return
  }
  // After every bar, so no neighbour widened to the min-width floor covers a
  // strip; the shader draws each strip right after its own bar, where the
  // next bar can.
  setAbgrFill(ctx, CLIP_STRIP_COLOR)
  for (let i = 0; i < n; i++) {
    const side = clipSide(scores[i]!, domainY[0], domainY[1], scaleType)
    if (side === 0) {
      continue
    }
    const x1 = toX(positions[i * 2]!)
    const x2 = toX(positions[i * 2 + 1]!)
    const w = Math.max(WIGGLE_MIN_PX, Math.abs(x2 - x1) + CANVAS_SEAM_PX)
    ctx.fillRect(
      spanLeft(x1, x2, w),
      clipStripTopPx(side, rowTop, rowHeight),
      w,
      CLIP_STRIP_PX,
    )
  }
}

export function drawDensity(row: RowDraw & { rgb: string }) {
  const { ctx, source, block, rowHeight, dpr, rgb } = row
  const rampFill = makeRampFill(row)
  const rowFade = rampFill ? undefined : makeRowFade(row)
  const colorsAbgr = rampFill ? undefined : source.colorsAbgr
  const setAbgrFillOnChange = makeAbgrFill(ctx)
  let lastFill = ''
  if (!colorsAbgr && !rampFill && !rowFade) {
    ctx.fillStyle = rgb
  }
  const positions = source.featurePositions
  const scores = source.featureScores
  const toX = makeBpMapper(block)
  const n = source.numFeatures
  // Density tiles its rows edge to edge (rowProportion 1), placed as
  // spanMark places a row: rowRect's band, floored below a pixel, on the
  // device grid, since Canvas2D has no samples to blend two rows meeting on a
  // fractional px and would seam them
  const bandRow = source.rowIndex + rowBandOffsetPx(rowHeight, 1) / rowHeight
  const bandTop = snappedRowTopPx(bandRow, rowHeight, 0, dpr)
  const bandHeight =
    snappedRowBottomPx(
      bandRow,
      rowHeight,
      drawnRowHeightPx(rowHeight, 1),
      0,
      dpr,
    ) - bandTop
  for (let i = 0; i < n; i++) {
    if (rampFill) {
      const fill = rampFill(scores[i]!)
      if (fill !== lastFill) {
        ctx.fillStyle = fill
        lastFill = fill
      }
    } else if (rowFade) {
      setAbgrFillOnChange(rowFade(i))
    } else if (colorsAbgr) {
      setAbgrFillOnChange(colorsAbgr[i]!)
    }
    const x1 = toX(positions[i * 2]!)
    const x2 = toX(positions[i * 2 + 1]!)
    const w = Math.max(WIGGLE_MIN_PX, Math.abs(x2 - x1) + CANVAS_SEAM_PX)
    ctx.fillRect(spanLeft(x1, x2, w), bandTop, w, bandHeight)
  }
}

// Each band's screen edges, lowest band first (painted highest first, as the
// positive side always was): band k lies between cut k and
// cut k-1, and the lowest and highest run to the row's ends.
function bandEdges(cutYs: number[]) {
  return Array.from({ length: cutYs.length + 1 }, (_, k) => ({
    top: k < cutYs.length ? cutYs[k]! : Number.NEGATIVE_INFINITY,
    bottom: k > 0 ? cutYs[k - 1]! : Number.POSITIVE_INFINITY,
  }))
}

type LineRowDraw = RowDraw & { lineWidth: number }

function strokeByBands(
  row: LineRowDraw,
  trace: (pen: BandPen, frame: LineFrame) => void,
) {
  const { ctx, cuts, bandColors, lineWidth } = row
  ctx.lineWidth = lineWidth
  const frame = rowLineFrame({
    block: row.block,
    rowTop: row.rowTop,
    rowHeight: row.rowHeight,
    domain: row.domainY,
    scaleType: row.scaleType,
    symlogConstant: row.symlogConstant,
  })
  const cutToY = makeScoreToY(row, { unclamped: true })
  const styles = bandColors.map(abgr => abgrToCssRgba(abgr))
  const passes = styles.every(style => style === styles[0])
    ? [
        {
          top: Number.NEGATIVE_INFINITY,
          bottom: Number.POSITIVE_INFINITY,
          style: styles[0]!,
        },
      ]
    : bandEdges(cuts.map(cut => cutToY(Math.fround(cut)) + row.rowTop))
        .map((edges, k) => ({ ...edges, style: styles[k]! }))
        .reverse()
  for (const { top, bottom, style } of passes) {
    ctx.strokeStyle = style
    const pen = new BandPen(ctx, top, bottom)
    trace(pen, frame)
    pen.end()
  }
}

function sourceSpans(source: SourceRenderData) {
  return interleavedSpans(
    source.featurePositions,
    source.featureScores,
    source.numFeatures,
  )
}

function scaleNameOf(scaleType: ScaleTypeCode): MarkValueScaleType {
  return scaleType === SCALE_TYPE_LOG
    ? 'log'
    : scaleType === SCALE_TYPE_SYMLOG
      ? 'symlog'
      : 'linear'
}

/**
 * A layer under a gradient as the threshold Canvas2D and the SVG export
 * stroke its line and fill its band in: render-core's `rampAsThreshold` over
 * the scores the layer reaches, its band's minimums and the origin a step
 * line drops to included, as `cuts` and each band's ABGR `bandColors`.
 */
export function layerRampBands({
  source,
  domainY,
  scaleType,
  symlogConstant,
  rampLut,
  rampMid,
}: Pick<
  RowDraw,
  'source' | 'domainY' | 'scaleType' | 'symlogConstant' | 'rampMid'
> & { rampLut: Uint8Array }) {
  const { numFeatures, band, gapScore } = source
  let low = Number.POSITIVE_INFINITY
  let high = Number.NEGATIVE_INFINITY
  for (const scores of band
    ? [source.featureScores, band.minScores]
    : [source.featureScores]) {
    for (let i = 0; i < numFeatures; i++) {
      const score = scores[i]!
      if (Number.isFinite(score)) {
        low = Math.min(low, score)
        high = Math.max(high, score)
      }
    }
  }
  if (gapScore !== undefined && Number.isFinite(gapScore)) {
    low = Math.min(low, gapScore)
    high = Math.max(high, gapScore)
  }
  const { cuts, colors } = rampAsThreshold(
    {
      domain: domainY,
      scale: scaleNameOf(scaleType),
      lut: rampLut,
      mid: rampMid,
    },
    low,
    high,
    symlogConstant,
  )
  return { cuts: [...cuts], bandColors: Array.from(colors) }
}

/**
 * A line row under a gradient as the threshold the line painters already
 * stroke (`layerRampBands`). Any other row passes through.
 */
export function rampAsBands<R extends RowDraw>(row: R): R {
  const { rampLut } = row
  return rampLut ? { ...row, ...layerRampBands({ ...row, rampLut }) } : row
}

// A layer's spans are one row and one series, so render-core's step breaks
// exactly where the bins stop abutting, dropping to the layer's gap score.
export function drawLine(row: LineRowDraw) {
  const { source } = row
  if (source.numFeatures > 0) {
    const spans = sourceSpans(source)
    const gapScore = source.gapScore ?? 0
    strokeByBands(row, (pen, frame) => {
      traceStep(pen, spans, frame, undefined, gapScore)
    })
  }
}

// Point-to-point line through each bin's midpoint. A layer carries no `gapBp`,
// so every consecutive pair is joined, a hole included: sporadic non-tiling
// bins in reduced data don't dash the line.
export function drawLineCenter(row: LineRowDraw) {
  const { ctx, source } = row
  if (source.numFeatures > 0) {
    // Round joins/caps match the GPU capsule so sharp bends don't nick.
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    const spans = sourceSpans(source)
    strokeByBands(row, (pen, frame) => {
      traceCenter(pen, spans, frame, undefined)
    })
  }
}

// Keeps a long run inside CappedPath's per-path budget.
const BAND_BINS_PER_POLYGON = 1000

// One polygon per run, broken where the line over it breaks. Each cut's clip
// sits on a device pixel so neighbouring colors meet without a seam.
export function drawMinMaxBand(row: RowDraw & { interpolated: boolean }) {
  const {
    ctx,
    source,
    block,
    rowHeight,
    rowTop,
    dpr,
    cuts,
    bandColors,
    interpolated,
  } = row
  const { band, numFeatures: n } = source
  if (!band || n === 0) {
    return
  }
  const positions = source.featurePositions
  const maxScores = source.featureScores
  const { minScores } = band
  const scoreToY = makeScoreToY(row)
  const toX = makeBpMapper(block)
  const linked = (i: number) =>
    interpolated || positions[i * 2 - 1] === positions[i * 2]

  const polygons: [number, number][] = []
  let start = 0
  for (let i = 1; i <= n; i++) {
    const joins = i < n && linked(i)
    if (!joins || i - start === BAND_BINS_PER_POLYGON) {
      if (!interpolated || i - start > 1) {
        polygons.push([start, i])
      }
      start = joins && interpolated ? i - 1 : i
    }
  }

  const centerX = (i: number) =>
    (toX(positions[i * 2]!) + toX(positions[i * 2 + 1]!)) / 2
  const trace = () => {
    const path = new CappedPath(ctx, 'fill')
    for (const [s, e] of polygons) {
      for (let i = s; i < e; i++) {
        path.add()
      }
      if (interpolated) {
        ctx.moveTo(centerX(s), scoreToY(maxScores[s]!) + rowTop)
        for (let i = s + 1; i < e; i++) {
          ctx.lineTo(centerX(i), scoreToY(maxScores[i]!) + rowTop)
        }
        for (let i = e - 1; i >= s; i--) {
          ctx.lineTo(centerX(i), scoreToY(minScores[i]!) + rowTop)
        }
      } else {
        ctx.moveTo(toX(positions[s * 2]!), scoreToY(maxScores[s]!) + rowTop)
        for (let i = s; i < e; i++) {
          const y = scoreToY(maxScores[i]!) + rowTop
          ctx.lineTo(toX(positions[i * 2]!), y)
          ctx.lineTo(toX(positions[i * 2 + 1]!), y)
        }
        for (let i = e - 1; i >= s; i--) {
          const y = scoreToY(minScores[i]!) + rowTop
          ctx.lineTo(toX(positions[i * 2 + 1]!), y)
          ctx.lineTo(toX(positions[i * 2]!), y)
        }
      }
      ctx.closePath()
    }
    path.flush()
  }

  // Not layerRampBands' scan: that one spans the line's scores, its band and gap
  // score, skipping non-finite ones; this is the band's own extremes.
  let low = Number.POSITIVE_INFINITY
  let high = Number.NEGATIVE_INFINITY
  for (let i = 0; i < n; i++) {
    if (minScores[i]! < low) {
      low = minScores[i]!
    }
    if (maxScores[i]! > high) {
      high = maxScores[i]!
    }
  }
  const lowest = thresholdBandOf(low, cuts)
  const highest = thresholdBandOf(high, cuts)
  const fills = bandColors.map(
    abgr =>
      `rgba(${abgrRed(abgr)},${abgrGreen(abgr)},${abgrBlue(abgr)},${WHISKER_BAND_OPACITY})`,
  )
  const drawn = fills.slice(lowest, highest + 1)
  if (drawn.every(fill => fill === drawn[0])) {
    ctx.fillStyle = drawn[0] ?? fills[0]!
    trace()
  } else {
    const rowBottom = rowTop + rowHeight
    // `wiggleCommon.slang`'s `rowColorYPx`: a cut placed unclamped, so a
    // value the domain excludes keeps its side of every cut rather than
    // taking the row edge's.
    const cutToY = makeScoreToY(row, { unclamped: true })
    const snapped = cuts.map(
      cut => Math.round((cutToY(Math.fround(cut)) + rowTop) * dpr) / dpr,
    )
    for (const [k, { top, bottom }] of [
      ...bandEdges(snapped).entries(),
    ].reverse()) {
      if (k >= lowest && k <= highest) {
        const clipTop = Math.max(top, rowTop - 1)
        const clipBottom = Math.min(bottom, rowBottom + 1)
        withClip(ctx, -1e6, clipTop, 2e6, clipBottom - clipTop, () => {
          ctx.fillStyle = fills[k]!
          trace()
        })
      }
    }
  }
}

export function drawScatter(
  row: RowDraw & { rgb: string; diameterPx: number },
) {
  const { ctx, source, block, rowTop, rgb, diameterPx } = row
  const rampFill = makeRampFill(row)
  const colorsAbgr = rampFill ? undefined : source.colorsAbgr
  if (!colorsAbgr && !rampFill) {
    ctx.fillStyle = rgb
  }
  const scoreToY = makeScoreToY(row)
  const positions = source.featurePositions
  const scores = source.featureScores
  const toX = makeBpMapper(block)
  const n = source.numFeatures
  // Every feature draws as a point marker (square/disc via appendPointMarker)
  // centered on the bp midpoint. Mirrors the GPU wiggleScatter.slang.
  const path = new CappedPath(ctx, 'fill')
  let lastAbgr = NO_COLOR
  let lastFill = ''
  for (let i = 0; i < n; i++) {
    if (rampFill) {
      const fill = rampFill(scores[i]!)
      if (fill !== lastFill) {
        path.flush()
        ctx.fillStyle = fill
        lastFill = fill
      }
    } else if (colorsAbgr) {
      const c = colorsAbgr[i]!
      if (c !== lastAbgr) {
        path.flush()
        setAbgrFill(ctx, c)
        lastAbgr = c
      }
    }
    path.add()
    const cx = (toX(positions[i * 2]!) + toX(positions[i * 2 + 1]!)) / 2
    const scoreY = scoreToY(scores[i]!) + rowTop
    appendPointMarker(ctx, cx, scoreY, diameterPx)
  }
  path.flush()
}
