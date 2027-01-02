import { linksReachingX, pointInsetPx } from '@jbrowse/render-core/marks'
import {
  autoscaleDomainFromSpans,
  computeSpanStats,
  widenRangeToRules,
} from '@jbrowse/wiggle-core'

import type { MarkType } from './configSchema.ts'
import type { StoredLayer } from './markList.ts'
import type { LinkReachParams } from '@jbrowse/render-core/marks'
import type { ScaleType, ScoreSpan, VisibleEntry } from '@jbrowse/wiggle-core'

/** A layer as the autoscale folds it: the region it was fetched into, and its lanes. */
export interface RegionLayer {
  index: number
  layer: StoredLayer
}

/**
 * A link layer as one `ScoreSpan` in canvas px, where `params` place its feet:
 * a link counts while the painter would reach for it (`linksReachingX`), so
 * one crossing the view from a sequence on either side holds the axis it is
 * drawn against, and so does one whose stroke or breakend foot alone reaches
 * an edge. The painter's whole answer places every instance, and a placement
 * reads the very domain this axis resolves, so the axis reads the gate.
 *
 * A foot on no displayed region leaves the near one counting, which is how the
 * axis holds still while a mate pans off the screen; only a curve another
 * payload draws is left out.
 */
export function linkSpans(
  { index, layer }: RegionLayer,
  params: LinkReachParams,
  canvasWidth: number,
  drawnKeys: Uint8Array | undefined,
): ScoreSpan[] {
  const { count, x2Region, y } = layer
  // A region the view stopped showing keeps its payload a while, and its
  // instances stand nowhere: no lane to walk and nothing to allocate for.
  if (!y || !x2Region || !params.regions[index]) {
    return []
  }
  const channels = { ...layer, x2Region }
  const reaches = linksReachingX(channels, index, params)
  const visEnd = Math.ceil(canvasWidth)
  // An instance off the canvas keeps the empty [0, 0), which overlaps nothing.
  const starts = new Uint32Array(count)
  const ends = new Uint32Array(count)
  for (let i = 0; i < count; i++) {
    if (reaches(i, 0, canvasWidth)) {
      ends[i] = visEnd
    }
  }
  return [
    {
      count,
      starts,
      ends,
      stride: 1,
      endOffset: 0,
      low: y,
      high: y,
      visStart: 0,
      visEnd,
      sortedBins: false,
      row: layer.row,
      drawnKeys,
    },
  ]
}

/** A layer and the bp of its region in view. */
export type VisibleLayer = VisibleEntry<RegionLayer>

/**
 * Each folded layer as a `ScoreSpan`, so the shared autoscale walks the `y`
 * lane the same way it walks a wiggle source's scores: one value per instance,
 * clipped to the block the entry carries, a row the table hides left out.
 */
export function layerSpans(
  entries: VisibleEntry<RegionLayer>[],
  drawnKeys: Uint8Array | undefined,
): ScoreSpan[] {
  return entries.flatMap(({ data: { layer }, visStart, visEnd }) => {
    const { y } = layer
    if (!y) {
      return []
    }
    return [
      {
        count: layer.count,
        starts: layer.x,
        ends: layer.x2,
        stride: 1,
        endOffset: 0,
        low: y,
        high: y,
        visStart,
        visEnd,
        sortedBins: false,
        row: layer.row,
        drawnKeys,
      },
    ]
  })
}

/**
 * Whether a bar's baseline trains the axis, as ggplot2's does: only where the
 * scale can reach it, and a log axis has no 0.
 */
export function baselineReached(origin: number, scaleType: ScaleType) {
  return scaleType !== 'log' || origin > 0
}

/**
 * The px the y scale stands in from both ends of its band, one number for the
 * axis and every drawing mark: room for the largest glyph or half the
 * thickest rule or line, and none beside a bar, whose top edge is its datum
 * and wants the plot box itself, or a link, whose feet stand on the box's
 * bottom. A rect reads no axis and a text mark labels what is drawn, so
 * neither moves anything.
 */
export function valueInsetPxOf(
  drawing: readonly { type: MarkType; size: number }[],
) {
  let inset = 0
  for (const { type, size } of drawing) {
    if (type === 'point') {
      inset = Math.max(inset, pointInsetPx(size))
    } else if (type === 'rule' || type === 'line') {
      inset = Math.max(inset, size / 2)
    } else if (type !== 'text' && type !== 'rect') {
      return 0
    }
  }
  return inset
}

/**
 * The y domain over the visible part of `entries`, through the `quantile`
 * fence, from zero where `zero` asks, widened to each value in `reached`;
 * undefined where nothing visible holds a value.
 */
export function visibleLayersDomain(
  entries: VisibleLayer[],
  {
    quantile,
    zero,
    reached,
    scaleType,
    symlogConstant,
  }: {
    quantile: number
    zero: boolean
    reached: readonly number[]
    scaleType: ScaleType
    symlogConstant: number
  },
) {
  const spans = layerSpans(entries, undefined)
  const stats = computeSpanStats(spans)
  return stats
    ? widenRangeToRules(
        autoscaleDomainFromSpans({
          stats,
          quantile,
          zero,
          spans,
          scaleType,
          symlogConstant,
        }),
        reached,
      )
    : undefined
}
