import { pointInsetPx } from '@jbrowse/render-core/marks'
import {
  autoscaleDomainFromSpans,
  computeSpanStats,
  widenRangeToRules,
} from '@jbrowse/wiggle-core'

import type { MarkType } from './configSchema.ts'
import type { StoredLayer } from './markList.ts'
import type { ScaleType, ScoreSpan, VisibleEntry } from '@jbrowse/wiggle-core'

/** A layer as the autoscale folds it: the region it was fetched into, and its lanes. */
export interface RegionLayer {
  index: number
  layer: StoredLayer
}

// A link's extent on the region that drew it: both feet where the far one
// lies on this region too, the near foot alone where it lies elsewhere, so a
// curve rising to a mate left of the view or on another sequence still folds
// into the axis while its near foot is in view.
function linkFeet(
  layer: StoredLayer,
  index: number,
): [Uint32Array, Uint32Array] | undefined {
  const { x2Region, count } = layer
  if (!x2Region) {
    return undefined
  }
  const starts = new Uint32Array(count)
  const ends = new Uint32Array(count)
  for (let i = 0; i < count; i++) {
    const near = layer.x[i]!
    const far = x2Region[i] === index ? layer.x2[i]! : near
    starts[i] = Math.min(near, far)
    ends[i] = near === far ? near + 1 : Math.max(near, far)
  }
  return [starts, ends]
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
  return entries.flatMap(({ data: { index, layer }, visStart, visEnd }) => {
    const { y } = layer
    if (!y) {
      return []
    }
    const [starts, ends] = linkFeet(layer, index) ?? [layer.x, layer.x2]
    return [
      {
        count: layer.count,
        starts,
        ends,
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
  }: {
    quantile: number
    zero: boolean
    reached: readonly number[]
    scaleType: ScaleType
  },
) {
  const spans = layerSpans(entries, undefined)
  const stats = computeSpanStats(spans)
  return stats
    ? widenRangeToRules(
        autoscaleDomainFromSpans({ stats, quantile, zero, spans, scaleType }),
        reached,
      )
    : undefined
}
