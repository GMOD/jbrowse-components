import { rowSpanIndex } from '@jbrowse/render-core/marks'
import { quartileGap } from '@jbrowse/render-core/marks/sparseSpans'

import { rowSpanIndexOf } from './rowSpanIndexes.ts'

import type { MarkRegionData, StoredLayer } from './markList.ts'

export type RowGaps = ReadonlyMap<number, readonly number[]>

function pooledSpans(layers: readonly StoredLayer[]) {
  const count = layers.reduce((n, l) => n + l.count, 0)
  const x = new Uint32Array(count)
  const x2 = new Uint32Array(count)
  const row = new Uint32Array(count)
  let at = 0
  for (const layer of layers) {
    x.set(layer.x, at)
    x2.set(layer.x2, at)
    if (layer.row) {
      row.set(layer.row, at)
    }
    at += layer.count
  }
  return { x, index: rowSpanIndex(x, x2, row) }
}

/**
 * Each row key's gaps between the instances of the marks `isRect` names, on
 * the region's own sequence, the overlapping and abutting ones merged. Where
 * nothing splits the features a key is the row, 0 with no `row` lane.
 */
export function rowGapsOf(
  region: MarkRegionData,
  isRect: readonly boolean[],
): RowGaps {
  const layers = region.layers.filter((_, i) => isRect[i])
  const gapsOf = new Map<number, number[]>()
  if (layers.length > 0) {
    const { x, index } =
      layers.length === 1
        ? { x: layers[0]!.x, index: rowSpanIndexOf(layers[0]!) }
        : pooledSpans(layers)
    const { rowStart, order, reach } = index
    for (let key = 0; key + 1 < rowStart.length; key++) {
      const gaps: number[] = []
      for (let p = rowStart[key]! + 1; p < rowStart[key + 1]!; p++) {
        const gap = x[order[p]!]! - reach[p - 1]!
        if (gap > 0) {
          gaps.push(gap)
        }
      }
      if (gaps.length > 0) {
        gapsOf.set(key, gaps)
      }
    }
  }
  return gapsOf
}

/**
 * Each row key's lower-quartile gap in bp, its gaps pooled over the loaded
 * regions, so a row's rects leave room or not whatever zoom reads it
 * (`leavesRoom`). A key whose rects leave no gap is absent.
 */
export function rowQuartileGaps(regions: Iterable<RowGaps>) {
  const pooled = new Map<number, (readonly number[])[]>()
  for (const gapsOf of regions) {
    for (const [key, gaps] of gapsOf) {
      const held = pooled.get(key)
      if (held) {
        held.push(gaps)
      } else {
        pooled.set(key, [gaps])
      }
    }
  }
  return new Map(
    [...pooled].map(([key, lists]) => [
      key,
      quartileGap(Uint32Array.from(lists.flat()).sort())!,
    ]),
  )
}
