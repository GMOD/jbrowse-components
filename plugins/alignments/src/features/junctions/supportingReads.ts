import { readNameAt } from '@jbrowse/alignments-core'
import { SAM_FLAG_SECONDARY } from '@jbrowse/cigar-utils'
import { adapterRefNameText } from '@jbrowse/core/util'

import { arcSlotCategory } from '../../shaders/palettes.ts'
import {
  GAP_DELETION,
  GAP_SKIP,
} from '../../shaders/slang/gap.consts.generated.ts'
import { isArcSplitCategory } from '../arcs/arcSplitCategory.ts'
import { forEachSplitJunction, mateOf } from './splitJunctions.ts'

import type { WorkerPileupData } from '../../RenderAlignmentDataRPC/types.ts'
import type { ReadSlot } from '../../shared/readSlot.ts'
import type { ArcSplitCategory } from '../arcs/arcSplitCategory.ts'
import type { CanonicalRefName } from '../arcs/arcTypes.ts'
import type { ArcBandHit } from '../arcs/bandFeed.ts'
import type { JunctionKind, JunctionSplitClass } from './junctionClass.ts'
import type { MergedJunction } from './junctions.ts'
import type { ReadNames } from '@jbrowse/alignments-core'
import type { AdapterRefName } from '@jbrowse/core/util'

/** A junction as one lane draws it: what a hovered junction arc names. */
export interface LaneJunction {
  groupKey: string
  refName: string
  start: number
  end: number
  // the split class of a split junction, unset for any other
  split?: JunctionSplitClass
  kind?: JunctionKind
  // a join between two references: the reference `end` lies on, and the way
  // the feet at `start` and `end` run
  endRefName?: string
  feet?: readonly [number, number]
}

/**
 * A hovered junction: a junction names its lane, and a split arc names none,
 * lighting its reads in every lane. A split arc names its arc class, an
 * insertion included, which no junction arc draws.
 */
export interface HoveredJunction extends Omit<
  LaneJunction,
  'groupKey' | 'split'
> {
  groupKey?: string
  split?: ArcSplitCategory
}

/** What a hover on a merged junction lights in its lane. */
export function hoveredJunctionOf({
  junction,
  groupKey,
}: {
  junction: MergedJunction
  groupKey: string
}): HoveredJunction {
  const { refName, start, end, split, kind, endRefName, feet } = junction
  return { groupKey, refName, start, end, split, kind, endRefName, feet }
}

/**
 * The split junction a hovered arc draws on `refName`, the canonical name of
 * the region it is filed under. None for a mate link, a tick or an arc
 * reaching another chromosome.
 */
export function arcSplitJunction(hit: ArcBandHit, refName: string | undefined) {
  let junction: HoveredJunction | undefined
  if (
    hit.kind === 'arc' &&
    hit.endRefName === undefined &&
    refName !== undefined
  ) {
    const split = arcSlotCategory(hit.colorType)
    if (isArcSplitCategory(split)) {
      junction = {
        refName,
        start: Math.min(hit.x1, hit.x2),
        end: Math.max(hit.x1, hit.x2),
        split,
      }
    }
  }
  return junction
}

/** Whether two hovers name one junction, so a mousemove along it rewrites nothing. */
export function sameLaneJunction(a?: HoveredJunction, b?: HoveredJunction) {
  return (
    a === b ||
    (a !== undefined &&
      b !== undefined &&
      a.groupKey === b.groupKey &&
      a.refName === b.refName &&
      a.start === b.start &&
      a.end === b.end &&
      a.split === b.split &&
      a.kind === b.kind &&
      a.endRefName === b.endRefName &&
      a.feet?.[0] === b.feet?.[0] &&
      a.feet?.[1] === b.feet?.[1])
  )
}

type ReadFields = Pick<
  WorkerPileupData,
  | 'gapPositions'
  | 'gapTypes'
  | 'gapReadIndices'
  | 'readPositions'
  | 'readStrands'
  | 'readFlags'
  | 'readSuppAlignments'
  | 'readClipAtStart'
  | 'readAlignedBases'
  | 'readMapqs'
>

function gapReads(
  data: ReadFields,
  start: number,
  end: number,
  gapType: number,
) {
  const { gapPositions, gapTypes, gapReadIndices, readFlags } = data
  const reads: number[] = []
  for (let i = 0; i < gapTypes.length; i++) {
    const read = gapReadIndices[i]!
    if (
      gapPositions[i * 2] === start &&
      gapPositions[i * 2 + 1] === end &&
      gapTypes[i] === gapType &&
      (gapType !== GAP_DELETION || !(readFlags[read]! & SAM_FLAG_SECONDARY))
    ) {
      reads.push(read)
    }
  }
  return reads
}

// The reads, each once, with a split segment `matches` reports true for.
function readsWithSegment(
  data: ReadFields,
  isHere: (refName: AdapterRefName) => boolean,
  matches: {
    join?: (start: number, end: number, split: ArcSplitCategory) => boolean
    cross?: (
      bp: number,
      foot: number,
      partnerRefName: AdapterRefName,
      partnerBp: number,
      partnerFoot: number,
    ) => boolean
  },
) {
  const {
    readSuppAlignments,
    readClipAtStart,
    readAlignedBases,
    readPositions,
    readStrands,
  } = data
  const reads: number[] = []
  if (readSuppAlignments) {
    const { join, cross } = matches
    let read = -1
    const note = (hit: boolean | undefined) => {
      if (hit && reads.at(-1) !== read) {
        reads.push(read)
      }
    }
    for (let i = 0; i < readSuppAlignments.length; i++) {
      const sa = readSuppAlignments[i]
      if (sa && !(data.readFlags[i]! & SAM_FLAG_SECONDARY)) {
        read = i
        forEachSplitJunction(
          {
            start: readPositions[i * 2]!,
            end: readPositions[i * 2 + 1]!,
            strand: readStrands[i]!,
            clip: readClipAtStart[i]!,
            alignedBases: readAlignedBases?.[i] ?? 0,
            placed: data.readMapqs[i] !== 0,
          },
          sa,
          isHere,
          (start, end, split) => {
            note(join?.(start, end, split))
          },
          cross &&
            ((bp, foot, partnerRefName, partnerBp, partnerFoot) => {
              note(cross(bp, foot, partnerRefName, partnerBp, partnerFoot))
            }),
        )
      }
    }
  }
  return reads
}

// The reads whose segment makes this split junction with a read neighbour.
function splitReads(
  data: ReadFields,
  junction: HoveredJunction,
  split: ArcSplitCategory,
  canonicalRefName: CanonicalRefName,
) {
  return readsWithSegment(
    data,
    refName => canonicalRefName(refName) === junction.refName,
    {
      join: (start, end, joinSplit) =>
        start === junction.start && end === junction.end && joinSplit === split,
    },
  )
}

// The reads whose segment in a region on `here` makes this join to another
// reference: the join's end on `here` is `bp` with its foot `foot`, and its
// partner end `partnerBp` on `partner` with `partnerFoot`.
function crossReads(
  data: ReadFields,
  here: { bp: number; foot: number },
  partner: { refName: string; bp: number; foot: number },
  canonicalRefName: CanonicalRefName,
) {
  return readsWithSegment(data, () => false, {
    cross: (bp, foot, partnerRefName, partnerBp, partnerFoot) =>
      bp === here.bp &&
      foot === here.foot &&
      partnerBp === partner.bp &&
      partnerFoot === partner.foot &&
      canonicalRefName(partnerRefName) === partner.refName,
  })
}

/**
 * The slots of the reads supporting this junction, in every region of its
 * lane on its refName: those whose skip gap it is, the primary and
 * supplementary records whose deletion gap it is, or for a split junction
 * those whose segment it joins to the next. A read reaching two regions has a
 * slot in each, so a junction spanning two collapsed-intron exons lights both
 * halves. A join between references is `joinSupportingReadSlots`'.
 */
export function junctionSupportingReadSlots(
  regions: Iterable<{
    displayedRegionIndex: number
    refName: string | undefined
    data: ReadFields
  }>,
  junction: HoveredJunction & { groupKey: string },
  canonicalRefName: CanonicalRefName = adapterRefNameText,
) {
  const { groupKey, start, end, split, kind } = junction
  const slots: ReadSlot[] = []
  for (const { displayedRegionIndex, refName, data } of regions) {
    if (refName === junction.refName) {
      for (const idx of kind === 'gapDeletion'
        ? gapReads(data, start, end, GAP_DELETION)
        : split
          ? splitReads(data, junction, split, canonicalRefName)
          : gapReads(data, start, end, GAP_SKIP)) {
        slots.push({ displayedRegionIndex, groupKey, idx })
      }
    }
  }
  return slots
}

// A read across the regions of one fetch: its name and which mate it is.
function readOf(data: Pick<ReadFields, 'readFlags'> & ReadNames, i: number) {
  return `${readNameAt(data, i)}:${mateOf(data.readFlags[i]!)}`
}

/**
 * The slots of the reads supporting a join between references in the lane
 * it is filed in (`joinEnds`), its pieces at the join's start in that lane,
 * and the same reads' pieces at its end in whichever lane holds them, as a
 * facet can put a read's two pieces in two lanes. A join its copies at the
 * end stand in for, with no piece at its start, lights its pieces at the end
 * in that lane.
 */
export function joinSupportingReadSlots(
  regions: readonly {
    groupKey: string
    displayedRegionIndex: number
    refName: string | undefined
    data: ReadFields & ReadNames
  }[],
  junction: HoveredJunction & { groupKey: string },
  canonicalRefName: CanonicalRefName = adapterRefNameText,
) {
  const [startFoot = 0, endFoot = 0] = junction.feet ?? []
  const start = {
    refName: junction.refName,
    bp: junction.start,
    foot: startFoot,
  }
  const end = {
    refName: junction.endRefName ?? junction.refName,
    bp: junction.end,
    foot: endFoot,
  }
  const starts = regions
    .filter(
      r => r.groupKey === junction.groupKey && r.refName === start.refName,
    )
    .flatMap(r =>
      crossReads(r.data, start, end, canonicalRefName).map(idx => ({ r, idx })),
    )
  const reads = new Set(starts.map(({ r, idx }) => readOf(r.data, idx)))
  const ends = regions
    .filter(
      r =>
        r.refName === end.refName &&
        (reads.size > 0 || r.groupKey === junction.groupKey),
    )
    .flatMap(r =>
      crossReads(r.data, end, start, canonicalRefName)
        .filter(idx => reads.size === 0 || reads.has(readOf(r.data, idx)))
        .map(idx => ({ r, idx })),
    )
  return [...starts, ...ends].map(({ r, idx }): ReadSlot => ({
    displayedRegionIndex: r.displayedRegionIndex,
    groupKey: r.groupKey,
    idx,
  }))
}
