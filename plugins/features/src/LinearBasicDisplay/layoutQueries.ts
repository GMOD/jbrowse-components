import {
  INSET_HEIGHT_FRACTION,
  RECT_FLAG_INSET,
} from './components/sharedRendererConstants.ts'
import { layoutRegionKey } from './layoutInputs.ts'
import { isPlacedRow } from './rowPlacement.ts'

import type {
  FeatureDataResult,
  FlatbushItem,
} from '../RenderFeatureDataRPC/rpcTypes.ts'

// Unplaced features contribute no height, so a layout that hit the row limit
// reports a short height while holding fewer features;
// `countTruncatedFeatures` is how a caller finds out.
export function maxBottom(
  map: ReadonlyMap<number, FeatureDataResult>,
  measureIds?: ReadonlySet<string>,
) {
  let max = 0
  for (const data of map.values()) {
    for (const item of data.flatbushItems) {
      if (
        isPlacedRow(item.topPx) &&
        item.bottomPx > max &&
        (!measureIds || measureIds.has(item.featureId))
      ) {
        max = item.bottomPx
      }
    }
  }
  return max
}

// Over `rectHeights`, the drawn primitives, not
// `flatbushItems[].featureHeightPx`, which is a gene's whole extent and
// nothing anyone draws; built on that, a 2px floor delivered a third of a
// pixel. Non-positive heights are skipped, or a degenerate `featureHeight: 0`
// config would disable the squeeze for the whole track.
function drawnBoxHeightRange(
  map: ReadonlyMap<number, FeatureDataResult>,
  measureIds?: ReadonlySet<string>,
) {
  let min = Number.POSITIVE_INFINITY
  let max = 0
  for (const data of map.values()) {
    const { rectHeights, rectDensityFade, rectFeatureIndices, flatbushItems } =
      data
    for (let i = 0; i < rectHeights.length; i++) {
      const height =
        rectDensityFade[i]! & RECT_FLAG_INSET
          ? rectHeights[i]! * INSET_HEIGHT_FRACTION
          : rectHeights[i]!
      if (height <= 0 || (height >= min && height <= max)) {
        continue
      }
      const owner = flatbushItems[rectFeatureIndices[i]!]
      if (
        owner &&
        isPlacedRow(owner.topPx) &&
        (!measureIds || measureIds.has(owner.featureId))
      ) {
        min = Math.min(min, height)
        max = Math.max(max, height)
      }
    }
  }
  return { min: min === Number.POSITIVE_INFINITY ? 0 : min, max }
}

export function minDrawnBoxHeight(
  map: ReadonlyMap<number, FeatureDataResult>,
  measureIds?: ReadonlySet<string>,
) {
  return drawnBoxHeightRange(map, measureIds).min
}

export function maxDrawnBoxHeight(
  map: ReadonlyMap<number, FeatureDataResult>,
  measureIds?: ReadonlySet<string>,
) {
  return drawnBoxHeightRange(map, measureIds).max
}

function holdsLabel(
  map: ReadonlyMap<number, FeatureDataResult>,
  kind: 'nameLabel' | 'descriptionLabel',
  measureIds?: ReadonlySet<string>,
) {
  for (const data of map.values()) {
    for (const label of data.floatingLabelsData.values()) {
      if (
        label[kind] &&
        (!measureIds ||
          measureIds.has(label.parentFeatureId ?? label.featureId))
      ) {
        return true
      }
    }
  }
  return false
}

export function keepsAnyName(
  map: ReadonlyMap<number, FeatureDataResult>,
  measureIds?: ReadonlySet<string>,
) {
  return holdsLabel(map, 'nameLabel', measureIds)
}

export function holdsDescription(
  map: ReadonlyMap<number, FeatureDataResult>,
  measureIds?: ReadonlySet<string>,
) {
  return holdsLabel(map, 'descriptionLabel', measureIds)
}

function holdsItem(
  map: ReadonlyMap<number, FeatureDataResult>,
  test: (item: FlatbushItem) => boolean,
  measureIds?: ReadonlySet<string>,
) {
  for (const data of map.values()) {
    if (
      data.flatbushItems.some(
        item => test(item) && (!measureIds || measureIds.has(item.featureId)),
      )
    ) {
      return true
    }
  }
  return false
}

// The worker counts a row exactly where a `below` subfeature label draws.
export function holdsBelowLabelRow(
  map: ReadonlyMap<number, FeatureDataResult>,
  measureIds?: ReadonlySet<string>,
) {
  return holdsItem(map, item => !!item.labelRows, measureIds)
}

export function foldsNames(
  map: ReadonlyMap<number, FeatureDataResult>,
  measureIds?: ReadonlySet<string>,
) {
  return holdsItem(map, item => !!item.foldedName, measureIds)
}

// Counted over `measureIds` like `maxBottom`, so the "N not shown" sentence
// never counts features a pan would reveal, and never the features of a
// section the user hid, which sit unplaced by their own choice. Each feature
// once: one spanning two displayed regions has an item in each.
export function countTruncatedFeatures(
  map: ReadonlyMap<number, FeatureDataResult>,
  measureIds?: ReadonlySet<string>,
  excludeIds?: ReadonlySet<string>,
) {
  const truncated = new Set<string>()
  for (const data of map.values()) {
    for (const item of data.flatbushItems) {
      if (
        !isPlacedRow(item.topPx) &&
        (!measureIds || measureIds.has(item.featureId)) &&
        !excludeIds?.has(item.featureId)
      ) {
        truncated.add(item.featureId)
      }
    }
  }
  return truncated.size
}

// Strictly before, so a feature that merely abuts a block edge does not count
// as on screen.
function spansOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
) {
  return aStart < bEnd && aEnd > bStart
}

interface BlockMeasurableRegion {
  regionKey: string
  flatbushItems: readonly {
    featureId: string
    startBp: number
    endBp: number
  }[]
}

// Narrows the measurement only; the pack still places every buffered feature,
// so panning inside the buffer does not reshuffle rows. Regions match blocks
// by `regionKey`, since a region can be covered by several blocks and a block
// names its ref rather than the index.
export function featureIdsTouchingBlocks(
  regions: Iterable<BlockMeasurableRegion>,
  blocks: readonly {
    assemblyName: string
    refName: string
    start: number
    end: number
  }[],
  skip?: ReadonlySet<string>,
): ReadonlySet<string> {
  const rangesByKey = new Map<string, [number, number][]>()
  for (const block of blocks) {
    const key = layoutRegionKey(block)
    let ranges = rangesByKey.get(key)
    if (!ranges) {
      ranges = []
      rangesByKey.set(key, ranges)
    }
    ranges.push([block.start, block.end])
  }
  const ids = new Set<string>()
  for (const data of regions) {
    const ranges = rangesByKey.get(data.regionKey)
    if (!ranges) {
      continue
    }
    for (const item of data.flatbushItems) {
      if (
        !skip?.has(item.featureId) &&
        ranges.some(([start, end]) =>
          spansOverlap(item.startBp, item.endBp, start, end),
        )
      ) {
        ids.add(item.featureId)
      }
    }
  }
  return ids
}

// Hands back the set it last returned while the members match, so a settle
// that moved no feature on or off screen invalidates nothing measured over it.
export function createMembershipMemo() {
  let last: ReadonlySet<string> | undefined
  return (next: ReadonlySet<string>) => {
    const prev = last
    if (prev?.size === next.size && [...next].every(id => prev.has(id))) {
      return prev
    }
    last = next
    return next
  }
}

// Same `isPlacedRow` test as `maxBottom`.
export function packedRowsHeight(
  layoutMap: Map<string, number>,
  layoutHeights: Map<string, number>,
) {
  let max = 0
  for (const [id, top] of layoutMap) {
    const bottom = top + layoutHeights.get(id)!
    if (isPlacedRow(top) && bottom > max) {
      max = bottom
    }
  }
  return max
}
