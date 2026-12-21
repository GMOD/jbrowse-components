import {
  connectionEndpointBps,
  featurizeSAEntries,
  getClip,
  SAM_FLAG_FIRST_IN_PAIR,
  SAM_FLAG_PAIRED,
  SAM_FLAG_SECONDARY,
  SAM_FLAG_SUPPLEMENTARY,
  splitSA,
} from '@jbrowse/cigar-utils'
import { adapterRefName } from '@jbrowse/core/util'

import { formatLocationRange } from './locStrings.ts'
import { pairDirectionOfNum, splitJunctionKind } from './orientation.ts'

import type { ConnectionKind } from './connectionLabels.ts'
import type { ReadKey, ReadKeys } from './readIdentity.ts'
import type { AdapterRefName } from '@jbrowse/core/util'

/**
 * The per-read arrays a connection is resolved from: the alignments worker's
 * `WorkerPileupData` fields, named here so a consumer outside that plugin (the
 * breakpoint split view) can hand the same arrays in.
 */
export interface ConnectionReadArrays {
  readKeys: ReadKeys
  readPositions: Uint32Array
  readFlags: Uint16Array
  readStrands: Int8Array
  readInterchrom: Uint8Array
  readPairOrientations: Uint8Array
  readSuppAlignments?: string[]
  readClipAtStart: Uint32Array
  readAlignedBases?: Uint32Array
}

// Maps a raw BAM refName (SA tag, RNEXT) to the name the fetched reads carry.
type CanonicalRefName = (refName: AdapterRefName) => string

// A per-read array bundle plus the read's index into it. Each consumer's own
// entry type satisfies it by having those two fields.
interface MinEntry {
  data: ConnectionReadArrays
  readIdx: number
}

// The QNAME grouping that produces the lists every rule below consumes lives in
// the consumers, not here, and that is measured: every mechanism for varying
// the entry a shared loop builds (a spread, a factory callback) costs 1.4-1.9x
// on a 200k-read path. The accessors below are shared.

export interface ReadConnection<E> {
  e1: E
  e2: E
  // A split-read junction within a single read (consecutive SA segments) vs the
  // mate link between the two reads of a pair. Drives endpoint selection and
  // coloring: split junctions carry no pair orientation / template length.
  isSplit: boolean
  // The read's OWN segments that lie between these two in read order and that
  // no fetched entry carries, in read order — the junction joins two segments
  // that are read-adjacent on screen and not on the molecule. Absent when the
  // two really are consecutive, and on every mate link. The connector mark and
  // the breakpoint split view both name them in the junction's hover and key.
  hiddenSegmentsBetween?: HiddenSegment[]
}

/**
 * A segment of a read that no fetched entry carries: its canonical refName,
 * its interbase `start`/`end`, and `loc`, the locus string a hover names it by.
 */
export interface HiddenSegment {
  refName: string
  start: number
  end: number
  loc: string
}

export interface ConnectionEndpoints {
  bp1: number
  s1: number
  bp2: number
  s2: number
}

// Per-entry field accessors. Every read field lives in a parallel TypedArray
// indexed by `readIdx` — and `readPositions` is the one with a stride of 2 — so
// naming the reads once keeps that arithmetic in a single place.
//
// EXPORTED, and that is the point: both consumers of `resolveReadGroup` used to
// carry a private second set over the identical arrays (`entryFlags`,
// `entryStrand`, `entrySpan` in features/arcs), each with its own spelling of
// the `* 2` / `* 2 + 1` stride — the arcs copy carrying a comment about keeping
// that arithmetic in one place while being the second place it was written.
export function clipAt(e: MinEntry) {
  return e.data.readClipAtStart[e.readIdx]!
}

/** The read bases a record aligns, 0 for one with no SA tag. */
export function alignedBasesAt(e: MinEntry) {
  return e.data.readAlignedBases?.[e.readIdx] ?? 0
}

/**
 * The read bases between two read-adjacent pieces of one read, the earlier
 * piece's start clip and aligned bases placing its end along the read.
 */
export function readGapBetween(e1: MinEntry, e2: MinEntry) {
  return clipAt(e2) - (clipAt(e1) + alignedBasesAt(e1))
}

/**
 * One piece of a read: its reference span, strand, and the read bases it
 * aligns, placed along the read by its clip at the start of the read.
 */
export interface ReadPiece {
  start: number
  end: number
  strand: number
  clipAtStart: number
  alignedBases: number
}

/**
 * Whether an SA entry names this fetched record although the two disagree: on
 * one strand, the record's reference span and read bases lying inside the
 * entry's. A record cut down after alignment (a clip trimmed to a window, its
 * cut ends hard-clipped) keeps siblings whose SA tags still describe it whole,
 * so its locus key matches nothing. Two pieces of one read never nest along
 * the read, the passes of a circle included, so nesting is the same piece.
 * A record with no aligned-base count has no read end to test and never nests.
 */
export function namesTrimmedPiece(entry: ReadPiece, record: ReadPiece) {
  return (
    entry.strand === record.strand &&
    entry.start <= record.start &&
    record.end <= entry.end &&
    nestsAlongRead(entry, record)
  )
}

/**
 * Whether a record's read bases lie inside a piece's, the test
 * {@link namesTrimmedPiece} makes along the read, for a caller that holds no
 * reference span.
 */
export function nestsAlongRead(
  piece: Pick<ReadPiece, 'clipAtStart' | 'alignedBases'>,
  record: Pick<ReadPiece, 'clipAtStart' | 'alignedBases'>,
) {
  return (
    record.alignedBases > 0 &&
    piece.clipAtStart <= record.clipAtStart &&
    record.clipAtStart + record.alignedBases <=
      piece.clipAtStart + piece.alignedBases
  )
}

/** The `ReadPiece` a fetched entry is. */
export function pieceOf(e: MinEntry): ReadPiece {
  return {
    ...spanOf(e),
    strand: strandOf(e),
    clipAtStart: clipAt(e),
    alignedBases: alignedBasesAt(e),
  }
}

// Not exported: only `dedupeByReadId` below wants it. The KEY, not the id
// string — this is identity within one fetch, which is exactly what a key is.
function readKeyOfEntry(e: MinEntry) {
  return e.data.readKeys[e.readIdx]!
}

export function flagsOf(e: MinEntry) {
  return e.data.readFlags[e.readIdx]!
}

export function strandOf(e: MinEntry) {
  return e.data.readStrands[e.readIdx]!
}

// Whether this read's MATE is on another chromosome — the worker's own
// `buildReadInterchrom`, which compares RNEXT against the region's refName. A
// boolean here rather than the raw 0/1, matching the flag predicates below.
//
// The entry types on this path deliberately carry no refName (the bezier
// overlay's comment says why), so this array is how a connection asks the
// question at all — and it is the same array the read fill's `interchrom`
// bucket reads, which is what keeps a translocation one color across the two
// vocabularies instead of two.
export function interchromOf(e: MinEntry) {
  return e.data.readInterchrom[e.readIdx] === 1
}

// `{start, end}` rather than a tuple: it is destructured by name at every call
// site but one, and a positional pair of same-typed genomic coordinates is the
// shape that silently survives being swapped.
export function spanOf(e: MinEntry) {
  return {
    start: e.data.readPositions[e.readIdx * 2]!,
    end: e.data.readPositions[e.readIdx * 2 + 1]!,
  }
}

// Named flag predicates, so the partition below reads as the rule it implements
// rather than as bitmask arithmetic. Each returns a boolean, not the masked bit.
function isSupplementary(e: MinEntry) {
  return (flagsOf(e) & SAM_FLAG_SUPPLEMENTARY) !== 0
}

function isSecondary(e: MinEntry) {
  return (flagsOf(e) & SAM_FLAG_SECONDARY) !== 0
}

function isPaired(e: MinEntry) {
  return (flagsOf(e) & SAM_FLAG_PAIRED) !== 0
}

function isFirstInPair(e: MinEntry) {
  return (flagsOf(e) & SAM_FLAG_FIRST_IN_PAIR) !== 0
}

// The two absolute-bp endpoints (+ strands) of a resolved connection, reading
// the strands/positions off the entry bundle and delegating to the shared
// `connectionEndpointBps` rule (see @jbrowse/cigar-utils).
export function connectionEndpoints<E extends MinEntry>({
  e1,
  e2,
  isSplit,
}: ReadConnection<E>): ConnectionEndpoints {
  const s1 = strandOf(e1)
  const s2 = strandOf(e2)
  const { start: start1, end: end1 } = spanOf(e1)
  const { start: start2, end: end2 } = spanOf(e2)
  const { bp1, bp2 } = connectionEndpointBps({
    s1,
    start1,
    end1,
    s2,
    start2,
    end2,
    isSplit,
  })
  return { bp1, s1, bp2, s2 }
}

// A hidden segment and where it sits in the read, the clip axis the junction
// walk compares on.
interface ClippedSegment {
  clip: number
  segment: HiddenSegment
}

// The read's own segments that sit inside its on-screen chain and are not part of
// it — read off the SA tags of the segments that ARE.
//
// Two phases, and the split is what makes this affordable. A record's CLIP is the
// head-or-tail digits of its CIGAR (`getClip` stops there); its LOCUS costs
// `lengthOnRef`, a walk of every op, and an ONT SA record carries the whole
// CIGAR of a long alignment. So phase one keeps only the records whose clip lands
// strictly inside the chain and matches no fetched segment — the only ones that
// can be hidden BETWEEN two of them — and phase two resolves loci for those
// alone.
//
// Measured over `enumerateConnectorPairs`, 20k reads where half are 2-segment split
// reads with 900-op SA CIGARs: parsing every record cost +619ms per relayout,
// this costs +372ms, and where the tag names only segments already on screen it
// costs +27ms because phase two parses nothing. A 200k short-read fetch is
// unchanged at +0ms — no read carried an SA tag, so `readSuppAlignments` is
// absent and none of this runs.
//
// The records are also deduped, by clip: each segment's tag lists all the OTHERS,
// so a read with n segments states each one n-1 times.
//
// A truncated or placeholder SA record parses to a zero-length or NaN span and
// would name a junk locus in a tooltip, so it is dropped — the filter
// `saSegments` applies on the arc path, over the same records.
//
// `featurizeSAEntries`' `id` / `readName` arguments feed only `uniqueId` and
// `mate`, neither of which is read here, and its `strand` is consulted only
// under `normalize`.
function hiddenSegments<E extends MinEntry>(
  ordered: E[],
  canonicalRefName: CanonicalRefName,
): ClippedSegment[] {
  const firstClip = clipAt(ordered[0]!)
  const lastClip = clipAt(ordered[ordered.length - 1]!)
  const onScreen = new Set(ordered.map(clipAt))
  const candidates = new Map<number, string>()
  for (const e of ordered) {
    const sa = e.data.readSuppAlignments?.[e.readIdx]
    if (sa) {
      for (const record of splitSA(sa)) {
        // `refName,pos,strand,CIGAR,mapQ,NM`
        const fields = record.split(',')
        const cigar = fields[3]
        if (cigar) {
          const clip = getClip(cigar, fields[2] === '-' ? -1 : 1)
          // A clip OUTSIDE the chain is the read leaving the screen and not
          // coming back — a real mark this display does not draw, and not this
          // junction's business (ideas/ready/sa-hops-in-the-bezier-overlay.md).
          if (clip > firstClip && clip < lastClip && !onScreen.has(clip)) {
            candidates.set(clip, record)
          }
        }
      }
    }
  }
  const fetched = ordered.map(pieceOf)
  return (
    featurizeSAEntries([...candidates.values()], '', undefined, undefined)
      .filter(sa => Number.isFinite(sa.start) && sa.end > sa.start)
      // An entry naming a fetched record that was trimmed after alignment
      // carries a clip of its own, but is no hidden piece.
      .filter(sa => {
        const entry = {
          start: sa.start,
          end: sa.end,
          strand: sa.strand,
          clipAtStart: sa.mate.start,
          alignedBases: sa.mate.end - sa.mate.start,
        }
        return !fetched.some(record => namesTrimmedPiece(entry, record))
      })
      .map(sa => {
        const refName = canonicalRefName(adapterRefName(sa.refName))
        return {
          clip: sa.clipLengthAtStartOfRead,
          segment: {
            refName,
            start: sa.start,
            end: sa.end,
            loc: formatLocationRange(refName, sa.start, sa.end),
          },
        }
      })
      // Read order, so the loci a junction reports read the way the molecule does
      // rather than the way the tags happened to list them.
      .sort((a, b) => a.clip - b.clip)
  )
}

// Order one read's segments along the read (5'→3', by clip-at-start-of-read,
// which getClip already makes strand-correct) and emit a split junction between
// each consecutive pair. Genomic order ≠ read order for inversions, so the sort
// is what makes a fwd→rev junction chain the right two segments.
//
// Consecutive ON SCREEN is not consecutive on the molecule. Where the read's own
// SA tags declare a segment between the two — a hop this view never fetched —
// the junction still gets emitted (the reader is following one molecule, and
// dropping the connector loses the thread) but names the loci it skipped, which
// is what the overlay's hover names. The arc band answers the same question by
// emitting nothing there (`unpairedChainArcs`), which is right for an aggregate
// where a wrong junction would be counted.
//
// `canonicalRefName` omitted skips the SA walk entirely.
function splitJunctions<E extends MinEntry>(
  segs: E[],
  canonicalRefName: CanonicalRefName | undefined,
): ReadConnection<E>[] {
  const ordered = [...segs].sort((a, b) => clipAt(a) - clipAt(b))
  // Only a read with a junction pays for the walk, which is what keeps this off
  // the deep short-read path: the mate partition hands a plain pair one segment
  // per side, so neither call allocates.
  const hiddenInRead =
    canonicalRefName && ordered.length > 1
      ? hiddenSegments(ordered, canonicalRefName)
      : []
  const out: ReadConnection<E>[] = []
  for (let j = 0; j < ordered.length - 1; j++) {
    const e1 = ordered[j]!
    const e2 = ordered[j + 1]!
    // STRICTLY between, which is what assigns each hidden segment to exactly one
    // junction: a fetched segment sits at exactly its own clip, so no window
    // claims one of those.
    const hidden = hiddenInRead.filter(
      s => s.clip > clipAt(e1) && s.clip < clipAt(e2),
    )
    out.push({
      e1,
      e2,
      isSplit: true,
      hiddenSegmentsBetween: hidden.length
        ? hidden.map(s => s.segment)
        : undefined,
    })
  }
  return out
}

// The primary (non-supplementary) segment carries the read's pair orientation /
// template length, so the mate link sources its color from it. Falls back to
// the first-listed segment if no primary is on screen.
export function primaryOf<E extends MinEntry>(segs: E[]) {
  return segs.find(e => !isSupplementary(e)) ?? segs[0]!
}

// Which endpoint of a resolved MATE LINK its PAIR-LEVEL fields (orientation,
// template length) are read off. Geometry always comes from the two segments
// actually drawn; these two do not, because they describe the fragment rather
// than the segment, and a supplementary's own record answers them differently.
//
// `pair_orientation` is derived (by `@gmod/bam` and `@gmod/cram`) from the
// record's own reverse bit, position and length, so a supplementary that
// flipped strand at the split junction — or that simply sits on the other side
// of its mate — computes a different orientation from its primary, while the
// two PRIMARIES of a pair agree outside the edges ADR-229 accepts. Preferring a
// primary is therefore a no-op whenever both are on screen, which is the
// overwhelming majority, and only bites in the case it exists for: a mate whose
// primary is off-screen, so `primaryOf` above handed the resolver its
// supplementary segment instead.
//
// The read FILLS follow the same rule in chain mode, where `attachChainFields`
// gives a supplementary its chain primary's `readPairOrientations` entry. The
// arc band reads the fetched array, which carries no such correction, and the
// connector mark the laid-out one, which carries it in chain mode alone — so the
// resolver applies the rule itself, or the same reads at the same locus would
// color differently depending on a layout setting.
//
// Lives here, beside the resolver that chose the two entries, because the arc
// band and the connector mark each need it and a second copy is how the two came
// to disagree in the first place.
export function pairFieldEntry<E extends MinEntry>(e1: E, e2: E) {
  return isSupplementary(e1) && !isSupplementary(e2) ? e2 : e1
}

export interface ClassifiedConnection extends ConnectionEndpoints {
  kind: ConnectionKind
}

/**
 * What a connection is, in the one vocabulary the pileup's connectors and the
 * breakpoint split view share. A split junction is classified from its two
 * segments' strands on any pair of chromosomes: the read crossed that
 * junction, and the strand relation is the breakend's orientation class. A
 * mate link is inter-chromosomal ahead of any orientation, since orientation
 * and insert size describe a fragment on one chromosome; otherwise it is the
 * fragment's pair direction, read off a primary (`pairFieldEntry`).
 */
export function classifyConnection<E extends MinEntry>(
  c: ReadConnection<E>,
): ClassifiedConnection {
  const ends = connectionEndpoints(c)
  if (c.isSplit) {
    const kind = splitJunctionKind(ends.s1, ends.s2)
    return {
      ...ends,
      kind:
        kind === 'inversion'
          ? 'splitInverted'
          : kind === 'deletion'
            ? 'splitSameStrand'
            : 'readPair',
    }
  }
  const src = pairFieldEntry(c.e1, c.e2)
  const dir = pairDirectionOfNum(src.data.readPairOrientations[src.readIdx]!)
  return {
    ...ends,
    kind: interchromOf(src) ? 'interchrom' : dir ? `pair${dir}` : 'readPair',
  }
}

/**
 * A connection that is not the ordinary pair or the co-linear split, which
 * both views draw as a dipping curve rather than a straight line.
 */
export function isAbnormalConnection(kind: ConnectionKind) {
  return (
    kind === 'pairRL' ||
    kind === 'pairRR' ||
    kind === 'pairLL' ||
    kind === 'splitInverted' ||
    kind === 'interchrom'
  )
}

// The same physical read overlapping two displayedRegions (e.g. spanning
// collapsed-intron exons) is returned by each region's fetch, arriving as
// duplicate entries sharing a read key (the record id, stable across fetches).
// Collapse them, else the copies look like a 2-segment split read and
// splitJunctions fabricates a self-junction. Genuine split segments and mates
// are distinct records with distinct keys, so they survive.
function dedupeByReadId<E extends MinEntry>(entries: E[]) {
  const byId = new Map<ReadKey, E>()
  for (const e of entries) {
    const id = readKeyOfEntry(e)
    if (!byId.has(id)) {
      byId.set(id, e)
    }
  }
  return [...byId.values()]
}

// Dedup a QNAME group by readId, drop the alignments that never take part in a
// connection, then split the survivors into first/second-in-pair sub-reads.
//   - filter: secondary alignments are alternate mappings, not split segments,
//     so they never chain. Mate-unmapped reads are NOT filtered here: an
//     unmapped mate has no position and is never fetched alongside this read, so
//     the only same-name members are this read's own primary + supplementary
//     segments — dropping them would delete a legitimate split junction, and the
//     both-sides-present guard in resolveReadGroup already blocks a dangling
//     mate link when the second mate is absent.
//   - partition: everything lands in `first` when the group is unpaired.
// Used only by resolveReadGroup below, which both the mate-link resolver and the
// arc path's SA-augmented chaining route through, so both agree on which
// segments belong to which mate. It is also the ONLY answer to "are both mates
// on screen?" — an entry count can't tell two mates from one mate's two split
// segments.
function partitionReadGroup<E extends MinEntry>(entries: E[]) {
  const filtered = dedupeByReadId(entries).filter(e => !isSecondary(e))
  const hasPaired = filtered.some(isPaired)
  const first: E[] = []
  const second: E[] = []
  for (const e of filtered) {
    if (!hasPaired || isFirstInPair(e)) {
      first.push(e)
    } else {
      second.push(e)
    }
  }
  return { first, second, hasPaired }
}

// The shape every connection renderer shares: chain each mate's own segments in
// read order (`chainMate`), then link the two mates' primaries (`mateLink`) when
// both mates are present, or hand the one present mate to `loneMateLink` when
// only one is. Generic over the produced element `T` so the connector mark
// (ReadConnection) and the coverage arcs (PendingArc) route through one skeleton
// and can't drift on which segments join. Each caller supplies its own per-mate
// chainer: the bezier path chains only the on-screen segments
// (`splitJunctions`), the arc path additionally walks off-screen SA segments.
//
// `loneMateLink` defaults to emitting nothing, which is what a renderer drawing
// between two on-screen reads has to do — it has no second endpoint. The arc
// path overrides it because RNEXT/PNEXT locate the absent mate, so it CAN draw
// that link. Routing it through here rather than through an entry-count branch
// at the call site is what keeps the link from vanishing when the read happens
// to have a second on-screen segment of its own (a split read): counting raw
// entries can't tell "both mates present" from "one mate, two segments".
export function resolveReadGroup<E extends MinEntry, T>(
  entries: E[],
  {
    chainMate,
    mateLink,
    loneMateLink = () => [],
  }: {
    chainMate: (segs: E[]) => T[]
    mateLink: (primary1: E, primary2: E) => T[]
    loneMateLink?: (primary: E) => T[]
  },
): T[] {
  const { first, second, hasPaired } = partitionReadGroup(entries)
  // Accumulated INTO the first chainer's return value, so `chainMate` must hand
  // back an array it does not keep — all three callers build a fresh one per
  // call. Written this way rather than as a copy because this runs once per
  // QNAME group at depth; the cost of the contract is this comment.
  const out = chainMate(first)
  if (hasPaired) {
    out.push(...chainMate(second))
    if (first.length > 0 && second.length > 0) {
      out.push(...mateLink(primaryOf(first), primaryOf(second)))
    } else {
      // `hasPaired` guarantees a survivor, so exactly one side is populated.
      // Only its PRIMARY can stand for the pair: a supplementary's RNEXT names
      // the mate of the whole fragment, which is joined to the primary, not to
      // this piece, and its own junction already draws through the SA chain.
      const primary = (first.length > 0 ? first : second).find(
        e => !isSupplementary(e),
      )
      out.push(...(primary ? loneMateLink(primary) : []))
    }
  }
  return out
}

// Resolve a QNAME group (≥2 on-screen alignments sharing a read name) into the
// connections to draw, unifying paired and split-read semantics: each mate's
// on-screen split junctions (in read order) plus one mate link between the two
// mates' primaries. A paired read that is itself SA-split therefore gets both
// its within-read junctions and the mate link; an unpaired long read is a single
// sub-read whose consecutive segments are split junctions. Secondary alignments
// are dropped upstream; supplementary alignments are kept — they are the split
// segments.
//
// Pass `canonicalRefName` to have each junction report the read's own segments
// that this view never fetched (`hiddenSegmentsBetween`); omit it and the SA
// walk is skipped.
export function readGroupConnections<E extends MinEntry>(
  entries: E[],
  canonicalRefName?: CanonicalRefName,
): ReadConnection<E>[] {
  return resolveReadGroup(entries, {
    chainMate: segs => splitJunctions(segs, canonicalRefName),
    mateLink: (e1, e2) => [{ e1, e2, isSplit: false }],
  })
}
