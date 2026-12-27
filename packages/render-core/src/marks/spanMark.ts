import { bpRangeXTuple } from '../blockClipUtils.ts'
import {
  backingScale,
  bpProjection,
  projectBp,
  spanLeft,
} from '../canvas2dUtils.ts'
import { snappedRowBottomPx, snappedRowTopPx } from '../rowSnap.ts'
import { SPARSE_RECT_MIN_WIDTH_PX } from '../shaders/rowRect.generated.ts'
import {
  drawnRowHeightPx,
  rowBandOffsetPx,
  rowRectSpan,
} from '../shaders/rowRect.js.generated.ts'
import * as shader from '../shaders/spanMark.generated.ts'
import { slangPass } from '../slangPass.ts'
import { makeAbgrFill } from './colorFill.ts'
import { colorBits, paintColors, rampUniforms } from './markRamp.ts'
import {
  rowColor,
  rowSlot,
  rowSparse,
  rowTableKeys,
  rowTableTextures,
  seamedInstances,
} from './rowLane.ts'

import type { BpProjection } from '../canvas2dUtils.ts'
import type { RenderBlock } from '../renderBlock.ts'
import type { ColorChannel } from './markRamp.ts'
import type { RowTable } from './rowTable.ts'
import type { MarkColorScale, MarkFrame, MarkShape } from './types.ts'

/**
 * The `span` shape's channels: a colored rectangle from `x` to `x2` on the
 * band belonging to `row`, its color packed or, under a color scale, the
 * value it resolves from.
 */
export interface SpanChannels extends ColorChannel {
  x: Uint32Array
  x2: Uint32Array
  /** The band's slot, or its key where the params bind a `rowTable`. */
  row: Uint32Array
  count: number
}

export interface SpanParams {
  /** The quantitative color scale, for a span whose color is a ramp or a threshold. */
  colorScale?: MarkColorScale
  /** CSS px per row. */
  rowHeight: number
  /** Fraction of the row the rect fills, leaving inter-row gaps. */
  rowProportion: number
  /**
   * Narrowest a span is painted, in CSS px. A caller whose marks tile writes
   * zero; one whose marks are sparse intervals floors them, and a key whose
   * row the table marks sparse floors at least SPARSE_RECT_MIN_WIDTH_PX.
   */
  minWidthPx: number
  /**
   * CSS px the **painter alone** adds to a span's edge facing the next span
   * painted — the left edge on a reversed block — closing the hairline two
   * antialiased `fillRect`s leave where tiling runs meet on a fractional pixel.
   * Only a span the next one covers takes it (`seamedInstances`), the GPU pass
   * needs none, and the ink excludes it.
   */
  seamPx: number
  /** Rows-area scroll offset in CSS px; 0 for a canvas sized to its content. */
  scrollTop: number
  /**
   * The table `row` is read through as a key: its drawn slot, hidden, or a
   * color override. Absent, `row` is the slot.
   */
  rowTable?: RowTable
}

interface SpanFrame extends BpProjection {
  rowHeight: number
  scrollTop: number
  bandOffsetPx: number
  bandHeightPx: number
  minWidthPx: number
  table: RowTable | undefined
  dpr: number
  left: number
  top: number
  width: number
  height: number
}

function spanFrame(
  block: RenderBlock,
  { canvasHeight, pixelRatio }: MarkFrame,
  params: SpanParams,
): SpanFrame {
  const { rowHeight, rowProportion } = params
  const { originPx, startBp, spanBp, signedSpanPx } = bpProjection(block)
  return {
    originPx,
    startBp,
    spanBp,
    signedSpanPx,
    rowHeight,
    scrollTop: params.scrollTop,
    bandOffsetPx: rowBandOffsetPx(rowHeight, rowProportion),
    bandHeightPx: drawnRowHeightPx(rowHeight, rowProportion),
    minWidthPx: params.minWidthPx,
    table: params.rowTable,
    dpr: pixelRatio ?? backingScale(canvasHeight),
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  }
}

function placeSpan(c: SpanChannels, g: SpanFrame, i: number, seamPx = 0) {
  const slot = rowSlot(c.row, i, g.table)
  if (slot === undefined) {
    return false
  }
  const floor = rowSparse(c.row, i, g.table)
    ? Math.max(g.minWidthPx, SPARSE_RECT_MIN_WIDTH_PX)
    : g.minWidthPx
  const x1 = projectBp(g, c.x[i]!)
  const x2 = projectBp(g, c.x2[i]!)
  const [xa, xb] = rowRectSpan(x1, x2, c.x[i] === c.x2[i], floor)
  const width = Math.max(floor, Math.abs(x2 - x1))
  // rows on the device grid: Canvas2D has no samples to blend two rows meeting
  // on a fractional px, and would seam them
  const row = slot + g.bandOffsetPx / g.rowHeight
  g.left = spanLeft(xa, xb, width + seamPx)
  g.top = snappedRowTopPx(row, g.rowHeight, g.scrollTop, g.dpr)
  g.height =
    snappedRowBottomPx(row, g.rowHeight, g.bandHeightPx, g.scrollTop, g.dpr) -
    g.top
  g.width = width
  return true
}

export const spanMark: MarkShape<SpanChannels, SpanParams> = {
  id: 'span',
  pass: {
    ...slangPass({ id: 'span', mod: shader }),
    pack: c =>
      shader.packInstances({ ...c, color: colorBits(c, c.count) }, c.count),
  },

  writeUniforms(scratch, clip, block, frame, params) {
    shader.writeUniforms(scratch, {
      bpRangeX: bpRangeXTuple(clip, block.reversed),
      canvasHeight: frame.canvasHeight,
      minCellDenomPx: clip.scissorW,
      minCellPx: params.minWidthPx,
      zero: 0,
      rowHeight: params.rowHeight,
      rowProportion: params.rowProportion,
      scrollTop: params.scrollTop,
      rowTableKeys: rowTableKeys(params),
      ...rampUniforms(params.colorScale),
    })
  },

  textures: rowTableTextures,

  paintBlock(ctx, channels, block, frame, params) {
    const { count, row } = channels
    const color = paintColors(channels, count, params.colorScale)
    const g = spanFrame(block, frame, params)
    const seamed = seamedInstances(channels, color, g.table, params.seamPx)
    const setFill = makeAbgrFill(ctx)
    for (let i = 0; i < count; i++) {
      const seamPx = seamed?.[i] ? params.seamPx : 0
      if (placeSpan(channels, g, i, seamPx)) {
        setFill(rowColor(color[i]!, row, i, g.table))
        ctx.fillRect(g.left, g.top, g.width + seamPx, g.height)
      }
    }
  },

  ink(channels, block, frame, params, i) {
    const g = spanFrame(block, frame, params)
    return placeSpan(channels, g, i)
      ? { left: g.left, top: g.top, width: g.width, height: g.height }
      : undefined
  },
}
