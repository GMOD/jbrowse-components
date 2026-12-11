import Flatbush from '@jbrowse/core/util/flatbush'
import {
  bpAtPx,
  bpAtPxExact,
  regionAtPixel,
} from '@jbrowse/render-core/canvas2dUtils'

import { strandArrowReachPx } from '../marks/strandArrow.ts'
import { computeLabelExtraWidth, featureLabelAt } from './labelPositioning.ts'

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

export interface LabelVisibility {
  showLabels: boolean
  showDescriptions: boolean
  fontSize: number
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

export function buildFeatureFlatbushIndex(
  items: FlatbushItem[],
  floatingLabelsData: FeatureDataResult['floatingLabelsData'],
  bpPerPx: number,
  reversed: boolean,
  labels: LabelVisibility,
): Flatbush | null {
  if (items.length === 0) {
    return null
  }
  const index = new Flatbush(items.length)
  for (const item of items) {
    const featureWidthPx = (item.endBp - item.startBp) / bpPerPx
    const arrow = strandArrowReachPx(
      item.hideArrow ? 0 : item.strand,
      featureWidthPx,
      !!item.gene,
    )
    let hitStartBp = item.startBp - Math.max(HIT_PAD_PX, arrow.left) * bpPerPx
    let hitEndBp = item.endBp + Math.max(HIT_PAD_PX, arrow.right) * bpPerPx
    const labelData = floatingLabelsData.get(item.featureId)
    if (labelData) {
      const extraBp =
        computeLabelExtraWidth(
          labelData,
          featureWidthPx,
          labels.showLabels,
          labels.showDescriptions,
          labels.fontSize,
        ) * bpPerPx
      if (extraBp > 0) {
        if (reversed) {
          hitStartBp -= extraBp
        } else {
          hitEndBp += extraBp
        }
      }
    }
    index.add(hitStartBp, item.topPx, hitEndBp, item.bottomPx)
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
function topmostMatch(
  indices: number[],
  eligible: (index: number) => boolean = () => true,
) {
  let top: number | undefined
  for (const i of indices) {
    if ((top === undefined || i > top) && eligible(i)) {
      top = i
    }
  }
  return top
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
      const idx = topmostMatch(indexes.feature.search(x, yPos, x, yPos))
      if (idx !== undefined) {
        const feature = data.flatbushItems[idx]!
        return {
          feature,
          subfeature: resolveSubfeature(data, indexes, x, yPos, feature),
          peptide: findPeptideAt(data, x, yPos, idx),
          bpPos: bpAtPx(mouseXPx, vr),
          bpPerPx: regionBpPerPx(vr),
          displayedRegionIndex: vr.displayedRegionIndex,
        }
      }
    }
  }
  return undefined
}

export interface PlacedLabelsHitInput {
  placement: readonly PlacedFeatureLabels[]
  fontSize: number
}

function placedLabelHit(
  laidOutDataMap: ReadonlyMap<number, FeatureDataResult>,
  visibleBlocks: VisibleBlock[],
  { placement, fontSize }: PlacedLabelsHitInput,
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
    laidOutDataMap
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
    (labels
      ? placedLabelHit(laidOutDataMap, visibleBlocks, labels, mouseXPx, yPos)
      : undefined)
  )
}
