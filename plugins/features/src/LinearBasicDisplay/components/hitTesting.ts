import Flatbush from '@jbrowse/core/util/flatbush'
import {
  bpAtPx,
  bpAtPxExact,
  regionAtPixel,
} from '@jbrowse/render-core/canvas2dUtils'

import { strandArrowReachPx } from '../marks/strandArrow.ts'
import { featureLabelAt } from './labelPositioning.ts'
import { MIN_RECT_WIDTH_PX } from './sharedRendererConstants.ts'

import type {
  AminoAcidOverlayItem,
  FeatureDataResult,
  FlatbushItem,
  SubfeatureInfo,
} from '../../RenderFeatureDataRPC/rpcTypes.ts'
import type { PlacedFeatureLabels } from './labelPositioning.ts'

// Every hit box grows by this on each side so a zoomed-out feature a pixel wide
// stays hoverable.
export const HIT_PAD_PX = 4

export interface VisibleBlock {
  refName: string
  displayedRegionIndex: number
  start: number
  end: number
  reversed?: boolean
  assemblyName: string
  screenStartPx: number
  screenEndPx: number
}

// Always positive: LGV emits start < end and carries the flip in `reversed`, so
// no signed span reaches here to read as "zoomed all the way in".
export function regionBpPerPx(vr: VisibleBlock) {
  return (vr.end - vr.start) / (vr.screenEndPx - vr.screenStartPx)
}

export interface FlatbushRegionIndexes {
  feature: Flatbush | null
  subfeature: Flatbush | null
}

export interface HitFeatureResult {
  feature: FlatbushItem
  subfeature: SubfeatureInfo | undefined
  peptide: AminoAcidOverlayItem | undefined
  bpPos: number
  bpPerPx: number
  displayedRegionIndex: number
}

// A floating label names its feature and nothing finer, so the hit it stands for
// carries no subfeature.
export function labelHit(
  feature: FlatbushItem,
  vr: VisibleBlock,
  mouseXPx: number,
): HitFeatureResult {
  return {
    feature,
    subfeature: undefined,
    peptide: undefined,
    bpPos: bpAtPx(mouseXPx, vr),
    bpPerPx: regionBpPerPx(vr),
    displayedRegionIndex: vr.displayedRegionIndex,
  }
}

// The bp a body and its strand arrow paint over, reaching at least `padPx` past
// each end. A body under MIN_RECT_WIDTH_PX widens off its start, and a point
// about it, as rect.slang paints them.
function bodyExtent(item: FlatbushItem, bpPerPx: number, padPx: number) {
  const arrow = strandArrowReachPx(
    item.hideArrow ? 0 : item.strand,
    (item.endBp - item.startBp) / bpPerPx,
    !!item.gene,
  )
  const isPoint = item.startBp === item.endBp
  const pointPx = isPoint ? MIN_RECT_WIDTH_PX / 2 : 0
  return {
    left: item.startBp - Math.max(padPx, arrow.left, pointPx) * bpPerPx,
    right: Math.max(
      item.endBp + Math.max(padPx, arrow.right, pointPx) * bpPerPx,
      isPoint ? 0 : item.startBp + MIN_RECT_WIDTH_PX * bpPerPx,
    ),
  }
}

// A body and its strand arrow, padded: a label is hit where it is placed,
// through `performMultiRegionHitDetection`'s placement, never here.
export function buildFeatureFlatbushIndex(
  items: FlatbushItem[],
  bpPerPx: number,
): Flatbush | null {
  if (items.length === 0) {
    return null
  }
  const index = new Flatbush(items.length)
  for (const item of items) {
    const { left, right } = bodyExtent(item, bpPerPx, HIT_PAD_PX)
    index.add(left, item.topPx, right, item.bottomPx)
  }
  index.finish()
  return index
}

export function buildSubfeatureFlatbushIndex(
  infos: SubfeatureInfo[],
): Flatbush | null {
  if (infos.length === 0) {
    return null
  }
  const index = new Flatbush(infos.length)
  for (const item of infos) {
    index.add(item.startBp, item.topPx, item.endBp, item.bottomPx)
  }
  index.finish()
  return index
}

// Flatbush returns matches in tree order, but the indexed arrays are populated
// in paint order, so the largest matching index is the one on top. `eligible`
// narrows the candidates before the topmost is chosen: filtering afterwards
// would discard an eligible match sitting under a neighbour's.
function topmostMatch(indices: number[], eligible: (index: number) => boolean) {
  let top: number | undefined
  for (const i of indices) {
    if ((top === undefined || i > top) && eligible(i)) {
      top = i
    }
  }
  return top
}

// The match whose body is nearest the cursor, the topmost of those holding it.
function nearestMatch(
  indices: number[],
  items: FlatbushItem[],
  x: number,
  bpPerPx: number,
) {
  let nearest: number | undefined
  let nearestBp = Infinity
  for (const i of indices) {
    const { left, right } = bodyExtent(items[i]!, bpPerPx, 0)
    const distBp = Math.max(left - x, x - right, 0)
    if (
      nearest === undefined ||
      distBp < nearestBp ||
      (distBp === nearestBp && i > nearest)
    ) {
      nearest = i
      nearestBp = distBp
    }
  }
  return nearest
}

// The nearest body, so a neighbour's padding never beats the feature under the
// cursor, except that a feature painted over it and within its span keeps the
// padding: a small one on a long one would otherwise be 2px to aim at.
function featureAt(
  indices: number[],
  items: FlatbushItem[],
  x: number,
  bpPerPx: number,
) {
  const nearest = nearestMatch(indices, items, x, bpPerPx)
  if (nearest === undefined) {
    return undefined
  }
  const { startBp, endBp } = items[nearest]!
  const over = indices.filter(
    i =>
      i > nearest && items[i]!.startBp >= startBp && items[i]!.endBp <= endBp,
  )
  return nearestMatch(over, items, x, bpPerPx) ?? nearest
}

// Gated to codons the hit feature owns: pad and label overhang widen a feature's
// box, so a cursor inside one feature's padding can sit over a neighbour's
// codons.
function findPeptideAt(
  data: FeatureDataResult,
  bpPos: number,
  yPos: number,
  flatbushIdx: number,
) {
  const overlay = data.aminoAcidOverlay
  if (overlay) {
    for (const item of overlay) {
      if (
        item.flatbushIdx === flatbushIdx &&
        bpPos >= item.startBp &&
        bpPos < item.endBp &&
        yPos >= item.topPx &&
        yPos < item.topPx + item.heightPx
      ) {
        return item
      }
    }
  }
  return undefined
}

// The parentFeatureId gate rides in as topmostMatch's eligibility test, so it
// rejects an overlapping neighbour's subfeature among every candidate rather
// than only the one that happened to be on top.
function resolveSubfeature(
  data: FeatureDataResult,
  indexes: FlatbushRegionIndexes,
  bpPos: number,
  yPos: number,
  feature: FlatbushItem,
) {
  if (!indexes.subfeature) {
    return undefined
  }
  const idx = topmostMatch(
    indexes.subfeature.search(bpPos, yPos, bpPos, yPos),
    i => data.subfeatureInfos[i]!.parentFeatureId === feature.featureId,
  )
  return idx === undefined ? undefined : data.subfeatureInfos[idx]!
}

function bodyHit(
  laidOutDataMap: ReadonlyMap<number, FeatureDataResult>,
  flatbushIndexes: ReadonlyMap<number, FlatbushRegionIndexes>,
  visibleBlocks: VisibleBlock[],
  mouseXPx: number,
  yPos: number,
): HitFeatureResult | undefined {
  const vr = regionAtPixel(visibleBlocks, mouseXPx)
  if (vr) {
    const data = laidOutDataMap.get(vr.displayedRegionIndex)
    const indexes = flatbushIndexes.get(vr.displayedRegionIndex)
    if (data && indexes?.feature) {
      const x = bpAtPxExact(mouseXPx, vr)
      const bpPerPx = regionBpPerPx(vr)
      const idx = featureAt(
        indexes.feature.search(x, yPos, x, yPos),
        data.flatbushItems,
        x,
        bpPerPx,
      )
      if (idx !== undefined) {
        const feature = data.flatbushItems[idx]!
        return {
          feature,
          subfeature: resolveSubfeature(data, indexes, x, yPos, feature),
          peptide: findPeptideAt(data, x, yPos, idx),
          bpPos: bpAtPx(mouseXPx, vr),
          bpPerPx,
          displayedRegionIndex: vr.displayedRegionIndex,
        }
      }
    }
  }
  return undefined
}

// `dataMap` is the one the placement was made from, so the feature a label
// names is read where its label was placed.
export interface PlacedLabelsHitInput {
  placement: readonly PlacedFeatureLabels[]
  dataMap: ReadonlyMap<number, FeatureDataResult>
  fontSize: number
}

function placedLabelHit(
  visibleBlocks: VisibleBlock[],
  { placement, dataMap, fontSize }: PlacedLabelsHitInput,
  mouseXPx: number,
  yPos: number,
) {
  const placed = featureLabelAt(placement, mouseXPx, yPos, fontSize)
  const vr =
    placed &&
    visibleBlocks.find(
      b => b.displayedRegionIndex === placed.displayedRegionIndex,
    )
  const feature =
    placed &&
    dataMap
      .get(placed.displayedRegionIndex)
      ?.flatbushItems.find(item => item.featureId === placed.featureId)
  return feature && vr ? labelHit(feature, vr, mouseXPx) : undefined
}

// A body is tested first, so a cursor on a feature still resolves its
// subfeature; then the labels as the screen placed them, so a label the right
// edge moved off its feature still names it.
export function performMultiRegionHitDetection(
  laidOutDataMap: ReadonlyMap<number, FeatureDataResult>,
  flatbushIndexes: ReadonlyMap<number, FlatbushRegionIndexes>,
  visibleBlocks: VisibleBlock[],
  mouseXPx: number,
  yPos: number,
  labels?: PlacedLabelsHitInput,
) {
  return (
    bodyHit(laidOutDataMap, flatbushIndexes, visibleBlocks, mouseXPx, yPos) ??
    (labels ? placedLabelHit(visibleBlocks, labels, mouseXPx, yPos) : undefined)
  )
}
