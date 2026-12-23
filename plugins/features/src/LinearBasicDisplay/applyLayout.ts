import {
  RECT_FLAG_DENSITY_FADE,
  RECT_FLAG_INSET,
} from './components/sharedRendererConstants.ts'
import { featureGroupSections, sectionIdsOf } from './facet.ts'
import { bodyHeightPx } from './layoutInputs.ts'
import { HEAD_HALF_H_PX } from './passes/shaders/arrow.consts.generated.ts'
import { OFFSCREEN_Y, isPlacedRow } from './rowPlacement.ts'
import { cloneDrawnYLanes, shiftYLanes } from './yLanes.ts'

import type {
  FeatureDataResult,
  FlatbushItem,
} from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { NamedPile } from './densityCollapse.ts'
import type { FeatureFacet } from './facet.ts'

function scaleFloat32(arr: Float32Array, multiplier: number) {
  for (let i = 0; i < arr.length; i++) {
    arr[i]! *= multiplier
  }
}

// The worker emits geometry in normal-mode px but counts label rows, whose
// height follows the gentler label font multiplier, so the two scale
// separately.
function scaleYWithLabelRows(
  ys: Float32Array,
  rows: Uint16Array,
  multiplier: number,
  labelFontPx: number,
) {
  const hasRows = rows.length > 0
  for (let i = 0; i < ys.length; i++) {
    ys[i] = ys[i]! * multiplier + (hasRows ? rows[i]! * labelFontPx : 0)
  }
}

// No `multiplier === 1` early return: normal mode still has label rows to
// spend.
export function applyHeightScale(
  data: FeatureDataResult,
  multiplier: number,
  labelFontPx: number,
) {
  for (const kind of ['rect', 'line', 'arrow'] as const) {
    scaleYWithLabelRows(
      data[`${kind}Ys`],
      data[`${kind}LabelRows`],
      multiplier,
      labelFontPx,
    )
  }
  scaleFloat32(data.rectHeights, multiplier)
  scaleFloat32(data.lineHeights, multiplier)
  scaleFloat32(data.arrowHeights, multiplier)
  for (const item of data.flatbushItems) {
    item.featureHeightPx = bodyHeightPx(
      item.featureHeightPx,
      item.labelRows,
      multiplier,
      labelFontPx,
    )
  }
  for (const info of data.subfeatureInfos) {
    const above = (info.labelRowsAbove ?? 0) * labelFontPx
    info.topPx = info.topPx * multiplier + above
    info.bottomPx =
      info.bottomPx * multiplier + above + (info.ownsLabelRow ? labelFontPx : 0)
  }
  for (const labelData of data.floatingLabelsData.values()) {
    labelData.topY =
      labelData.topY * multiplier +
      (labelData.labelRowsAbove ?? 0) * labelFontPx
    labelData.featureHeight =
      labelData.featureHeight * multiplier +
      (labelData.labelRows ?? 0) * labelFontPx
  }
  if (data.aminoAcidOverlay) {
    for (const aa of data.aminoAcidOverlay) {
      aa.topPx = aa.topPx * multiplier + (aa.labelRowsAbove ?? 0) * labelFontPx
      aa.heightPx *= multiplier
    }
  }
}

// The chip rows are the one part of a stack the fit scale leaves alone: a
// chip is 16 px whatever the squeeze, so every feature moves back down by the
// px the chips above it lost to the scale.
export interface FixedChips {
  facet: FeatureFacet
  chipPx: number
}

function chipShiftOf(
  map: ReadonlyMap<number, FeatureDataResult>,
  scale: number,
  { facet, chipPx }: FixedChips,
) {
  const sectionOf = sectionIdsOf(facet)
  const ordinal = new Map(
    featureGroupSections(map, facet, chipPx).map((s, i) => [s.key, i]),
  )
  const lost = chipPx * (1 - scale)
  return (item: FlatbushItem) => {
    const i = isPlacedRow(item.topPx)
      ? ordinal.get(sectionOf(item).key)
      : undefined
    return i === undefined ? 0 : (i + 1) * lost
  }
}

export function scaleLaidOutData(
  map: ReadonlyMap<number, FeatureDataResult>,
  scale: number,
  fixedChips?: FixedChips,
): Map<number, FeatureDataResult> {
  const chipShift = fixedChips && chipShiftOf(map, scale, fixedChips)
  const out = new Map<number, FeatureDataResult>()
  for (const [n, data] of map) {
    if (data.flatbushItems.length === 0) {
      // Shares the raw object so an idle empty region keeps its reference and
      // does not re-upload.
      out.set(n, data)
    } else {
      const cloned = cloneMutableFields(data)
      // labelFontPx 0: the label rows were spent when this layout was
      // committed, so they are already inside the Y values scaled here.
      applyHeightScale(cloned, scale, 0)
      for (const item of cloned.flatbushItems) {
        item.topPx *= scale
        item.bottomPx *= scale
      }
      if (chipShift) {
        const shiftById = new Map(
          data.flatbushItems.map(item => [item.featureId, chipShift(item)]),
        )
        shiftYLanes(cloned, { byFeature: shiftById })
      }
      out.set(n, cloned)
    }
  }
  return out
}

/**
 * The stack with every feature whose box ends below `heightPx` left unplaced,
 * as the packer leaves one past its own ceiling: nothing paints, picks or
 * measures it, and a feature that fits keeps its place.
 */
export function unplaceBelow(
  map: ReadonlyMap<number, FeatureDataResult>,
  heightPx: number,
): Map<number, FeatureDataResult> {
  const out = new Map<number, FeatureDataResult>()
  for (const [n, data] of map) {
    const below = new Map<string, number>()
    for (const item of data.flatbushItems) {
      if (isPlacedRow(item.topPx) && item.bottomPx > heightPx) {
        below.set(item.featureId, OFFSCREEN_Y)
      }
    }
    if (below.size === 0) {
      out.set(n, data)
    } else {
      const cloned = cloneMutableFields(data)
      shiftYLanes(cloned, { byFeature: below })
      out.set(n, cloned)
    }
  }
  return out
}

export function cloneMutableFields(raw: FeatureDataResult) {
  return {
    ...raw,
    ...cloneDrawnYLanes(raw),
    rectHeights: new Float32Array(raw.rectHeights),
    rectDensityFade: new Uint32Array(raw.rectDensityFade),
    lineHeights: new Float32Array(raw.lineHeights),
    arrowHeights: new Float32Array(raw.arrowHeights),
    flatbushItems: raw.flatbushItems.map(item => ({ ...item })),
    subfeatureInfos: raw.subfeatureInfos.map(info => ({ ...info })),
  }
}

// Moves each label's span into this region's frame along the drawn axis, so a
// feature starting in a hidden stretch labels from the seam, where it draws and
// where the packer reserved its label, rather than over the previous region.
// Mutates the clone `cloneMutableFields` made, in place.
export function applyDrawnLabelSpans(
  data: FeatureDataResult,
  regionStart: number,
  toDrawnBp: (bp: number) => number,
) {
  const shift = regionStart - toDrawnBp(regionStart)
  for (const labelData of data.floatingLabelsData.values()) {
    labelData.minX = toDrawnBp(labelData.minX) + shift
    labelData.maxX = toDrawnBp(labelData.maxX) + shift
  }
}

interface DrawnRow {
  startBp: number
  endBp: number
  topPx: number
  bottomPx: number
  textWidth: number
  namedBelow: boolean
}

// Each feature drawn on several rows, by its index, with the rows top to
// bottom. A row reaches as far as any box or arrow drawn in it: a polyprotein
// draws its uncovered coding bases and its arrow in rows of products that end
// short of them.
function drawnStacks(data: FeatureDataResult) {
  const byFeatureId = new Map<string, DrawnRow[]>()
  for (const info of data.subfeatureInfos) {
    const rows = byFeatureId.get(info.parentFeatureId) ?? []
    const label = data.floatingLabelsData.get(info.featureId)?.subfeatureLabel
    rows.push({
      startBp: info.startBp,
      endBp: info.endBp,
      topPx: info.topPx,
      bottomPx: info.bottomPx,
      textWidth: label?.textWidth ?? 0,
      namedBelow: label?.isOverlay === false,
    })
    byFeatureId.set(info.parentFeatureId, rows)
  }
  const stacks = data.flatbushItems.map(({ featureId }) => {
    const rows = byFeatureId.get(featureId)
    return rows?.some(row => row.bottomPx !== rows[0]!.bottomPx)
      ? rows.sort((a, b) => a.topPx - b.topPx)
      : undefined
  })
  // Boxes arrive row by row, so the search starts at the last one's row.
  let at = 0
  const reach = (index: number, y: number, startBp: number, endBp: number) => {
    const rows = stacks[index]
    if (rows) {
      at = Math.min(at, rows.length - 1)
      while (at > 0 && rows[at]!.topPx > y) {
        at--
      }
      while (at + 1 < rows.length && rows[at + 1]!.topPx <= y) {
        at++
      }
      const row = rows[at]!
      row.startBp = Math.min(row.startBp, startBp)
      row.endBp = Math.max(row.endBp, endBp)
    }
  }
  const { rectFeatureIndices, rectPositions, rectYs, rectHeights } = data
  for (let i = 0; i < rectFeatureIndices.length; i++) {
    reach(
      rectFeatureIndices[i]!,
      rectYs[i]! + rectHeights[i]! / 2,
      rectPositions[i * 2]!,
      rectPositions[i * 2 + 1]!,
    )
  }
  const { arrowFeatureIndices, arrowXs, arrowYs } = data
  for (let i = 0; i < arrowFeatureIndices.length; i++) {
    const x = arrowXs[i]!
    reach(arrowFeatureIndices[i]!, arrowYs[i]! + HEAD_HALF_H_PX, x, x)
  }
  return stacks
}

// After every pass that moves a row, and in the frame `applyDrawnLabelSpans`
// put the labels in.
export function applyStackRows(
  data: FeatureDataResult,
  regionStart: number,
  toDrawnBp: (bp: number) => number,
) {
  const shift = regionStart - toDrawnBp(regionStart)
  for (const [i, rows] of drawnStacks(data).entries()) {
    const labelData = data.floatingLabelsData.get(
      data.flatbushItems[i]!.featureId,
    )
    if (rows && labelData) {
      labelData.stackRows = rows
        .map(row => ({
          minX: toDrawnBp(row.startBp) + shift,
          maxX: toDrawnBp(row.endBp) + shift,
          bottomPx: row.bottomPx - labelData.topY,
          textWidth: row.textWidth,
          namedBelow: row.namedBelow,
        }))
        // none of a row inside a hidden stretch draws
        .filter(row => row.maxX > row.minX)
    }
  }
}

// Mutates the clone `cloneMutableFields` made, in place.
export function applyLayoutToRegion(
  data: FeatureDataResult,
  layoutMap: Map<string, number>,
  layoutHeights: Map<string, number>,
  droppedNameIds: ReadonlySet<string>,
  droppedDescriptionIds: ReadonlySet<string>,
  densityFadeIds: ReadonlySet<string>,
  pileByMemberId: ReadonlyMap<string, NamedPile>,
) {
  for (let i = 0; i < data.rectDensityFade.length; i++) {
    const featureId = data.flatbushItems[data.rectFeatureIndices[i]!]!.featureId
    data.rectDensityFade[i] =
      (data.rectDensityFade[i]! & RECT_FLAG_INSET) |
      (densityFadeIds.has(featureId) ? RECT_FLAG_DENSITY_FADE : 0)
  }

  for (const item of data.flatbushItems) {
    item.topPx = 0
    item.bottomPx = layoutHeights.get(item.featureId)!
    const pile = pileByMemberId.get(item.featureId)
    if (pile) {
      item.pileSize = pile.memberIds.length
      if (droppedNameIds.has(item.featureId)) {
        item.foldedName = true
      }
    }
  }

  // A feature whose labels went unreserved keeps its entry and loses only
  // those labels.
  shiftYLanes(data, { byFeature: layoutMap }, (key, labelData, rowTop) => {
    const layoutKey = labelData.parentFeatureId ?? labelData.featureId
    if (!isPlacedRow(rowTop ?? OFFSCREEN_Y)) {
      data.floatingLabelsData.delete(key)
    } else {
      if (droppedNameIds.has(layoutKey)) {
        delete labelData.nameLabel
      }
      if (droppedDescriptionIds.has(layoutKey)) {
        delete labelData.descriptionLabel
      }
    }
  })
}
