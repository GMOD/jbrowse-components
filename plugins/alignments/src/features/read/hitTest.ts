import { readIdAt } from '@jbrowse/alignments-core'
import { lowerBound } from '@jbrowse/core/util/binarySearch'

import { RC_PLAIN } from '../../shaders/slang/read.consts.generated.ts'
import {
  chevronCapsEdge,
  chevronContains,
} from '../../shaders/slang/readChevron.js.generated.ts'
import {
  findTopmostOnRow,
  isWithinReadBand,
} from '../../shared/hitTestTypes.ts'
import { showChevron } from './mark.ts'

import type { PileupDataResult } from '../../RenderAlignmentDataRPC/types.ts'
import type { CigarCoords, ResolvedBlock } from '../../shared/hitTestTypes.ts'
import type { ChevronFrame } from './mark.ts'

function firstSegmentOf(segmentReadIndices: Uint32Array, read: number) {
  return lowerBound(segmentReadIndices, read)
}

/**
 * The read mark's instances for one read — its exon segments, contiguous in
 * the segment arrays because the worker emits them per read in read order.
 */
export function segmentsOfRead(segmentReadIndices: Uint32Array, read: number) {
  const first = firstSegmentOf(segmentReadIndices, read)
  let last = first
  while (
    last < segmentReadIndices.length &&
    segmentReadIndices[last] === read
  ) {
    last++
  }
  return { first, last }
}

// The arrowhead is ink the body's bp span does not cover: it protrudes
// CHEVRON_PX past the capped edge. Same predicate the shader's geometry is
// built from (readChevron.slang), asked in bp so a reversed region needs no
// case of its own, and gated by the same `showChevron` the two painters use.
function chevronContainsCursor(
  data: PileupDataResult,
  read: number,
  coords: CigarCoords,
  frame: ChevronFrame,
) {
  const {
    segmentReadIndices,
    segmentEdgeFlags,
    segmentPositions,
    readStrands,
    readFlags,
    readInterchrom,
    readInsertSizes,
    readColorCategories,
  } = data
  const strand = readStrands[read]!
  const dyPx = coords.yWithinRow - frame.featureHeight / 2
  let inside = false
  const { first, last } = segmentsOfRead(segmentReadIndices, read)
  for (let s = first; !inside && s < last; s++) {
    const capsEdge = chevronCapsEdge(strand, segmentEdgeFlags[s]!)
    if (capsEdge !== 0) {
      const start = segmentPositions[s * 2]!
      const end = segmentPositions[s * 2 + 1]!
      const dxPx =
        (capsEdge > 0 ? coords.genomicPos - end : start - coords.genomicPos) *
        frame.pxPerBp
      inside =
        chevronContains(dxPx, dyPx, frame.featureHeight) &&
        showChevron(
          frame,
          readColorCategories[read] ?? RC_PLAIN,
          readFlags[read]!,
          readInterchrom[read]!,
          readInsertSizes[read]!,
          (end - start) * frame.pxPerBp,
        )
    }
  }
  return inside
}

// Whether the cursor is on a drawn exon of the read rather than on an intron's
// line. The painter floors an exon at 1px, so it answers across that too.
function segmentHoldsCursor(
  { segmentReadIndices, segmentPositions }: PileupDataResult,
  read: number,
  { genomicPos, bpPerPx }: CigarCoords,
) {
  const { first, last } = segmentsOfRead(segmentReadIndices, read)
  let holds = false
  for (let s = first; !holds && s < last; s++) {
    const start = segmentPositions[s * 2]!
    const end = segmentPositions[s * 2 + 1]!
    holds =
      genomicPos >= start && genomicPos <= Math.max(end, start + bpPerPx)
  }
  return holds
}

export interface FeatureHit {
  id: string
  index: number
  // The chain the cursor is on where it is on none of the chain's reads, i.e.
  // over the line joining them; `index` is then the chain's first read.
  chain?: number
}

export function hitTestFeature(
  resolved: ResolvedBlock,
  coords: CigarCoords,
  chevrons: ChevronFrame,
): FeatureHit | undefined {
  const { genomicPos, row, bpPerPx } = coords
  if (!isWithinReadBand(coords, chevrons.featureHeight)) {
    return undefined
  }
  const { rpcData } = resolved
  const { readPositions, readYs, readKeys } = rpcData
  // Topmost, not first: see `findTopmostOnRow`. This is the read every mark
  // hit test is reconciled against, so it and they must use the one rule. A
  // read whose intron is here answers only where no read on the row draws an
  // exon: a spliced mate's intron can span the other mate.
  let intronOf: number | undefined
  const drawn = findTopmostOnRow(readYs, 0, readKeys.length, row, i => {
    const readStart = readPositions[i * 2]
    const readEnd = readPositions[i * 2 + 1]
    if (readStart === undefined || readEnd === undefined) {
      return false
    }
    if (
      genomicPos >= readStart &&
      genomicPos <= Math.max(readEnd, readStart + bpPerPx)
    ) {
      const holds = segmentHoldsCursor(rpcData, i, coords)
      if (!holds) {
        intronOf ??= i
      }
      return holds
    }
    return chevronContainsCursor(rpcData, i, coords, chevrons)
  })
  const i = drawn ?? intronOf
  return i === undefined ? undefined : { id: readIdAt(rpcData, i)!, index: i }
}
