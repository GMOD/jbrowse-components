import { SAM_FLAG_SECONDARY } from '@jbrowse/cigar-utils'

import {
  forEachAlignedBaseInRegion,
  packedCigarOps,
} from '../alignedBaseWalk.ts'
import { BASE_QUALITY_UNAVAILABLE } from './colors.ts'

import type { PerBaseColumns } from '../alignedBaseWalk.ts'
import type { Feature, Region } from '@jbrowse/core/util'

// Walk CIGAR + NUMERIC_QUAL, emit one entry per sampled ref-aligned base inside
// the region, which the main thread paints as overlay rects. A read with no
// scores (QUAL `*`) emits BASE_QUALITY_UNAVAILABLE at each base, so its bases
// paint the plain read fill and the key names why. A secondary alignment with
// no scores, as minimap2 writes them, emits nothing and keeps its own fill.
export function extractPerBaseQuality(
  feature: Feature,
  flags: number,
  readIndex: number,
  region: Region,
  binBp: number,
  out: PerBaseColumns,
) {
  const scores = feature.get('NUMERIC_QUAL') as Uint8Array | null | undefined
  const scored = scores !== null && scores !== undefined && scores.length > 0
  const cigarOps = packedCigarOps(feature)
  if (
    cigarOps &&
    cigarOps.length > 0 &&
    (scored || (flags & SAM_FLAG_SECONDARY) === 0)
  ) {
    const start = feature.get('start')
    forEachAlignedBaseInRegion(
      cigarOps,
      start,
      region,
      binBp,
      scored
        ? (position, q) => {
            out.push(readIndex, position, scores[q]!)
          }
        : position => {
            out.push(readIndex, position, BASE_QUALITY_UNAVAILABLE)
          },
    )
  }
}
