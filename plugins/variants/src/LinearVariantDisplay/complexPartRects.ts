import {
  SV_TYPE_FIELD,
  categoricalField,
} from '@jbrowse/core/util/categoricalField'
import { isPlacedRow } from '@jbrowse/plugin-features/band'

import { getCachedABGR } from '../shared/variantWebglUtils.ts'

import type { ComplexPart } from '../shared/complexParts.ts'
import type { VariantFeatureInfo } from '../shared/types.ts'
import type { FeatureDataResult } from '@jbrowse/plugin-features/band'

// Under these a box's parts are at their minimum sizes and cover one another,
// so the box keeps its own color
const MIN_BOX_PX = 8
const MIN_BOX_HEIGHT_PX = 4

// parts side by side both list the base between them
function overlaps(a: ComplexPart, b: ComplexPart) {
  return a.start + 1 < b.end && b.start + 1 < a.end
}

// Half the box, or 3 px where the painter would round a half up past its edge
function partHeightPx(boxHeightPx: number) {
  const half = boxHeightPx / 2
  return half < 5 ? 3 : half
}

/**
 * The parts drawn over the placed boxes of `data`, each record's longest
 * first, with the index of the box's rect and whether a longer part lies
 * under it. None for a box too small to tell them apart.
 */
export function placedParts(
  data: FeatureDataResult,
  complexRecords: ReadonlyMap<string, VariantFeatureInfo>,
  bpPerPx: number,
) {
  return [...data.rectFeatureIndices].flatMap((item, rect) => {
    const { featureId, topPx } = data.flatbushItems[item]!
    const info = isPlacedRow(topPx) ? complexRecords.get(featureId) : undefined
    return info &&
      info.length >= MIN_BOX_PX * bpPerPx &&
      data.rectHeights[rect]! >= MIN_BOX_HEIGHT_PX
      ? info.parts
          .filter(part => part.within)
          .sort((a, b) => b.end - b.start - (a.end - a.start))
          .map((part, n, parts) => ({
            part,
            rect,
            over: parts.slice(0, n).some(longer => overlaps(longer, part)),
          }))
      : []
  })
}

function joined<T extends Uint32Array | Float32Array>(
  lane: T,
  added: number[],
): T {
  const Lane = lane.constructor as new (n: number) => T
  const out = new Lane(lane.length + added.length)
  out.set(lane)
  out.set(added, lane.length)
  return out
}

/**
 * `data` with each complex record's parts painted over the upper half of its
 * placed box in their SV class's colors, the lower half keeping the record's
 * own: most are nearly all one inversion, and painted whole read as a plain
 * one. A part over a longer one, as a duplication inside an inversion, takes
 * the lower half there, so both show. `data` itself where no part draws.
 */
export function withComplexParts(
  data: FeatureDataResult,
  complexRecords: ReadonlyMap<string, VariantFeatureInfo>,
  bpPerPx: number,
): FeatureDataResult {
  const field = categoricalField(SV_TYPE_FIELD)
  const placed = placedParts(data, complexRecords, bpPerPx)
  const like = (lane: ArrayLike<number>) => placed.map(p => lane[p.rect]!)
  const boxHeights = like(data.rectHeights)
  return placed.length === 0
    ? data
    : {
        ...data,
        rectPositions: joined(
          data.rectPositions,
          placed.flatMap(({ part }) => [part.start, part.end]),
        ),
        rectYs: joined(
          data.rectYs,
          placed.map(({ rect, over }, i) => {
            const box = boxHeights[i]!
            return data.rectYs[rect]! + (over ? box - partHeightPx(box) : 0)
          }),
        ),
        rectHeights: joined(data.rectHeights, boxHeights.map(partHeightPx)),
        rectColors: joined(
          data.rectColors,
          placed.map(({ part }) => getCachedABGR(field.color(part.svType))),
        ),
        rectStrands: joined(data.rectStrands, like(data.rectStrands)),
        rectDensityFade: joined(
          data.rectDensityFade,
          like(data.rectDensityFade),
        ),
        rectFeatureIndices: joined(
          data.rectFeatureIndices,
          like(data.rectFeatureIndices),
        ),
      }
}
