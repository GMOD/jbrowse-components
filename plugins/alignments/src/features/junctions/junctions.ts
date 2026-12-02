// The junction set behind junction arcs, and which sub-band each junction lands
// in. Both questions are answered here, in genomic bp, from the worker's
// `rpcDataMap` alone:
//
//   - the LAYOUT asks whether a lane needs the junctions strip reserved
//     (`junctionsStripKeysByGroup` -> non-empty set), and must not depend on
//     pan/zoom or the pileup would re-lay-out on every frame;
//   - the OVERLAY/EXPORT asks which side to draw each arc on
//     (`projectJunctionArcs`, which looks its arcs up in the same set).
//
// They used to be two separate O(n^2) crossing passes — a genomic one over every
// loaded region for the layout, a screen-space one over the visible ones for the
// geometry — that were only *argued* to agree ("it only ever over-reserves").
// Nothing enforced it, and under-reservation is the bad direction: the down
// sub-band draws only in a strip the layout reserved, so an arc sent down in a
// lane that reserved none drew nowhere. One decision, read by both, cannot
// disagree with itself.
//
// Genomic bp rather than screen px is also the more stable answer: interleaving
// survives any monotonic projection, so within a region it matches what a
// screen-space assignment would decide, and it doesn't flip an arc between bands
// as regions scroll in and out of view.

import { adapterRefName, adapterRefNameText } from '@jbrowse/core/util'
import { passesFloor } from '@jbrowse/core/util/fieldPredicate'

import { passesCategory } from '../../shared/readCategoryFilters.ts'
import {
  junctionClass,
  junctionKindOf,
  junctionSource,
  kindFootDirections,
  splitClassOf,
} from './junctionClass.ts'
import {
  classifyEncodedSpliceMotif,
  DINUCLEOTIDE_UNKNOWN,
  isNonCanonicalSpliceMotif,
  spliceMotifStrand,
} from './motif.ts'

import type { WorkerPileupData } from '../../RenderAlignmentDataRPC/types.ts'
import type { JunctionFilter } from '../../shared/types.ts'
import type { CanonicalRefName } from '../arcs/arcTypes.ts'
import type { JunctionKind, JunctionSplitClass } from './junctionClass.ts'

// Junction placement, owned here because it selects the assignment algorithm
// below (the display imports it via constants.ts): 'overlay' draws every arc
// over the coverage band, 'above' in a reserved strip above it, 'below' in the
// reserved strip below it, 'auto' splits each junction to minimize crossings.
export const JUNCTIONS_PLACEMENTS = [
  'overlay',
  'above',
  'below',
  'auto',
] as const
export type JunctionsPlacement = (typeof JUNCTIONS_PLACEMENTS)[number]

// A junction's identity, and the ONE spelling of it. The layout's side
// assignment and the geometry's cross-region merge both key on this, so a
// mismatch between them is not expressible. refName is part of the key because
// two chromosomes on screen at once (a fusion view) share nothing but a bp
// number line — without it, chr1:10k-50k and chr2:30k-70k read as one junction's
// worth of interleaving and reserved a strip no arc was ever bound for. A
// junction other than a splice keys its kind too, so junctions of two kinds
// over one span stay two junctions, and a join between two references keys
// its end's refName and the way each foot runs, which no kind names there.
export function junctionKey(
  j: Pick<MergedJunction, 'refName' | 'start' | 'end'> &
    Partial<Pick<MergedJunction, 'kind' | 'endRefName' | 'feet'>>,
) {
  const { refName, start, end, kind = 'splice', endRefName = refName } = j
  return kind === 'splice'
    ? `${refName}:${start}:${end}`
    : endRefName === refName
      ? `${refName}:${start}:${end}:${kind}`
      : `${refName}:${start}:${endRefName}:${end}:${kind}:${j.feet?.join(':')}`
}

// One junction, merged across every region that re-emitted it.
export interface MergedJunction {
  key: string
  refName: string
  start: number
  /** The reference `end` lies on: `refName`, unless a split read joins two. */
  endRefName: string
  end: number
  /**
   * The way the breakend feet at `start` and `end` run along the genome, over
   * the arm the junction keeps: 1 forward, -1 back, 0 for a junction that
   * draws none (`kindFootDirections`, or a join's reads between references).
   */
  feet: readonly [number, number]
  count: number
  strand: number
  motif: number
  kind: JunctionKind
  /** `kind`'s split class, undefined for a junction no split read made. */
  split: JunctionSplitClass | undefined
  /**
   * A split junction's reads over the deepest coverage at its feet in any
   * region holding one, undefined for any other junction or with no foot
   * held.
   */
  splitFraction: number | undefined
}

// The same junction mid-merge, before the two motif halves are a motif and the
// strand votes are a strand. Neither can be settled per region: see
// `computeJunctions`.
interface JunctionAccumulator {
  key: string
  refName: string
  start: number
  endRefName: string
  end: number
  feet: readonly [number, number]
  count: number
  fwd: number
  rev: number
  donor: number
  acceptor: number
  depth: number
  kind: JunctionKind
}

// Which strand tints a junction whose reads disagree. Only tagged reads vote:
// `unknown` is "no strand tag", i.e. an abstention, not a third competing
// strand — 3 forward-tagged + 3 untagged reads is a forward junction, not an
// ambiguous one. A junction with no votes at all (fwd === rev === 0) falls back
// to the strand its splice motif implies, which is what an aligner's XS tag was
// derived from anyway; contradictory votes (fwd === rev > 0, e.g. overlapping
// antisense genes) are genuinely ambiguous and stay 0.
//
// The result is a plain +1/-1/0 strand — the same vocabulary as
// `getEffectiveStrand`, `JunctionArc.strand`, the tooltip, and the detail widget.
function junctionStrand(fwd: number, rev: number, motif: number) {
  return fwd > rev
    ? 1
    : rev > fwd
      ? -1
      : fwd === 0
        ? spliceMotifStrand(motif)
        : 0
}

// The junctions slice of a worker result. Narrowed to what the merge reads so the
// tests (and `groupedDataMaps`, which walks `GroupedAlignmentsResult`) don't
// have to build a whole WorkerPileupData.
export type JunctionFields = Pick<
  WorkerPileupData,
  | 'junctionX1'
  | 'junctionX2'
  | 'junctionCounts'
  | 'junctionFwd'
  | 'junctionRev'
  | 'junctionDonors'
  | 'junctionAcceptors'
  | 'junctionSplitClass'
  | 'junctionDepths'
  | 'junctionPartnerIndices'
  | 'junctionPartnerRefNames'
  | 'junctionPartnerFeet'
>

export interface RegionJunctions {
  refName: string
  data: JunctionFields
}

// Bucket the per-region worker output into one entry per junction, dropping
// anything under the score floor.
//
// The duplication being collapsed: the per-region worker re-emits a junction in
// EVERY region its supporting reads reach, because an overlap query matches a
// read's full reference span, which by definition covers the skip gap. So an
// exon-skipping junction turns up in the exons it jumps over too, and collapsed
// introns (one refName -> many displayedRegions) hit this on every gene.
//
// Counts are NOT guaranteed equal, so the merge keeps the max rather than the
// first: a region spanning the junction sees every read carrying it, but one
// merely abutting an end sees only the reads whose alignment reaches into it — a
// strict subset. Every region's count is a lower bound, so the largest is the
// best available estimate, and the heavier copy wins the strand tint with it.
//
// Callers pass different region sets on purpose: the layout merges every LOADED
// region (it must not depend on pan), the geometry merges the VISIBLE ones (a
// junction only an off-screen region reported shouldn't draw at all). A depth
// share can fail on the loaded set and pass on a visible subset, which lacks
// the deeper foot, so the geometry draws only a junction the loaded merge
// passes, at its share (`junctionSections`): every drawn junction is one the
// layout also saw. A join between references draws the loaded merge's
// junction itself wherever a region on screen holds a foot, since its copy at
// the start may be off screen.
//
// MERGE FIRST, CLASSIFY, FILTER AFTER, and the order is the whole reason this is
// two loops. Both filters test a property of the JUNCTION and the merge is what
// resolves it: the count is the max over the copies, and each motif half is
// whichever copy managed to read it. Dropping a copy on the way in threw its
// answer away with it — a junction reported non-canonical/40 by the region whose
// sequence window covers the intron and unknown/3 by one whose window stops
// short survived, under "Hide non-canonical junctions", as a 3-read untinted
// arc. Order-independent, so neither copy arriving first made it visible.
//
// The halves merge SEPARATELY, which is what makes the motif resolvable at all
// when no single region holds both ends — the collapsed-intron layout, where
// every junction spans two displayed regions by construction, and any intron
// longer than a block's sequence window in an ordinary view.
//
// A join between two references arrives from each end's region starting at
// its own breakend, its partner's refName as the SA tag spells it. Named
// through `canonicalRefName` and put in one order, the end on the lesser
// refName first, the two copies are one junction, filed by `joins`: counted
// from the copies at its start, and the deepest foot read at either end.
function accumulateJunctions(
  regions: readonly RegionJunctions[],
  canonicalRefName: CanonicalRefName,
  joins: JoinEnds,
) {
  const out = new Map<string, JunctionAccumulator>()
  for (const { refName: regionRefName, data } of regions) {
    const {
      junctionX1,
      junctionCounts,
      junctionFwd,
      junctionRev,
      junctionDonors,
      junctionAcceptors,
      junctionSplitClass,
      junctionDepths,
      junctionPartnerIndices,
    } = data
    const partnerOf = new Map(
      Array.from(junctionPartnerIndices, (index, k) => [index, k]),
    )
    for (let i = 0; i < junctionX1.length; i++) {
      const kind = junctionKindOf(junctionSplitClass[i]!)
      const ends = copyEnds(
        regionRefName,
        data,
        i,
        partnerOf.get(i),
        kind,
        canonicalRefName,
      )
      const key = junctionKey({ ...ends, kind })
      if (ends.refName === regionRefName || !joins.started.has(key)) {
        const count = junctionCounts[i]!
        const donor = junctionDonors[i]!
        const acceptor = junctionAcceptors[i]!
        const depth = Math.max(
          junctionDepths[i]!,
          joins.endDepths.get(key) ?? 0,
        )
        const prev = out.get(key)
        if (prev === undefined) {
          out.set(key, {
            key,
            ...ends,
            count,
            fwd: junctionFwd[i]!,
            rev: junctionRev[i]!,
            donor,
            acceptor,
            depth,
            kind,
          })
        } else {
          // A dinucleotide is a property of the coordinate, so every copy that
          // read it agrees; a copy whose end fell outside its region's sequence
          // reports unknown, and any other copy's answer fills that end in.
          if (prev.donor === DINUCLEOTIDE_UNKNOWN) {
            prev.donor = donor
          }
          if (prev.acceptor === DINUCLEOTIDE_UNKNOWN) {
            prev.acceptor = acceptor
          }
          prev.depth = Math.max(prev.depth, depth)
          if (count > prev.count) {
            prev.count = count
            prev.fwd = junctionFwd[i]!
            prev.rev = junctionRev[i]!
          }
        }
      }
    }
  }
  return out
}

// Copy `i`'s ends as the merge names them: a join's (partner lane `k`) with
// the end on the lesser refName first, so a copy whose `refName` is not its
// region's came from the region holding the join's end.
function copyEnds(
  regionRefName: string,
  data: JunctionFields,
  i: number,
  k: number | undefined,
  kind: JunctionKind,
  canonicalRefName: CanonicalRefName,
) {
  return k === undefined
    ? {
        refName: regionRefName,
        start: data.junctionX1[i]!,
        endRefName: regionRefName,
        end: data.junctionX2[i]!,
        feet: kindFootDirections(kind),
      }
    : orderedEnds(
        regionRefName,
        data.junctionX1[i]!,
        data.junctionPartnerFeet[2 * k]!,
        canonicalRefName(adapterRefName(data.junctionPartnerRefNames[k]!)),
        data.junctionX2[i]!,
        data.junctionPartnerFeet[2 * k + 1]!,
      )
}

/**
 * What merging one lane's joins between references needs from every lane's,
 * hidden ones included: which joins some lane holds a copy of at their start,
 * the end on the lesser refName, and the deepest depth a copy at their end
 * read. A join is filed in the lane of its piece at the start, as a join
 * within one reference is filed in the lane of one piece, its earlier, so a
 * read whose two pieces a facet puts in two lanes draws once; a copy at the
 * end lends the floor its foot's depth, and stands in only where no lane
 * holds the start.
 */
export interface JoinEnds {
  started: ReadonlySet<string>
  endDepths: ReadonlyMap<string, number>
}

export function joinEnds(
  regions: readonly RegionJunctions[],
  canonicalRefName: CanonicalRefName = adapterRefNameText,
): JoinEnds {
  const started = new Set<string>()
  const endDepths = new Map<string, number>()
  for (const { refName: regionRefName, data } of regions) {
    data.junctionPartnerIndices.forEach((i, k) => {
      const kind = junctionKindOf(data.junctionSplitClass[i]!)
      const ends = copyEnds(regionRefName, data, i, k, kind, canonicalRefName)
      const key = junctionKey({ ...ends, kind })
      if (ends.refName === regionRefName) {
        started.add(key)
      } else {
        endDepths.set(
          key,
          Math.max(endDepths.get(key) ?? 0, data.junctionDepths[i]!),
        )
      }
    })
  }
  return { started, endDepths }
}

// What the merge drops: junctions under the read-support floor, those of a
// class `classes` or a source `sources` leaves out, and those the
// `nonCanonical` category filters, a junction's motif being non-canonical
// only where it is known to be none of GT-AG / GC-AG / AT-AC. An unread motif
// counts as canonical, so `nonCanonical: 'only'` drops it: with no sequence
// adapter every junction goes, and with one, any junction whose donor or
// acceptor lies past the fetched reference. A junction other than a splice
// reads no motif, so it is canonical here. The split-fraction floor asks
// nothing of a junction with no split fraction.
export function passesJunctionFilter(
  j: Pick<MergedJunction, 'count' | 'motif' | 'kind' | 'splitFraction'>,
  filter: JunctionFilter,
) {
  return (
    j.count >= filter.minReads &&
    (j.splitFraction === undefined ||
      filter.minSplitFraction === undefined ||
      passesFloor(j.splitFraction, filter.minSplitFraction)) &&
    admitsJunctionKind(filter, j.kind) &&
    passesCategory(isNonCanonicalSpliceMotif(j.motif), filter.nonCanonical)
  )
}

export function admitsJunctionKind(
  { classes, sources }: Pick<JunctionFilter, 'classes' | 'sources'>,
  kind: JunctionKind,
) {
  return (
    (!classes || classes.includes(junctionClass(kind))) &&
    (!sources || sources.includes(junctionSource(kind)))
  )
}

// A join's two ends, each with its foot, the end on the lesser refName first.
function orderedEnds(
  refName: string,
  start: number,
  startFoot: number,
  endRefName: string,
  end: number,
  endFoot: number,
) {
  return endRefName < refName
    ? {
        refName: endRefName,
        start: end,
        endRefName: refName,
        end: start,
        feet: [endFoot, startFoot] as const,
      }
    : { refName, start, endRefName, end, feet: [startFoot, endFoot] as const }
}

/**
 * The regions' junctions merged as `accumulateJunctions` says and filtered.
 * `canonicalRefName` names a join's partner reference, which the worker ships
 * as its SA tag spells it, and `joins` files a join between references, by
 * default as these regions alone hold it; a lane of a faceted track passes
 * every lane's.
 */
export function mergeJunctions(
  regions: readonly RegionJunctions[],
  filter: JunctionFilter,
  canonicalRefName: CanonicalRefName = adapterRefNameText,
  joins: JoinEnds = joinEnds(regions, canonicalRefName),
) {
  const out = new Map<string, MergedJunction>()
  for (const {
    key,
    refName,
    start,
    endRefName,
    end,
    feet,
    count,
    fwd,
    rev,
    donor,
    acceptor,
    depth,
    kind,
  } of accumulateJunctions(regions, canonicalRefName, joins).values()) {
    const motif = classifyEncodedSpliceMotif(donor, acceptor)
    const split = splitClassOf(kind)
    const splitFraction =
      junctionSource(kind) === 'split' && depth > 0 ? count / depth : undefined
    if (passesJunctionFilter({ count, motif, kind, splitFraction }, filter)) {
      out.set(key, {
        key,
        refName,
        start,
        endRefName,
        end,
        feet,
        count,
        strand: kind === 'splice' ? junctionStrand(fwd, rev, motif) : 0,
        motif,
        kind,
        split,
        splitFraction,
      })
    }
  }
  return out
}

// Two junctions "cross" when their spans strictly interleave (a < c < b < d) —
// not nested and not disjoint. Nested/disjoint pairs never visually collide once
// heights are span-scaled, so only crossings need pulling onto opposite sides.
// Junctions sharing an endpoint (same donor or same acceptor, common in
// alternative splicing) are nested, not crossing, so `x.start < y.start` must be
// strict — otherwise a shared-start pair gets needlessly split across bands.
function crosses(a: MergedJunction, b: MergedJunction) {
  const [x, y] = a.start <= b.start ? [a, b] : [b, a]
  return x.start < y.start && y.start < x.end && x.end < y.end
}

// How many already-placed junctions on one side this one would interleave with.
function countCrossings(placed: MergedJunction[], a: MergedJunction) {
  let n = 0
  for (const o of placed) {
    if (crosses(a, o)) {
      n++
    }
  }
  return n
}

// Greedy 2-coloring for 'auto': place each junction on the side it crosses
// least, so interleaving junctions separate above/below the coverage. Processed
// heaviest-first (ties broken by start) so when a crossing forces a split the
// higher-count junction claims the upper band and the lighter one drops.
//
// O(n^2) is fine — this runs over MERGED junctions, so the collapsed-intron case
// that re-emits one gene's junctions in each of its exon regions costs what one
// region's worth costs, not N^2 times it.
function autoDownKeys(junctions: MergedJunction[]) {
  const up: MergedJunction[] = []
  const down: MergedJunction[] = []
  const heaviestFirst = [...junctions].sort(
    (p, q) => q.count - p.count || p.start - q.start,
  )
  for (const j of heaviestFirst) {
    if (countCrossings(up, j) <= countCrossings(down, j)) {
      up.push(j)
    } else {
      down.push(j)
    }
  }
  return down
}

// Junctions within one reference bucketed by chromosome. Each refName's
// displayed regions occupy their own screen range, so junctions on different
// ones cannot visually collide and must not influence each other's side. A
// join between two references interleaves with nothing on one bp number line,
// so it takes no part and stands up.
function byRefName(junctions: Iterable<MergedJunction>) {
  const out = new Map<string, MergedJunction[]>()
  for (const j of junctions) {
    if (j.endRefName === j.refName) {
      const list = out.get(j.refName)
      if (list) {
        list.push(j)
      } else {
        out.set(j.refName, [j])
      }
    }
  }
  return out
}

const NO_STRIP_KEYS: ReadonlySet<string> = new Set()

// Which of these junctions the placement sends to the junctions strip, as a set
// of `junctionKey`s. 'overlay' sends none (and allocates nothing), 'below' and
// 'above' (the default) send all, to the strip below coverage and the one
// above it, 'auto' runs the greedy 2-coloring per chromosome. The set being
// non-empty is exactly "this lane needs the strip reserved".
export function stripJunctionKeys(
  junctions: Iterable<MergedJunction>,
  placement: JunctionsPlacement,
): ReadonlySet<string> {
  if (placement === 'overlay') {
    return NO_STRIP_KEYS
  }
  const out = new Set<string>()
  if (placement === 'below' || placement === 'above') {
    for (const j of junctions) {
      out.add(j.key)
    }
  } else {
    for (const perRef of byRefName(junctions).values()) {
      for (const j of autoDownKeys(perRef)) {
        out.add(j.key)
      }
    }
  }
  return out
}
