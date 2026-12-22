import {
  nestsAlongRead,
  readNameAt,
  splitJunctionKind,
} from '@jbrowse/alignments-core'
import {
  SAM_FLAG_FIRST_IN_PAIR,
  SAM_FLAG_SECOND_IN_PAIR,
  SAM_FLAG_SECONDARY,
  readLeadingBp,
  readTrailingBp,
} from '@jbrowse/cigar-utils'
import { adapterRefName, adapterRefNameText } from '@jbrowse/core/util'
import { getOrCreate } from '@jbrowse/core/util/getOrCreate'

import { arcSlotCategory } from '../../shaders/palettes.ts'
import { splitJunctionSlot } from '../arcs/arcColors.ts'
import { isArcSplitCategory } from '../arcs/arcSplitCategory.ts'
import { SPLIT_INTERCHROM_CODE, splitClassCode } from './junctionClass.ts'

import type { FeatureData } from '../../shared/webglRpcTypes.ts'
import type { ArcSplitCategory } from '../arcs/arcSplitCategory.ts'
import type { ReadNames } from '@jbrowse/alignments-core'
import type { AdapterRefName } from '@jbrowse/core/util'

const MINUS = 45
const ZERO = 48
const NINE = 57
const CLIP_OPS = new Set(['S', 'H'].map(c => c.charCodeAt(0)))
const REF_OPS = new Set(['M', 'D', 'N', '=', 'X'].map(c => c.charCodeAt(0)))
const READ_OPS = new Set(['M', 'I', '=', 'X'].map(c => c.charCodeAt(0)))

// NaN unless `s[from, to)` is a non-empty run of digits.
function digitsAt(s: string, from: number, to: number) {
  if (to <= from) {
    return Number.NaN
  }
  let n = 0
  for (let i = from; i < to; i++) {
    const code = s.charCodeAt(i)
    if (code < ZERO || code > NINE) {
      return Number.NaN
    }
    n = n * 10 + code - ZERO
  }
  return n
}

/**
 * Called once per join; `predecessor` is the read-order predecessor as this
 * segment's SA tag names it, for the join into this segment, and undefined
 * for the join out of it, whose `successor` the tag names instead.
 */
type Visit = (
  start: number,
  end: number,
  split: ArcSplitCategory,
  predecessor: SplitPiece | undefined,
  evidence: JoinEvidence,
  successor?: SplitPiece,
) => void

/**
 * What one read says of its join beside where it is. `readGap` is the read
 * bases between its two pieces that align to neither, negative for bases both
 * align. `mapq0` is whether the piece at the join's start, then its end, is
 * at MAPQ 0, the aligner having placed it as well somewhere else.
 */
interface JoinEvidence {
  readGap: number
  mapq0: readonly [boolean, boolean]
}

/** One piece of a split read: its span, strand and place along the read. */
export interface SplitPiece {
  start: number
  end: number
  strand: number
  clip: number
  alignedBases: number
}

/** A piece and whether it is above MAPQ 0. */
interface PlacedPiece extends SplitPiece {
  placed: boolean
}

function readGapBetween(a: SplitPiece, b: SplitPiece) {
  return b.clip - (a.clip + a.alignedBases)
}

/**
 * The junction a read makes leaving piece `a` by its read-trailing edge and
 * entering the next piece in read order, `b`, by its read-leading edge,
 * classed as the read arcs class it (`splitJunctionSlot`): undefined when a
 * strand is unknown.
 */
export function splitJoin(a: SplitPiece, b: SplitPiece) {
  const bp1 = readTrailingBp(a.strand, a.start, a.end)
  const bp2 = readLeadingBp(b.strand, b.start, b.end)
  const category = arcSlotCategory(
    splitJunctionSlot(a.strand, bp1, b.strand, bp2, readGapBetween(a, b)),
  )
  return splitJunctionKind(a.strand, b.strand) === undefined ||
    !isArcSplitCategory(category)
    ? undefined
    : { bp1, bp2, category }
}

// A piece at MAPQ 0 joins here, where a join to another reference refuses it,
// and `mapq0` names its end. Requiring one read with both pieces placed was
// declined: of 152 junctions drawn over 18 hosted read slices it hid six, three
// of them one event in two members of a 1000 Genomes trio, whose 17 to 24
// reads anchor at MAPQ 60 and place only a short second piece at 0.
function visitJoin(
  a: PlacedPiece,
  b: PlacedPiece,
  predecessor: SplitPiece | undefined,
  visit: Visit,
) {
  const join = splitJoin(a, b)
  if (join) {
    const { bp1, bp2, category } = join
    const [first, last] = bp1 <= bp2 ? [a, b] : [b, a]
    visit(
      Math.min(bp1, bp2),
      Math.max(bp1, bp2),
      category,
      predecessor,
      {
        readGap: readGapBetween(a, b),
        mapq0: [!first.placed, !last.placed],
      },
      predecessor ? undefined : b,
    )
  }
}

/**
 * Called once per join with a piece on another reference: this segment's
 * breakend and the way its foot runs along the genome, the partner piece's
 * refName as the SA tag spells it, its breakend and its foot's way, and the
 * predecessor as for {@link Visit}. A foot lies over the arm the join keeps.
 */
type CrossVisit = (
  bp: number,
  foot: number,
  partnerRefName: AdapterRefName,
  partnerBp: number,
  partnerFoot: number,
  predecessor: SplitPiece | undefined,
  readGap: number,
) => void

/**
 * The breakends of a join between pieces on two references, `a` before `b`
 * in read order: `a`'s read-trailing edge, whose foot runs back over `a`, and
 * `b`'s read-leading edge, whose foot runs on over `b`. Undefined when a
 * strand is unknown.
 */
export function crossJoin(a: SplitPiece, b: SplitPiece) {
  return splitJunctionKind(a.strand, b.strand) === undefined
    ? undefined
    : {
        bp1: readTrailingBp(a.strand, a.start, a.end),
        foot1: -a.strand,
        bp2: readLeadingBp(b.strand, b.start, b.end),
        foot2: b.strand,
      }
}

/**
 * Called once per SA entry with a reference span: the entry's refName as
 * `sa.slice(nameStart, nameEnd)`, its 0-based span, strand, clip at the start
 * of the read, MAPQ (NaN when the field is absent), and the read bases it
 * aligns (M, I, =, X).
 */
type SAEntryVisit = (
  nameStart: number,
  nameEnd: number,
  start: number,
  end: number,
  strand: number,
  clip: number,
  mapq: number,
  readBases: number,
) => void

/**
 * Every entry of an SA tag the read arcs keep (`saSegments`: a CIGAR, a
 * reference span, a numeric position), parsed in place, without
 * `featurizeSA`'s object, id string and mate record per entry.
 */
export function forEachSAEntry(sa: string, visit: SAEntryVisit) {
  const n = sa.length
  let i = 0
  while (i < n) {
    const semi = sa.indexOf(';', i)
    const entryEnd = semi === -1 ? n : semi
    const c1 = sa.indexOf(',', i)
    const c2 = c1 === -1 ? -1 : sa.indexOf(',', c1 + 1)
    const c3 = c2 === -1 ? -1 : sa.indexOf(',', c2 + 1)
    const c4 = c3 === -1 ? -1 : sa.indexOf(',', c3 + 1)
    const pos = c4 !== -1 && c4 < entryEnd ? digitsAt(sa, c1 + 1, c2) : NaN
    if (!Number.isNaN(pos)) {
      const start = pos - 1
      const strand = sa.charCodeAt(c2 + 1) === MINUS ? -1 : 1
      let refLength = 0
      let readBases = 0
      let firstClip = -1
      let lastClip = 0
      let len = 0
      for (let k = c3 + 1; k < c4; k++) {
        const code = sa.charCodeAt(k)
        if (code >= ZERO && code <= NINE) {
          len = len * 10 + code - ZERO
        } else {
          const clip = CLIP_OPS.has(code) ? len : 0
          if (firstClip === -1) {
            firstClip = clip
          }
          lastClip = clip
          if (REF_OPS.has(code)) {
            refLength += len
          }
          if (READ_OPS.has(code)) {
            readBases += len
          }
          len = 0
        }
      }
      if (refLength > 0) {
        const c5 = sa.indexOf(',', c4 + 1)
        visit(
          i,
          c1,
          start,
          start + refLength,
          strand,
          strand === -1 ? lastClip : Math.max(0, firstClip),
          digitsAt(sa, c4 + 1, c5 === -1 || c5 > entryEnd ? entryEnd : c5),
          readBases,
        )
      }
    }
    i = entryEnd + 1
  }
}

/**
 * The split junctions one record's segment makes with its read neighbours:
 * the SA segments just before and just after it in read order (by clip at the
 * start of the read). A neighbour on another reference joins through
 * `visitCross`, and only where both pieces are placed above MAPQ 0, as every
 * interchromosomal connection is (`shared/placedReads.ts`). An SA entry the
 * read arcs drop joins nothing.
 */
export function forEachSplitJunction(
  segment: PlacedPiece,
  sa: string,
  isHere: (refName: AdapterRefName) => boolean,
  visit: Visit,
  visitCross?: CrossVisit,
) {
  const { clip: clipAtStart } = segment
  const near: { before?: Neighbour; after?: Neighbour } = {}
  forEachSAEntry(
    sa,
    (nameStart, nameEnd, start, end, strand, clip, mapq, alignedBases) => {
      const refName = adapterRefName(sa.slice(nameStart, nameEnd))
      const neighbour = {
        refName,
        here: isHere(refName),
        placed: mapq !== 0,
        strand,
        start,
        end,
        clip,
        alignedBases,
      }
      if (clip < clipAtStart && clip > (near.before?.clip ?? -1)) {
        near.before = neighbour
      } else if (clip > clipAtStart && clip < (near.after?.clip ?? Infinity)) {
        near.after = neighbour
      }
    },
  )
  const { before, after } = near
  if (before?.here) {
    visitJoin(before, segment, before, visit)
  } else if (before && visitCross && before.placed && segment.placed) {
    const join = crossJoin(before, segment)
    if (join) {
      visitCross(
        join.bp2,
        join.foot2,
        before.refName,
        join.bp1,
        join.foot1,
        before,
        readGapBetween(before, segment),
      )
    }
  }
  if (after?.here) {
    visitJoin(segment, after, undefined, visit)
  } else if (after && visitCross && after.placed && segment.placed) {
    const join = crossJoin(segment, after)
    if (join) {
      visitCross(
        join.bp1,
        join.foot1,
        after.refName,
        join.bp2,
        join.foot2,
        undefined,
        readGapBetween(segment, after),
      )
    }
  }
}

interface Neighbour extends PlacedPiece {
  refName: AdapterRefName
  here: boolean
}

/**
 * One junction's reads in one fetch. A join to another reference starts at
 * this region's breakend and ends at the partner's, on `partnerRefName` as the
 * SA tag spells it ('' within one reference), each foot running the way
 * `startFoot` and `endFoot` say (0 within one reference, whose class names
 * them). `mapq0` counts the reads whose piece at its start, then at its end, is
 * at MAPQ 0, and `readGaps` the reads by {@link JoinEvidence}'s `readGap`,
 * absent for a gap inside one record.
 */
export interface SplitJunction {
  start: number
  end: number
  splitClass: number
  n: number
  partnerRefName: string
  startFoot: number
  endFoot: number
  mapq0: [number, number]
  readGaps?: Map<number, number>
}

interface SplitRecords {
  features: readonly FeatureData[]
  suppAlignments: readonly string[] | undefined
  clipAtStart: readonly number[]
  alignedBases: readonly number[]
  readNames: ReadNames
}

// Which read of a pair a record is, 0 when unpaired: SA entries name the
// segments of one mate only.
export function mateOf(flags: number) {
  return (
    (flags & SAM_FLAG_FIRST_IN_PAIR ? 1 : 0) +
    (flags & SAM_FLAG_SECOND_IN_PAIR ? 2 : 0)
  )
}

/**
 * A split segment one fetch holds: its clip at the start of the read, the read
 * bases it aligns, its mate (`mateOf`), and its SA tag.
 */
export interface FetchedSegment {
  clipAtStart: number
  alignedBases: number
  mate: number
  sa: string
}

type ReadSpan = Pick<FetchedSegment, 'clipAtStart' | 'alignedBases'>

function readSpanOf({ clip, alignedBases }: SplitPiece): ReadSpan {
  return { clipAtStart: clip, alignedBases }
}

/**
 * Whether a record is the piece an SA entry names: at its clip, or within its
 * read bases, as one trimmed after alignment is.
 */
function isNamedBy(entry: ReadSpan, record: ReadSpan) {
  return (
    record.clipAtStart === entry.clipAtStart || nestsAlongRead(entry, record)
  )
}

/**
 * Whether a record was trimmed short of the read-trailing edge an SA entry
 * gives it, so the join out of it starts at the cut and not at the breakend.
 */
function isCutShortOf(entry: ReadSpan, record: ReadSpan) {
  return (
    nestsAlongRead(entry, record) &&
    record.clipAtStart + record.alignedBases <
      entry.clipAtStart + entry.alignedBases
  )
}

/** Whether an SA tag names `record` past where the record was cut. */
function namesPastCut(sa: string, record: ReadSpan) {
  let past = false
  forEachSAEntry(sa, (...entry) => {
    past ||= isCutShortOf(
      { clipAtStart: entry[5], alignedBases: entry[7] },
      record,
    )
  })
  return past
}

/** The split segments one fetch holds, by QNAME. */
export type FetchedSegments = ReadonlyMap<string, readonly FetchedSegment[]>

/**
 * Every split segment in one region's fetch, across all its groups, so each
 * group can tell a predecessor fetched into a sibling group from one this
 * region never fetched.
 */
export function fetchedSplitSegments(groups: Iterable<SplitRecords>) {
  const out = new Map<string, FetchedSegment[]>()
  for (const {
    features,
    suppAlignments,
    clipAtStart,
    alignedBases,
    readNames,
  } of groups) {
    if (suppAlignments) {
      for (let i = 0; i < features.length; i++) {
        const { flags } = features[i]!
        const name = suppAlignments[i] ? readNameAt(readNames, i) : ''
        if (name && !(flags & SAM_FLAG_SECONDARY)) {
          getOrCreate(out, name, () => []).push({
            clipAtStart: clipAtStart[i]!,
            alignedBases: alignedBases[i]!,
            mate: mateOf(flags),
            sa: suppAlignments[i]!,
          })
        }
      }
    }
  }
  return out
}

/**
 * Split-read junctions, counted the way the read arcs count `support`: once
 * per read-adjacent pair of segments, so each mate counts separately and a
 * rolling-circle read counts every crossing. A join belongs to the earlier
 * segment in read order, and counts here when that segment's record is in
 * `records`, or when this region's fetch (`fetched`) lacks it, or holds it cut
 * short of the join, and the later one stands in. A primary and its supplementary never count twice, a
 * junction lands in the group holding its earlier segment, and every region
 * holding a junction foot sees its full count; a join to a piece on another
 * reference, which no fetch of this region holds, counts in the region of
 * either end, in the group of its piece there, and the merge files it by one
 * end (`joinEnds`). Secondary alignments are another mapping of the same bases and
 * join nothing, and an insertion junction spans no reference to draw an arc
 * over.
 */
export function computeSplitJunctions({
  refName,
  features,
  suppAlignments,
  clipAtStart,
  alignedBases,
  readNames,
  fetched,
}: SplitRecords & { refName: string; fetched: FetchedSegments }) {
  const out: SplitJunction[] = []
  if (!suppAlignments) {
    return out
  }
  const byStart = new Map<number, SplitJunction[]>()
  let record = 0
  let mate = 0
  const here = adapterRefName(refName)
  const isHere = (name: AdapterRefName) => name === here
  // One of the join's two records counts it. The earlier one does, unless it was
  // cut short of the breakend and the later is fetched, whose SA tag still names
  // the earlier whole.
  const countsHere = (
    predecessor: SplitPiece | undefined,
    successor?: SplitPiece,
  ) => {
    const siblings = fetched.get(readNameAt(readNames, record)) ?? []
    const own = {
      clipAtStart: clipAtStart[record]!,
      alignedBases: alignedBases[record]!,
    }
    const before = predecessor && readSpanOf(predecessor)
    const after = successor && readSpanOf(successor)
    return before
      ? !siblings.some(
          s =>
            s.mate === mate && isNamedBy(before, s) && !isCutShortOf(before, s),
        )
      : !after ||
          !siblings.some(
            s =>
              s.mate === mate && isNamedBy(after, s) && namesPastCut(s.sa, own),
          )
  }
  const add = (
    junction: Omit<SplitJunction, 'n' | 'mapq0' | 'readGaps'>,
    { readGap, mapq0 }: JoinEvidence,
  ) => {
    const list = getOrCreate(byStart, junction.start, () => [])
    let j = list.find(
      j =>
        j.end === junction.end &&
        j.splitClass === junction.splitClass &&
        j.partnerRefName === junction.partnerRefName &&
        j.startFoot === junction.startFoot &&
        j.endFoot === junction.endFoot,
    )
    if (!j) {
      j = { ...junction, n: 0, mapq0: [0, 0], readGaps: new Map() }
      list.push(j)
      out.push(j)
    }
    j.n++
    j.mapq0[0] += Number(mapq0[0])
    j.mapq0[1] += Number(mapq0[1])
    j.readGaps?.set(readGap, (j.readGaps.get(readGap) ?? 0) + 1)
  }
  const visit: Visit = (
    start,
    end,
    split,
    predecessor,
    evidence,
    successor,
  ) => {
    if (
      split !== 'splitInsertion' &&
      split !== 'splitThroughHidden' &&
      countsHere(predecessor, successor)
    ) {
      add(
        {
          start,
          end,
          splitClass: splitClassCode(split),
          partnerRefName: '',
          startFoot: 0,
          endFoot: 0,
        },
        evidence,
      )
    }
  }
  const visitCross: CrossVisit = (
    bp,
    foot,
    partnerRefName,
    partnerBp,
    partnerFoot,
    predecessor,
    readGap,
  ) => {
    if (countsHere(predecessor)) {
      add(
        {
          start: bp,
          end: partnerBp,
          splitClass: SPLIT_INTERCHROM_CODE,
          partnerRefName: adapterRefNameText(partnerRefName),
          startFoot: foot,
          endFoot: partnerFoot,
        },
        { readGap, mapq0: [false, false] },
      )
    }
  }
  for (let i = 0; i < features.length; i++) {
    const sa = suppAlignments[i]
    const f = features[i]!
    if (sa && !(f.flags & SAM_FLAG_SECONDARY) && readNameAt(readNames, i)) {
      record = i
      mate = mateOf(f.flags)
      forEachSplitJunction(
        {
          start: f.start,
          end: f.end,
          strand: f.strand,
          clip: clipAtStart[i]!,
          alignedBases: alignedBases[i]!,
          placed: f.mapq !== 0,
        },
        sa,
        isHere,
        visit,
        visitCross,
      )
    }
  }
  return out
}
