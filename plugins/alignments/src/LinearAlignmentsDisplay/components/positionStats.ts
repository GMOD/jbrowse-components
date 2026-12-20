import {
  countSnpsAtPosition,
  forEachAtPosition,
  interbaseDepthAt,
  lowerBound,
  positionOrder,
  secondaryDepthAt,
} from '@jbrowse/alignments-core'

import { GAP_DELETION } from '../../shaders/slang/gap.consts.generated.ts'
import { countedEventsOf } from '../../shared/drawnReads.ts'
import { modTooltipEntriesAt } from '../../shared/modTooltipIndex.ts'
import { interbaseTypeName } from '../../shared/types.ts'
import { interbaseRangeEnds } from '../../shared/uploadTypes.ts'
import { derivedFrom, getOrCreate } from '../../shared/util.ts'
import { accumulateLength, toLengthStats } from './lengthStats.ts'

import type {
  SampleEvents,
  WorkerPileupData,
} from '../../RenderAlignmentDataRPC/types'
import type { DerivedCache } from '../../shared/util.ts'
import type { LengthAccumulator } from './lengthStats.ts'
import type {
  CoverageRowsBin,
  CoverageTooltipBin,
  VariantAllele,
  VariantSortColumn,
} from '@jbrowse/alignments-core'

// The interbase slice of a coverage position — what the interbase histogram bars
// and indicator triangles report. The SNP/deletion tallies the shared
// CoverageTooltipBin also holds are neither rendered nor consulted here, so this
// path never computes them.
export interface InterbaseBin {
  position: number
  interbase: CoverageTooltipBin['interbase']
  interbaseDepth: number
}

// The converse slice: depth, SNP bases, deletions, modifications. Interbase
// events are deliberately absent — they're reached by hovering the histogram
// bars directly (InterbaseBin above), so mixing them into the depth table would
// double-report them.
export type CoverageBin = CoverageRowsBin

// The most-seen key of a tally, or undefined for an empty one. Pulled out so
// "the commonest inserted sequence" reads as that rather than as a max-scan.
function mostCommon(counts: Map<string, number>) {
  let top: { seq: string; count: number } | undefined
  for (const [seq, count] of counts) {
    if (top === undefined || count > top.count) {
      top = { seq, count }
    }
  }
  return top
}

// Per-type (insertion / softclip / hardclip) length stats for the interbase
// events at exactly `position`, plus the commonest sequence of each type.
function collectInterbaseStats(position: number, data: SampleEvents) {
  const {
    interbasePositions,
    interbaseLengths,
    interbaseTypes,
    interbaseSequences,
  } = data
  const lengths = new Map<string, LengthAccumulator>()
  const seqCounts = new Map<string, Map<string, number>>()
  // One binary search per interbase block — a hover asks about one position out
  // of every insertion and clip in the block, and it asks on every mousemove.
  // The array is sorted WITHIN each of its (insertions, softclips, hardclips)
  // runs rather than across them, because those boundaries are what three GPU
  // passes slice on. `interbaseRangeEnds` is that layout's single declaration,
  // the same one the renderers take their `subarray` bounds from.
  const { insEnd, scEnd, hcEnd } = interbaseRangeEnds(data)
  forEachAtPosition(interbasePositions, [insEnd, scEnd, hcEnd], position, i => {
    const typeName = interbaseTypeName(interbaseTypes[i]!)
    lengths.set(
      typeName,
      accumulateLength(lengths.get(typeName), interbaseLengths[i]!),
    )
    const seq = interbaseSequences[i]
    if (seq) {
      const typeSeqs = getOrCreate(
        seqCounts,
        typeName,
        () => new Map<string, number>(),
      )
      typeSeqs.set(seq, (typeSeqs.get(seq) ?? 0) + 1)
    }
  })
  const out: CoverageTooltipBin['interbase'] = {}
  for (const [typeName, acc] of lengths) {
    const typeSeqs = seqCounts.get(typeName)
    const top = typeSeqs && mostCommon(typeSeqs)
    out[typeName] = {
      ...toLengthStats(acc),
      topSeq: top?.seq,
      topSeqCount: top?.count,
    }
  }
  return out
}

/**
 * Deletions sorted by start, with a running maximum of the ends to their left.
 *
 * The tooltip's deletion tally is a STABBING query — "which deletions span this
 * bp" — not a lookup at a position, so a sorted start array alone doesn't bound
 * it: every deletion starting before the cursor is a candidate. `maxEndSoFar`
 * is what closes that. It is non-decreasing by construction, so walking left
 * from the last start at or before the cursor can stop the moment it drops to
 * or below the cursor: nothing further left reaches that far right either.
 *
 * Skips are filtered out HERE rather than at the query, both because the tally
 * is about deletions only and because an intron is exactly the long span that
 * would keep the bound loose for every deletion beside it.
 *
 * Memoized on the worker's `gapPositions`, the array it is built from (with
 * `gapTypes`, shipped beside it and checked on the hit), so a coverage hover
 * sorts the block's deletions once per fetch rather than once per pointer move
 * (6.6 ms a hover at 200k deletions). An earlier memo was keyed on
 * `gapPositions` while indexing a temporary it allocated, so it could never be
 * hit; this one holds what it describes, three arrays of the block's DELETIONS
 * (12 bytes each), freed with the fetch. Shipping them from the worker beside
 * the sorted gaps would drop even that.
 */
interface DeletionSpanIndex {
  starts: Uint32Array
  ends: Uint32Array
  maxEndSoFar: Uint32Array
}

const deletionSpanIndexes: DerivedCache<Uint32Array, DeletionSpanIndex> =
  new WeakMap()

function deletionSpanIndex(gapPositions: Uint32Array, gapTypes: Uint8Array) {
  return derivedFrom(deletionSpanIndexes, gapPositions, gapTypes, () =>
    buildDeletionSpanIndex(gapPositions, gapTypes),
  )
}

function buildDeletionSpanIndex(
  gapPositions: Uint32Array,
  gapTypes: Uint8Array,
): DeletionSpanIndex {
  const n = Math.floor(gapPositions.length / 2)
  let deletions = 0
  for (let i = 0; i < n; i++) {
    if (gapTypes[i] === GAP_DELETION) {
      deletions++
    }
  }
  const positions = new Uint32Array(deletions)
  const rawEnds = new Uint32Array(deletions)
  let w = 0
  for (let i = 0; i < n; i++) {
    if (gapTypes[i] === GAP_DELETION) {
      positions[w] = gapPositions[i * 2]!
      rawEnds[w] = gapPositions[i * 2 + 1]!
      w++
    }
  }
  const { order, sorted } = positionOrder(positions)
  const ends = new Uint32Array(deletions)
  const maxEndSoFar = new Uint32Array(deletions)
  let running = 0
  for (let k = 0; k < deletions; k++) {
    const end = rawEnds[order[k]!]!
    ends[k] = end
    if (end > running) {
      running = end
    }
    maxEndSoFar[k] = running
  }
  return { starts: sorted, ends, maxEndSoFar }
}

// Length stats for the deletions (gapTypes 0, as opposed to skips) spanning
// `position`. Same statistic as the interbase tally above, through the same
// accumulator, so the two can't compute it differently.
function collectDeletionStats(
  position: number,
  data: SampleEvents,
  minLength = 0,
) {
  const { gapPositions, gapTypes } = data
  const { starts, ends, maxEndSoFar } = deletionSpanIndex(
    gapPositions,
    gapTypes,
  )
  let acc: LengthAccumulator | undefined
  for (let k = lowerBound(starts, position + 1) - 1; k >= 0; k--) {
    if (maxEndSoFar[k]! <= position) {
      break
    }
    if (ends[k]! > position && ends[k]! - starts[k]! >= minLength) {
      acc = accumulateLength(acc, ends[k]! - starts[k]!)
    }
  }
  return acc && toLengthStats(acc)
}

// Interbase events at `position`, or undefined when there are none. An empty
// tally is the "nothing to report" answer for both the hover and the click: with
// no entry the tooltip table and the detail widget would be a bare title, so
// neither should appear.
export function getInterbaseBin(
  position: number,
  blockRpcData: WorkerPileupData,
): InterbaseBin | undefined {
  const interbase = collectInterbaseStats(
    position,
    countedEventsOf(blockRpcData),
  )
  if (Object.keys(interbase).length === 0) {
    return undefined
  }
  return {
    position,
    interbase,
    interbaseDepth: interbaseDepthAt(
      blockRpcData.coverageDepths,
      blockRpcData.coverageStartPos,
      position,
    ),
  }
}

export function getCoverageBin(
  position: number,
  blockRpcData: WorkerPileupData,
): CoverageBin | undefined {
  const binIdx = Math.floor(position - blockRpcData.coverageStartPos)
  const depth = blockRpcData.coverageDepths[binIdx] ?? 0
  const hasStrandDepths = blockRpcData.coverageFwdDepths.length > 0
  const fwdDepth = hasStrandDepths
    ? (blockRpcData.coverageFwdDepths[binIdx] ?? 0)
    : undefined
  const revDepth = hasStrandDepths
    ? (blockRpcData.coverageRevDepths[binIdx] ?? 0)
    : undefined

  const events = countedEventsOf(blockRpcData)
  const snps = countSnpsAtPosition(position, events)
  const deletions = collectDeletionStats(position, events)
  const modifications = modTooltipEntriesAt(blockRpcData, position)

  const hasData =
    depth > 0 ||
    Object.keys(snps).length > 0 ||
    deletions !== undefined ||
    modifications !== undefined
  if (!hasData) {
    return undefined
  }

  return {
    position,
    depth,
    fwdDepth,
    revDepth,
    secondaryDepth: secondaryDepthAt(blockRpcData, position),
    snps,
    deletions,
    modifications,
  }
}

// The reads with an insertion of `minInsertion` bases or more within `within`
// bases of `pos`, each read once
function insertionReadsNear(
  pos: number,
  data: SampleEvents,
  minInsertion: number,
  within: number,
) {
  const { interbasePositions, interbaseLengths, interbaseReadIndices } = data
  const reads = new Set<number>()
  const { insEnd } = interbaseRangeEnds(data)
  for (let i = 0; i < insEnd; i++) {
    if (
      interbaseLengths[i]! >= minInsertion &&
      Math.abs(interbasePositions[i]! - pos) <= within
    ) {
      reads.add(interbaseReadIndices[i]!)
    }
  }
  return reads.size
}

/**
 * The loaded reads differing from the reference at a variant's sort column,
 * over the reads spanning it: the mismatches and deletions the coverage band
 * stacks at a base, or the insertions it flags ahead of one. Given the
 * variant's `allele`, only the reads carrying it: a third base in one read, or
 * a one-base insertion beside a 300-base call, is not the call. Undefined where
 * `data` does not reach the column.
 */
export function nonReferenceAt(
  { field, pos, within = 0 }: VariantSortColumn,
  data: WorkerPileupData,
  allele?: VariantAllele,
) {
  const { coverageDepths, coverageStartPos } = data
  const events = countedEventsOf(data)
  const idx = pos - coverageStartPos
  if (idx < 0 || idx >= coverageDepths.length) {
    return undefined
  }
  if (field === 'insertion') {
    const minInsertion =
      allele && 'minInsertion' in allele ? allele.minInsertion : undefined
    return {
      count:
        minInsertion !== undefined || within > 0
          ? insertionReadsNear(pos, events, minInsertion ?? 1, within)
          : (collectInterbaseStats(pos, events).insertion?.count ?? 0),
      depth: interbaseDepthAt(coverageDepths, coverageStartPos, pos),
    }
  }
  // a read deleted at the base is in neither the depth nor the mismatches
  const deleted = collectDeletionStats(pos, events)?.count ?? 0
  const snps = countSnpsAtPosition(pos, events)
  let count = deleted
  if (allele && 'base' in allele) {
    count =
      allele.base === '*'
        ? allele.minDeletion
          ? (collectDeletionStats(pos, events, allele.minDeletion)?.count ?? 0)
          : deleted
        : (snps[allele.base]?.count ?? 0)
  } else {
    for (const snp of Object.values(snps)) {
      count += snp.count
    }
  }
  return {
    count,
    depth: (coverageDepths[idx] ?? 0) + deleted,
  }
}
