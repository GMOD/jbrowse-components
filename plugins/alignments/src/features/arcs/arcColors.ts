import { PAIR_DIRECTION_NUM, splitJunctionKind } from '@jbrowse/alignments-core'
import { SV_INDEL_MIN_BP } from '@jbrowse/cigar-utils'

import { ARC_SLOT_CATEGORY } from '../../shaders/palettes.ts'
import { pairCategory } from '../../shared/pairCategory.ts'

import type { InsertSizeBand } from '../../shared/insertSizeStats.ts'
import type { ComputedArc, PendingArc, SplitPendingArc } from './arcTypes.ts'

// Which color slot an arc paints in, and the paint order that follows from it.
// Split from `compute.ts`: classification is a pure function of a connection's
// own fields, so it has no share in the chain building, clustering or region
// partitioning the rest of the pass does.

// A pair is concordant FR (the modal, "normal" insert) when its tlen sits
// inside the insert-size stats band AND it is LR orientation. Read cloud drops
// these to surface SV signals (mirrors samplot.py's --max_depth 1 default).
//
// TLEN 0 — SAM's "information unavailable" encoding — is never concordant, the
// same guard `classifyInsertSize` applies for the same reason. `stats.lower` is
// `max(0, center - spread)`, so a noisy library floors it at 0 and an unset TLEN
// then satisfies `0 >= lower`: the pair reads as textbook-concordant on no
// evidence at all and is dropped. That made the cloud's contents depend on
// whether the fetched set's MAD happened to reach zero, and it discarded exactly
// the records `computeArcShape` re-plots at their breakpoint gap for being
// untrustworthy here.
export function isConcordantFRPair(
  pairOrientationNum: number | undefined,
  tlen: number | undefined,
  stats: InsertSizeBand | undefined,
) {
  if (
    pairOrientationNum !== PAIR_DIRECTION_NUM.LR ||
    tlen === undefined ||
    stats === undefined
  ) {
    return false
  }
  const abs = Math.abs(tlen)
  return abs > 0 && abs >= stats.lower && abs <= stats.upper
}

// Color-slot indices into the arc palette (`ARC_SLOT_CATEGORY`), by the
// meaning each slot holds there.
export const ARC_COLOR_DEFAULT = ARC_SLOT_CATEGORY.indexOf('normalInsert')
export const ARC_COLOR_LONG_INSERT = ARC_SLOT_CATEGORY.indexOf('longInsert')
export const ARC_COLOR_SHORT_INSERT = ARC_SLOT_CATEGORY.indexOf('shortInsert')
// The only color an interchromosomal arc or tick takes: insert size and
// pair orientation mean nothing across two references.
export const ARC_COLOR_INTERCHROM = ARC_SLOT_CATEGORY.indexOf('interchrom')
// A split-read junction, by which way the read extends from its two feet —
// see `arcSplitCategory.ts`.
export const ARC_COLOR_SPLIT_FORWARD = ARC_SLOT_CATEGORY.indexOf('splitForward')
export const ARC_COLOR_SPLIT_BACK = ARC_SLOT_CATEGORY.indexOf('splitBack')
export const ARC_COLOR_SPLIT_INV_LL = ARC_SLOT_CATEGORY.indexOf('splitInvLL')
export const ARC_COLOR_SPLIT_INV_RR = ARC_SLOT_CATEGORY.indexOf('splitInvRR')
export const ARC_COLOR_SPLIT_INSERTION =
  ARC_SLOT_CATEGORY.indexOf('splitInsertion')
// A read's path between two pieces in view through pieces out of view.
export const ARC_COLOR_THROUGH_HIDDEN =
  ARC_SLOT_CATEGORY.indexOf('splitThroughHidden')

// Paint rank of an arc color slot: 0 for the baseline "nothing to see here"
// slot, 1 for every slot that says something. Array order is paint order and
// the strokes are opaque, so this is the coarsest key of `resolveArcs`' sort —
// every categorized arc lands over every uncategorized one.
//
// A deep short-read pileup is overwhelmingly concordant pairs, and they all
// paint ARC_COLOR_DEFAULT. On HG002 300x the ratio is about 50:1 even after the
// insert-size band was floored to the event scale, so the handful of arcs
// carrying a category were being punched through by grey arcs fetched later —
// support-ascending order is arbitrary with respect to whether an arc means
// anything. The signal is what the band is drawn for, and it has to survive the
// noise crossing it.
//
// Deliberately binary rather than a per-slot priority list: the distinction
// that matters is categorized vs not, and ranking the categories against each
// other would be asserting that a short insert outranks an inversion, which
// nothing here knows. Within a rank, `support` still orders them.
export function arcPaintRank(colorType: number) {
  return colorType === ARC_COLOR_DEFAULT ? 0 : 1
}

// CATEGORY FIRST, then DESCENDING SUPPORT, because array order is paint order and
// the strokes are opaque: the last arc drawn over a shared pixel is the one that
// keeps it. THE order for both halves of the feed — the per-region arrays here
// and the cross-region arcs.
//
// `arcPaintRank` is the coarse key — every arc that says something paints over
// every arc that does not; see it for why a deep pileup needs that. Within a
// rank the thickest stroke (`arcStrokeScale`) paints first, so a thinner arc
// over it leaves its edges showing, where heaviest-last hid the thinner one
// whole. Every SV-scale dome clamps to the band's reach, so a deletion's split
// join, its reads coalesced into one thick arc, and its scattered long-insert
// pairs share one apex line; painted last, the split covered every pair.
//
// TOTAL, tie-broken on the dedup key, because "the reads' order they arrived in"
// — which is what a merely stable sort leaves equal-support arcs in — is not the
// same order twice. Reads reach `pendingArcs` as their fetches complete, so on a
// loaded machine a different interleaving produces a different paint order among
// equal-support arcs, and paint order is what decides the color of every pixel
// where two of them cross.
//
// It surfaced as an intermittently failing image snapshot: AlignmentArcs'
// out-of-view-pairing frame came back 4.9% different, with the whole difference
// inside the arc band and the reads and coverage below it pixel-identical — the
// data was the same, only the order it was painted in had changed. `key` is what
// arcs are deduped by, so no two share it and this is a strict weak ordering;
// which arc wins a tie does not matter, only that the same one wins it every
// time.
export function arcPaintOrder(a: ComputedArc, b: ComputedArc) {
  return (
    arcPaintRank(a.colorType) - arcPaintRank(b.colorType) ||
    b.support - a.support ||
    (a.key < b.key ? -1 : 1)
  )
}

// A split junction's slot. Its two feet are the earlier piece's read-trailing
// edge (`bp1`) and the later piece's read-leading edge (`bp2`); an unknown
// strand keeps the default slot.
function splitJunctionColor(arc: SplitPendingArc) {
  return splitJunctionKind(arc.p1Strand, arc.p2Strand) === undefined
    ? ARC_COLOR_DEFAULT
    : splitJunctionSlot(
        arc.p1Strand,
        arc.p1Bp,
        arc.p2Strand,
        arc.p2Bp,
        arc.readGap,
      )
}

/**
 * Whether a same-strand junction is an insertion: the read comes back where
 * it left (`refGap`, the reference it skips in its own direction, 0), or reads
 * an SV-size stretch (`readGap`) between pieces that overlap or miss by at
 * most half of it, as a target-site duplication or flank homology leaves them.
 */
export function isSplitInsertion(refGap: number, readGap: number) {
  return (
    refGap === 0 ||
    (readGap >= SV_INDEL_MIN_BP && 2 * Math.abs(refGap) <= readGap)
  )
}

/**
 * A split junction's slot, from its feet in read order (`s1`/`bp1` the
 * earlier piece's strand and read-trailing edge, `s2`/`bp2` the later's and
 * read-leading edge) and the read bases between the two pieces. An inversion
 * is classed by which way the read extends from its lower foot, the left-
 * extending foot the lower one where both share a base; a same-strand
 * junction by `isSplitInsertion`, then by whether the read skips reference
 * (deletion-type) or steps back (duplication-type).
 */
export function splitJunctionSlot(
  s1: number,
  bp1: number,
  s2: number,
  bp2: number,
  readGap: number,
) {
  const lowerDir = bp1 < bp2 || (bp1 === bp2 && s1 === 1) ? -s1 : s2
  const refGap = (bp2 - bp1) * s1
  return s1 !== s2
    ? lowerDir === -1
      ? ARC_COLOR_SPLIT_INV_LL
      : ARC_COLOR_SPLIT_INV_RR
    : isSplitInsertion(refGap, readGap)
      ? ARC_COLOR_SPLIT_INSERTION
      : refGap > 0
        ? ARC_COLOR_SPLIT_FORWARD
        : ARC_COLOR_SPLIT_BACK
}

/** The slot a mate link paints. */
export function pairColorType(
  pairOrientationNum: number,
  tlen: number,
  stats: InsertSizeBand | undefined,
) {
  return (
    ARC_SLOT_OF_CATEGORY.get(pairCategory(pairOrientationNum, tlen, stats)) ??
    ARC_COLOR_DEFAULT
  )
}

// The palette slot a pair category paints in.
const ARC_SLOT_OF_CATEGORY = new Map<string, number>(
  ARC_SLOT_CATEGORY.map((category, slot) => [category, slot]),
)

// Same-chromosome color classifier (interchromosomal ticks are colored
// separately, always COLOR_INTERCHROM). Read cloud shares this so its
// flat lines color the same as arcs — red/green/teal/navy by insert size +
// orientation.
// Exported for `arcReadColorParity.test.ts`, which holds this against
// `readColorCategory`.
export function getArcColorType(arc: PendingArc) {
  // A split-read junction carries no pair semantics (no template length, no
  // pair orientation), so it paints its own junction class, whether or not
  // its read is paired: a paired read that is itself SA-split shows its
  // inversion junctions. Only a paired read group links mates, so every arc
  // past this is a pair's.
  if (arc.isSplit) {
    return arc.skippedPieces
      ? ARC_COLOR_THROUGH_HIDDEN
      : splitJunctionColor(arc)
  }
  // TLEN, and only TLEN, through the function `readColorCategory` classifies
  // with, so an arc and the reads under it cannot key the same pair two
  // different ways. This used to override the TLEN class with the pair's drawn
  // SPAN, which the read fills never had: `classifyInsertSize` sorts TLEN 0
  // into `normal`, so those arcs went red over reads that stayed grey, and the
  // span's outlier cut ran over the arcs IN VIEW, so an arc's color changed
  // as you panned.
  return arc.interchrom
    ? ARC_COLOR_INTERCHROM
    : pairColorType(arc.pairOrientationNum, arc.tlen, arc.stats)
}

/** A color type's palette slot, the last slot for one past the palette. */
export function arcColorSlot(colorType: number) {
  return Math.min(colorType, ARC_SLOT_CATEGORY.length - 1)
}
