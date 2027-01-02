import { CIGAR_D, CIGAR_I, CIGAR_N, CIGAR_X } from '@jbrowse/cigar-utils'
import { clamp, doesIntersect2, mergeIntervals } from '@jbrowse/core/util'
import { lowerBound } from '@jbrowse/core/util/binarySearch'

import { cutAlignment } from '../mateBpAt.ts'
import { voteEvidence } from '../syntenyHysteresis.ts'
import {
  getMate,
  getMates,
  isArrayRecord,
  isNamedRecord,
} from '../syntenyMate.ts'
import { NO_OPS } from './alignmentOps.ts'
import { isCopyLane, isPieceLane, laneGenome } from './copyLane.ts'
import { forEachLaneGap, partedBy } from './laneGaps.ts'

import type { SyntenyGroupedMate } from '../syntenyMate.ts'
import type { AlignmentOpsById } from './alignmentOps.ts'
import type { AssemblyGap, LanePiece } from './laneGaps.ts'
import type { Feature } from '@jbrowse/core/util'

export type Span = readonly [number, number]

export interface FetchRegion {
  assemblyName: string
  refName: string
  start: number
  end: number
}

/**
 * The blocks as whole-base regions, one for each run of a refName's that
 * touch or overlap with no other contig's between them, which would part a
 * record's pieces on the axis
 */
export function mergeContiguousRegions(blocks: readonly FetchRegion[]) {
  const merged: FetchRegion[] = []
  for (const { assemblyName, refName, start, end } of blocks) {
    const last = merged.at(-1)
    if (
      last?.assemblyName === assemblyName &&
      last.refName === refName &&
      start <= last.end &&
      end >= last.start
    ) {
      last.start = Math.min(last.start, start)
      last.end = Math.max(last.end, end)
    } else {
      merged.push({ assemblyName, refName, start, end })
    }
  }
  return merged.map(region => ({
    ...region,
    start: Math.floor(region.start),
    end: Math.ceil(region.end),
  }))
}

export interface MultiWayPlacement {
  refName: string
  start: number
  end: number
  name?: string
  /** the source rows stating the placement, where the source keeps rows */
  rows?: readonly number[]
}

/**
 * `orientation` is the pair's strand, never the mate object's own `strand`;
 * -1 twists the ribbon.
 */
export interface MatePlacement extends MultiWayPlacement {
  orientation: number
  /** the pair's own row, which can differ from the group's `feature` */
  feature: Feature
}

/**
 * What a lane draws a group from. A group without `anchor` is a gene-table row
 * the anchor genome lacks: it joins the lanes that carry it, and the frames,
 * the vote and the holes never read it.
 */
export interface PlacedGroup {
  key: string
  anchor?: MultiWayPlacement
  mates: Map<string, MatePlacement[]>
  feature: Feature
}

export interface MultiWayGroup extends PlacedGroup {
  anchor: MultiWayPlacement
  /** contig-vote evidence: anchor bp for an alignment, 1 for a named gene */
  weight: number
}

/** make-pif --coarse's 10 kb bound, so the cut lands alike on either tier */
export const SPLIT_AT_GAP_BP = 10_000

// the fewest N that are a gap in an assembly
const ASSEMBLY_GAP_BP = 10

/**
 * At `at` two of the lane's pieces lie `bp` closer together than the anchor
 * they align to. The frame opens a hole there, so what follows sits under its
 * own anchor position in every lane alike, and the lane draws nothing in it.
 * With `to`, the lane's assembly has a gap in `at` to `to`: that stretch takes
 * no room, and `bp` is the anchor between the pieces either side.
 */
export interface LaneOpening {
  at: number
  bp: number
  to?: number
}

/**
 * What a lane's records have over lane bp `at` to `laneEnd`: a gap between two
 * pieces, `anchorBp` of anchor against `laneBp` of lane, a deletion or an
 * insertion where nothing speaks against it (`laneIndelsOf`) and else
 * `unstated`; or an inverted run holding `anchorBp` of anchor over `laneBp` of
 * lane. `anchor` is where it sits on the anchor: the stretch between the pieces
 * or inverted, or the point of an insertion.
 */
export interface LaneChange {
  at: number
  laneEnd: number
  laneBp: number
  anchorBp: number
  kind: 'deletion' | 'insertion' | 'unstated' | 'inversion'
  call?: string
  anchor: AnchorStretch
}

interface AnchorStretch {
  refName: string
  start: number
  end: number
}

/**
 * An array record over lane bp `at` to `at + laneBp`: the lane walks the
 * sequence it holds about `laneWalks` times and the anchor about
 * `anchorWalks`, over `anchorBp` of anchor, and no copy is paired with one
 */
export interface LaneRepeat {
  at: number
  laneBp: number
  anchorBp: number
  laneWalks: number
  anchorWalks: number
  anchor: AnchorStretch
}

function walksOf(feature: Feature, field: string) {
  const walks: unknown = feature.get(field)
  return typeof walks === 'number' ? walks : 0
}

const SYRI_CALLS = new Map([
  ['INV', 'inversion'],
  ['INVTR', 'inverted translocation'],
  ['INVDP', 'inverted duplication'],
])

function callOf(feature: Feature) {
  const syri: unknown = feature.get('syri')
  return typeof syri === 'string' ? SYRI_CALLS.get(syri) : undefined
}

interface LaneRun {
  orientation: number
  refName: string
  laneStart: number
  laneEnd: number
  anchorStart: number
  anchorEnd: number
  anchors: { start: number; end: number }[]
  calls: Map<string | undefined, number>
}

function addCall(calls: Map<string | undefined, number>, piece: PlacedPiece) {
  const call = callOf(piece.lane.feature)
  calls.set(
    call,
    (calls.get(call) ?? 0) + piece.anchor.end - piece.anchor.start,
  )
}

function runCall(calls: Map<string | undefined, number>) {
  const total = [...calls.values()].reduce((sum, bp) => sum + bp, 0)
  const [call, bp = 0] =
    [...calls]
      .filter(([name]) => name !== undefined)
      .toSorted((a, b) => b[1] - a[1])[0] ?? []
  return bp * 2 > total ? call : undefined
}

/**
 * A lane contig's pieces as runs of one strand, a piece nested inside a
 * longer one set aside as `forEachLaneGap` does, so a paralog hit inside a
 * segdup splits no run. An array record is no run and parts the runs either
 * side of it into separate stretches, since it pairs no copy with the anchor,
 * and so does a gap in the lane's assembly (`parted`), which says nothing of
 * which way round the sequence past it is.
 */
function laneRunsOf(sorted: readonly PlacedPiece[], parted: Parted) {
  const stretches: LaneRun[][] = [[]]
  let reach = Number.NEGATIVE_INFINITY
  for (const piece of sorted) {
    const { lane, anchor } = piece
    if (parted({ end: reach }, lane)) {
      stretches.push([])
    }
    const runs = stretches.at(-1)!
    if (lane.end > reach && isArrayRecord(lane.feature)) {
      reach = lane.end
      stretches.push([])
    } else if (lane.end > reach) {
      reach = lane.end
      const last = runs.at(-1)
      if (
        last?.orientation === lane.orientation &&
        last.refName === anchor.refName
      ) {
        last.laneEnd = Math.max(last.laneEnd, lane.end)
        last.anchorStart = Math.min(last.anchorStart, anchor.start)
        last.anchorEnd = Math.max(last.anchorEnd, anchor.end)
        last.anchors.push(anchor)
        addCall(last.calls, piece)
      } else {
        const calls = new Map<string | undefined, number>()
        addCall(calls, piece)
        runs.push({
          orientation: lane.orientation,
          refName: anchor.refName,
          laneStart: lane.start,
          laneEnd: lane.end,
          anchorStart: anchor.start,
          anchorEnd: anchor.end,
          anchors: [anchor],
          calls,
        })
      }
    }
  }
  return stretches
}

/** bp of `spans` inside `within`, each base counted once */
function coveredBp(
  spans: { start: number; end: number }[],
  within: { start: number; end: number }[],
) {
  const a = mergeIntervals(spans, 0)
  const b = mergeIntervals(within, 0)
  let bp = 0
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    const x = a[i]!
    const y = b[j]!
    bp += Math.max(0, Math.min(x.end, y.end) - Math.max(x.start, y.start))
    if (x.end < y.end) {
      i++
    } else {
      j++
    }
  }
  return bp
}

function unsharedSpanClaims() {
  const starts: number[] = []
  const ends: number[] = []
  return (spans: { start: number; end: number }[]) => {
    const own = mergeIntervals(spans, 0).filter(s => s.end > s.start)
    const free = own.every(({ start, end }) => {
      const after = lowerBound(starts, end)
      return after === 0 || ends[after - 1]! <= start
    })
    if (free) {
      for (const { start, end } of own) {
        const at = lowerBound(starts, start)
        starts.splice(at, 0, start)
        ends.splice(at, 0, end)
      }
    }
    return free
  }
}

/**
 * The runs bounding `runs[i]` as an inversion: the nearest of the other
 * strand on each side, of its refName, with its anchor span between their
 * outer ends. With `widen`, a bound moves out past the next run of the
 * other strand on whichever side the run's anchor sticks out, so long as
 * every run skipped lies between the bounds too, which lets an inversion
 * hold another nested in it.
 */
function flanksOf(runs: readonly LaneRun[], i: number, widen: boolean) {
  const run = runs[i]!
  const passable = (r: LaneRun | undefined) =>
    r?.orientation === run.orientation && r.refName === run.refName
  let a = i - 1
  let b = i + 1
  let skippedStart = Number.POSITIVE_INFINITY
  let skippedEnd = Number.NEGATIVE_INFINITY
  let flanks: { left: LaneRun; right: LaneRun } | undefined
  let searching = true
  while (searching) {
    const left = runs[a]
    const right = runs[b]
    if (
      left &&
      right &&
      left.orientation !== run.orientation &&
      right.orientation !== run.orientation &&
      left.refName === run.refName &&
      right.refName === run.refName
    ) {
      const [lo, hi] =
        left.orientation > 0
          ? [left.anchorStart, right.anchorEnd]
          : [right.anchorStart, left.anchorEnd]
      if (skippedStart < lo || skippedEnd > hi) {
        searching = false
      } else if (run.anchorStart >= lo && run.anchorEnd <= hi) {
        searching = false
        flanks = { left, right }
      } else if (widen) {
        const growLeft =
          left.orientation > 0 ? run.anchorStart < lo : run.anchorEnd > hi
        const skip = (r: LaneRun) => {
          skippedStart = Math.min(skippedStart, r.anchorStart)
          skippedEnd = Math.max(skippedEnd, r.anchorEnd)
        }
        if (growLeft) {
          do {
            skip(runs[a]!)
            a--
          } while (passable(runs[a]))
        } else {
          do {
            skip(runs[b]!)
            b++
          } while (passable(runs[b]))
        }
      } else {
        searching = false
      }
    } else {
      searching = false
    }
  }
  return flanks
}

/**
 * Inversions: a run of the other strand from its stretch's two ends, bounded
 * by runs of their strand (`flanksOf`), with its anchor span mostly outside
 * what those bounds cover, sized by the anchor it holds. A segdup-flanked
 * breakpoint (8p23.1's REPD and REPP) puts paralog hits at the flanks' inner
 * ends, which is why the test reads their outer ends. A reverse hit elsewhere
 * on the anchor, or an inverted copy of a flank, is no inversion; neither the
 * vote nor the drawn direction enters. Where a stretch's ends differ in
 * strand, a run of either strand can be one, bounded by its two neighbours
 * alone. Inversions whose runs hold a shared anchor base are one, the one
 * holding the most anchor, the earlier in the lane on a tie. A run and its
 * bounds lie in one stretch between array records and gaps in the assembly.
 */
function laneInversionsOf(sorted: readonly PlacedPiece[], parted: Parted) {
  const found: { change: LaneChange; anchors: LaneRun['anchors'] }[] = []
  for (const runs of laneRunsOf(sorted, parted)) {
    const endStrand = runs[0]?.orientation
    const endsAgree = endStrand === runs.at(-1)?.orientation
    for (let i = 1; i < runs.length - 1; i++) {
      const run = runs[i]!
      const held = coveredBp(run.anchors, run.anchors)
      const flanks =
        held >= SPLIT_AT_GAP_BP && (!endsAgree || run.orientation !== endStrand)
          ? flanksOf(runs, i, endsAgree)
          : undefined
      if (
        flanks &&
        coveredBp(
          [...flanks.left.anchors, ...flanks.right.anchors],
          run.anchors,
        ) <
          held / 2
      ) {
        const call = runCall(run.calls)
        found.push({
          change: {
            at: run.laneStart,
            laneEnd: run.laneEnd,
            laneBp: run.laneEnd - run.laneStart,
            anchorBp: held,
            kind: 'inversion',
            ...(call ? { call } : {}),
            anchor: {
              refName: run.refName,
              start: run.anchorStart,
              end: run.anchorEnd,
            },
          },
          anchors: run.anchors,
        })
      }
    }
  }
  const claims = new Map<string, ReturnType<typeof unsharedSpanClaims>>()
  const kept = new Set(
    found
      .toSorted(
        (a, b) =>
          b.change.anchorBp - a.change.anchorBp || a.change.at - b.change.at,
      )
      .filter(({ change, anchors }) => {
        const claim = claims.get(change.anchor.refName) ?? unsharedSpanClaims()
        claims.set(change.anchor.refName, claim)
        return claim(anchors)
      }),
  )
  return found.filter(f => kept.has(f)).map(f => f.change)
}

const NO_OPENINGS: readonly LaneOpening[] = []
const NO_CHANGES: readonly LaneChange[] = []
const NO_REPEATS: readonly LaneRepeat[] = []

/** a stretch of a lane's contig, in lane bp */
export interface LaneBlock {
  start: number
  end: number
}

/**
 * `min` and `max` are in the opened coordinate, the lane's bp plus every
 * opening before it, which is the lane's bp wherever it has no openings.
 */
/** lane bp, 0-based half-open */
export interface LaneSpan {
  start: number
  end: number
}

export interface RowFrame {
  refName: string
  min: number
  max: number
  flipped: boolean
  // the fitted extent before the ladder rounded it; it can fall past min/max
  fitMin: number
  fitMax: number
  alsoOn: string[]
  alsoOnMore: number
  /** other blocks of the contig the lane places a comparable share on */
  alsoAt: LaneBlock[]
  openings?: readonly LaneOpening[]
  morphFrom?: readonly { frame: RowFrame; weight: number }[]
  /** a `rows.spans` row's stretch, which all it draws is cut to */
  span?: LaneSpan
  /** the stretch of its contig drawn where the row draws others, cut to as `span` is */
  within?: LaneSpan
  /** the lane's other contigs on its row, each at the lane's scale */
  beside?: readonly RowFrame[]
}

/** a lane's frame and those of the contigs drawn beside it */
export function rowFramesOf(frame: RowFrame | undefined): readonly RowFrame[] {
  return frame ? [frame, ...(frame.beside ?? [])] : []
}

const cutOf = (frame: RowFrame) => frame.span ?? frame.within

/** An interval's start at an opening sits after the hole, all else before. */
export function openedBp(
  openings: readonly LaneOpening[],
  bp: number,
  intervalStart = false,
) {
  let out = bp
  for (const { at, bp: hole, to = at } of openings) {
    if (at < bp || (intervalStart && at === bp)) {
      out += hole - (Math.min(bp, to) - at)
    } else {
      break
    }
  }
  return out
}

/**
 * A lane point: a lane bp, and how far into the hole opening there it sits,
 * since a hole holds no lane bp of its own
 */
interface LanePoint {
  bp: number
  inHole: number
}

/** The lane point at an opened coordinate. */
export function lanePointOfOpened(
  openings: readonly LaneOpening[],
  at: number,
): LanePoint {
  let shift = 0
  for (const { at: from, bp: hole, to = from } of openings) {
    if (at <= from + shift) {
      break
    }
    if (at <= from + shift + hole) {
      return { bp: from, inHole: at - from - shift }
    }
    shift += hole - (to - from)
  }
  return { bp: at - shift, inHole: 0 }
}

/** The lane bp at an opened coordinate; inside a hole, the hole's own `at`. */
export function laneBpOfOpened(openings: readonly LaneOpening[], at: number) {
  return lanePointOfOpened(openings, at).bp
}

/** `lanePointOfOpened`'s inverse, held to the hole at `bp`, or none. */
export function openedOfLanePoint(
  openings: readonly LaneOpening[],
  { bp, inHole }: LanePoint,
) {
  const hole = inHole > 0 ? openings.find(o => o.at === bp) : undefined
  return openedBp(openings, bp) + (hole ? Math.min(inHole, hole.bp) : 0)
}

export function frameOpenings(frame: RowFrame) {
  return frame.openings ?? NO_OPENINGS
}

function oneRecord(left: MatePlacement, right: MatePlacement) {
  const record: unknown = left.feature.get('recordId')
  return record !== undefined && record === right.feature.get('recordId')
}

// Between two fetch windows lies anchor the fetch never read
function oneWindow(left: MatePlacement, right: MatePlacement) {
  return left.feature.get('clipWindow') === right.feature.get('clipWindow')
}

const isShortPiece = ({ lane }: PlacedPiece) =>
  lane.end - lane.start < SPLIT_AT_GAP_BP

const placingLane = (lane: string) =>
  isPieceLane(lane) ? laneGenome(lane) : lane

/**
 * Whether a lane places any of the anchor strictly between `lo` and `hi`,
 * from every group's anchor sorted by start with a running reach, so a query
 * is one binary search; a piece lane asks of its whole haplotype
 */
function placedAnchorOf(groups: MultiWayGroup[]) {
  const byKey = new Map<string, MultiWayPlacement[]>()
  for (const group of groups) {
    for (const assemblyName of group.mates.keys()) {
      const key = `${placingLane(assemblyName)}\u0000${group.anchor.refName}`
      let list = byKey.get(key)
      if (!list) {
        list = []
        byKey.set(key, list)
      }
      list.push(group.anchor)
    }
  }
  const index = new Map<string, { starts: number[]; reach: number[] }>()
  for (const [key, anchors] of byKey) {
    anchors.sort((a, b) => a.start - b.start)
    let reach = Number.NEGATIVE_INFINITY
    index.set(key, {
      starts: anchors.map(a => a.start),
      reach: anchors.map(a => (reach = Math.max(reach, a.end))),
    })
  }
  return (assemblyName: string, refName: string, lo: number, hi: number) => {
    const entry = index.get(`${placingLane(assemblyName)}\u0000${refName}`)
    if (!entry) {
      return false
    }
    const below = lowerBound(entry.starts, hi)
    return below > 0 && entry.reach[below - 1]! > lo
  }
}

type PlacedPiece = { lane: MatePlacement; anchor: MultiWayPlacement }

type Parted = ReturnType<typeof partedBy>

/**
 * lane bp `start` to `end` between two pieces of the drawn strand with a gap in
 * the assembly between them, which lie `anchorBp` apart on the anchor
 */
interface GapCrossing {
  start: number
  end: number
  anchorBp: number
}

/** the stretches of `start`..`end` that `spans` leave uncovered */
function uncoveredSpans(
  spans: { start: number; end: number }[],
  start: number,
  end: number,
) {
  const out: { start: number; end: number }[] = []
  let from = start
  for (const span of mergeIntervals(spans, 0)) {
    if (span.start > from && from < end) {
      out.push({ start: from, end: Math.min(span.start, end) })
    }
    from = Math.max(from, span.end)
  }
  return from < end ? [...out, { start: from, end }] : out
}

/**
 * Each gap between two consecutive pieces of one contig read on `orientation`,
 * the strand the lane is drawn on, in one fetch window. Pieces of the other
 * strand never bound a gap. A gap holding none of their lane bases is listed
 * with its anchor bp and its lane bp once either reaches SPLIT_AT_GAP_BP; one
 * holding some is not, since the records pair no stretch across a breakpoint,
 * nor is one whose pieces overlap on the lane, nor one whose anchor the lane's
 * haplotype places elsewhere. It can be a deletion or an insertion between two
 * pieces that are no stray hits (`isShortPiece`) where the other side has fewer
 * bases than a gap in an assembly, and none between two records, as an aligner
 * cuts one at a long jump.
 *
 * An opening is the anchor bp between the two pieces less the lane bp between
 * them, so each piece of the drawn strand sits under its own anchor stretch.
 * Two records meeting where the anchor between them went elsewhere are a
 * rearrangement's breakpoint and open nothing. Between two fetch windows lies
 * anchor the fetch never read, which opens and lists nothing. A right piece
 * stepping back to anchor a piece before it holds lists nothing: whether the
 * lane bp between them is a copy or sequence placed past the fetch the records
 * cannot say. A gap's anchor side starts past the anchor that the drawn pieces
 * before it reached, from its left piece back through each whose anchor the
 * next one starts inside, read on the drawn strand, so a copy leaves the gap
 * and the opening after it as the lane without the copy has them. Named records
 * are genes, whose spacing says nothing. An array
 * record bounds gaps as a piece of the drawn strand does, and a gap it bounds
 * opens and states nothing, since its anchor stretch is only where its copies
 * lie. So does one across a gap in the assembly (`assemblyGapOpenings`).
 */
function laneGapsOf(
  list: readonly PlacedPiece[],
  orientation: number,
  placedElsewhere: (refName: string, lo: number, hi: number) => boolean,
  parted: Parted,
) {
  const arrayPiece = (p: PlacedPiece) => isArrayRecord(p.lane.feature)
  const drawn = list.filter(
    p => arrayPiece(p) || p.lane.orientation === orientation,
  )
  const turned = list.filter(
    p => !arrayPiece(p) && p.lane.orientation !== orientation,
  )
  const openings: LaneOpening[] = []
  const gaps: LaneChange[] = []
  const acrossGaps: GapCrossing[] = []
  const startsWithin = (
    anchor: LanePiece['anchor'],
    held: LanePiece['anchor'],
  ) =>
    anchor.refName === held.refName &&
    (orientation < 0
      ? anchor.end <= held.end && anchor.end >= held.start
      : anchor.start >= held.start && anchor.start <= held.end)
  let reached = { refName: '', start: 0, end: 0 }
  let entered = 0
  let pending: PlacedPiece[] = []
  forEachLaneGap(drawn, (left, right, laneGap, anchorGap) => {
    const { anchor } = left
    reached = arrayPiece(left)
      ? reached
      : startsWithin(anchor, reached)
        ? {
            refName: anchor.refName,
            start: Math.min(reached.start, anchor.start),
            end: Math.max(reached.end, anchor.end),
          }
        : anchor
    const [lo, hi] =
      orientation < 0
        ? [right.anchor.end, Math.max(right.anchor.end, reached.start)]
        : [Math.min(right.anchor.start, reached.end), right.anchor.start]
    while (
      entered < turned.length &&
      turned[entered]!.lane.start < right.lane.start
    ) {
      pending.push(turned[entered]!)
      entered++
    }
    pending = pending.filter(p => p.lane.end > left.lane.end)
    const inGap = pending.filter(p => p.anchor.refName === left.anchor.refName)
    const holdsTurned = inGap.some(
      p =>
        Math.min(p.lane.end, right.lane.start) >
        Math.max(p.lane.start, left.lane.end),
    )
    const elsewhere = uncoveredSpans(
      inGap.map(p => p.anchor),
      lo,
      hi,
    ).some(rest => placedElsewhere(left.anchor.refName, rest.start, rest.end))
    const paired =
      anchorGap !== undefined && !arrayPiece(left) && !arrayPiece(right)
    if (paired && parted(left.lane, right.lane)) {
      // a short piece is a stray hit where a longer one of the lane lies in the
      // stretch the two skip, and sets no distance
      const besideStray =
        (isShortPiece(left) || isShortPiece(right)) &&
        drawn.some(
          p =>
            !arrayPiece(p) &&
            !isShortPiece(p) &&
            p.anchor.refName === anchor.refName &&
            p.anchor.start < hi &&
            p.anchor.end > lo,
        )
      acrossGaps.push({
        start: left.lane.end,
        end: right.lane.start,
        anchorBp: besideStray ? 0 : hi - lo,
      })
    } else if (
      paired &&
      oneWindow(left.lane, right.lane) &&
      (oneRecord(left.lane, right.lane) || !elsewhere)
    ) {
      const at = left.lane.end
      const net = hi - lo - laneGap
      if (laneGap >= 0 && net >= SPLIT_AT_GAP_BP) {
        openings.push({ at, bp: net })
      }
      const laneBp = Math.round(laneGap)
      const anchorBp = Math.round(hi - lo)
      if (
        anchorGap >= 0 &&
        laneGap >= 0 &&
        right.lane.end > left.lane.end &&
        !holdsTurned &&
        !elsewhere &&
        Math.max(laneBp, anchorBp) >= SPLIT_AT_GAP_BP
      ) {
        // the other side of a deletion or an insertion has fewer bases than this
        const few =
          isShortPiece(left) || isShortPiece(right)
            ? 0
            : oneRecord(left.lane, right.lane)
              ? ASSEMBLY_GAP_BP
              : 1
        gaps.push({
          at,
          laneEnd: right.lane.start,
          laneBp,
          anchorBp,
          kind:
            laneBp < few
              ? 'deletion'
              : anchorBp < few
                ? 'insertion'
                : 'unstated',
          anchor: { refName: left.anchor.refName, start: lo, end: hi },
        })
      }
    }
  })
  return { openings, gaps, acrossGaps }
}

/**
 * An opening across each gap in a lane's assembly, from the piece before it to
 * the one after, whatever their strand, or to the gap's own end on a side the
 * fetch holds no piece of. The gap's length is no distance and the bases beside
 * it are no change, so the anchor alone sets how far apart the two sides draw,
 * read on `orientation`: none where the lane comes back over anchor it passed.
 * Between two pieces of the drawn strand (`crossings`) the gaps open no more
 * than those two need, the last one what the others leave, so a turned piece
 * beside a gap moves nothing past it.
 * A piece on another anchor contig inside the stretch keeps it as it is.
 */
function assemblyGapOpenings(
  sorted: readonly PlacedPiece[],
  orientation: number,
  gaps: readonly AssemblyGap[],
  crossings: readonly GapCrossing[],
) {
  const openings = new Map<number, LaneOpening>()
  for (const { start, end, anchor } of gaps) {
    let left: PlacedPiece | undefined
    let right: PlacedPiece | undefined
    for (const piece of sorted) {
      const { lane } = piece
      if (piece.anchor.refName !== anchor.refName) {
        continue
      } else if (lane.end <= start && !(left && left.lane.end >= lane.end)) {
        left = piece
      } else if (lane.start >= end) {
        right ??= piece
      }
    }
    const [before, after] = orientation < 0 ? [right, left] : [left, right]
    const from = before?.anchor.end ?? anchor.start
    const upTo = after?.anchor.start ?? anchor.end
    const [at, to] =
      left && right ? [left.lane.end, right.lane.start] : [start, end]
    if (!sorted.some(({ lane }) => lane.end > at && lane.start < to)) {
      openings.set(at, { at, to, bp: Math.max(0, upTo - from) })
    }
  }
  for (const { start, end, anchorBp } of crossings) {
    const inside = [...openings.values()]
      .filter(({ at, to = at }) => at >= start && to <= end)
      .sort((a, b) => a.at - b.at)
    const closed = inside.reduce((bp, { at, to = at }) => bp + to - at, 0)
    let left = Math.max(0, anchorBp - (end - start - closed))
    inside.forEach((opening, i) => {
      opening.bp = i === inside.length - 1 ? left : Math.min(opening.bp, left)
      left -= opening.bp
    })
  }
  return [...openings.values()]
}

/**
 * whether two changes share an anchor base or a lane base, on a side both
 * hold bp on: the empty side of a change spans its whole gap
 */
function sameGap(a: LaneChange, b: LaneChange) {
  return (
    (a.anchorBp > 0 &&
      b.anchorBp > 0 &&
      a.anchor.refName === b.anchor.refName &&
      Math.min(a.anchor.end, b.anchor.end) >
        Math.max(a.anchor.start, b.anchor.start)) ||
    (a.laneBp > 0 &&
      b.laneBp > 0 &&
      Math.min(a.laneEnd, b.laneEnd) > Math.max(a.at, b.at))
  )
}

const reachBp = (spans: readonly { start: number; end: number }[]) =>
  spans.reduce((most, s) => Math.max(most, s.end), Number.NEGATIVE_INFINITY) -
  spans.reduce((least, s) => Math.min(least, s.start), Number.POSITIVE_INFINITY)

/**
 * `spare`, the bases a contig has besides one copy of the anchor it aligns to,
 * and `passed`, the anchor it passes over, both with the indels inside a piece;
 * and `gapped`, whether its alignments hold a gap in an assembly. minimap2 sets
 * N against the other side as mismatches and counts them in `nn`.
 */
function unpairedOf(contig: readonly PlacedPiece[], ops: AlignmentOpsById) {
  let inserted = 0
  let deleted = 0
  let gapped = false
  for (const { lane } of contig) {
    gapped ||= Number(lane.feature.get('nn')) > 0
    for (const packed of ops.get(lane.feature.id()) ?? []) {
      const op = packed & 0xf
      const bp = packed >>> 4
      if (op === CIGAR_I) {
        inserted += bp
      } else if (op === CIGAR_D || op === CIGAR_N) {
        deleted += bp
      } else if (op === CIGAR_X && bp >= ASSEMBLY_GAP_BP) {
        gapped = true
      }
    }
  }
  const lanes = contig.map(p => p.lane)
  const anchors = contig.map(p => p.anchor)
  return {
    spare: reachBp(lanes) - coveredBp(anchors, anchors) + deleted,
    passed: reachBp(anchors) - coveredBp(lanes, lanes) + inserted,
    gapped,
  }
}

/**
 * Each lane contig's openings and changes, read on either strand
 * (`laneGapsOf`). The holes come from the strand the lane is drawn on alone;
 * its changes are that strand's gaps, then each of the other strand's
 * sharing nothing with one of them (`sameGap`), then the inversions among its runs
 * (`laneInversionsOf`), which read the same whichever way the lane is drawn;
 * and its array records, which state neither and are read on no strand.
 * Nothing is read across one of `assemblyGaps`.
 *
 * An aligner or a graph can set one copy of a gene in another place, which
 * reads as a deletion here and an insertion there. So a gap is neither where
 * anything could undo it: a record goes on past the fetch, the lane is one
 * contig or piece of its genome or has a second contig here, its assembly has a
 * gap, it places some of the stretch passed over, or it has half as much the
 * other way (`unpairedOf`).
 */
export function laneIndelsOf(
  groups: MultiWayGroup[],
  assemblyGaps: readonly AssemblyGap[] = [],
  ops: AlignmentOpsById = NO_OPS,
) {
  const pieces = new Map<string, PlacedPiece[]>()
  const contigs = new Map<string, number>()
  for (const group of groups) {
    if (!isNamedRecord(group.feature)) {
      for (const [assemblyName, placements] of group.mates) {
        for (const lane of placements) {
          const key = `${assemblyName}\u0000${lane.refName}`
          let list = pieces.get(key)
          if (!list) {
            list = []
            pieces.set(key, list)
            contigs.set(assemblyName, (contigs.get(assemblyName) ?? 0) + 1)
          }
          list.push({ lane, anchor: group.anchor })
        }
      }
    }
  }
  const placedAnchor = placedAnchorOf(groups)
  const cut = [...pieces.values()].some(list =>
    list.some(p => p.lane.feature.get('recordCut')),
  )
  const openingsByLane = new Map<string, LaneOpening[]>()
  const changesByLane = new Map<string, LaneChange[]>()
  const repeatsByLane = new Map<string, LaneRepeat[]>()
  for (const [key, list] of pieces) {
    const assemblyName = key.slice(0, key.indexOf('\u0000'))
    list.sort((a, b) => a.lane.start - b.lane.start)
    const repeats = list
      .filter(p => isArrayRecord(p.lane.feature))
      .map(({ lane, anchor }) => ({
        at: lane.start,
        laneBp: lane.end - lane.start,
        anchorBp: anchor.end - anchor.start,
        laneWalks: walksOf(lane.feature, 'hapWalks'),
        anchorWalks: walksOf(lane.feature, 'refWalks'),
        anchor: {
          refName: anchor.refName,
          start: anchor.start,
          end: anchor.end,
        },
      }))
    if (repeats.length) {
      repeatsByLane.set(key, repeats)
    }
    const inAssembly = assemblyGaps.filter(
      gap =>
        gap.assemblyName === laneGenome(assemblyName) &&
        gap.refName === list[0]!.lane.refName,
    )
    const parted = partedBy(inAssembly)
    const inversions = laneInversionsOf(list, parted)
    const strands = [1, -1].map(orientation => {
      const { openings, gaps, acrossGaps } = laneGapsOf(
        list,
        orientation,
        (refName, lo, hi) => placedAnchor(assemblyName, refName, lo, hi),
        parted,
      )
      return {
        orientation,
        openings: openings
          .concat(
            assemblyGapOpenings(list, orientation, inAssembly, acrossGaps),
          )
          .sort((a, b) => a.at - b.at),
        gaps,
      }
    })
    const { spare, passed, gapped } = unpairedOf(list, ops)
    const isUnsure = ({ kind, laneBp, anchorBp, anchor }: LaneChange) =>
      cut ||
      isCopyLane(assemblyName) ||
      contigs.get(assemblyName) !== 1 ||
      inAssembly.length > 0 ||
      gapped ||
      (kind === 'deletion'
        ? spare >= anchorBp / 2 ||
          placedAnchor(assemblyName, anchor.refName, anchor.start, anchor.end)
        : passed >= laneBp / 2)
    for (const { orientation, openings, gaps } of strands) {
      const other = strands.find(s => s.orientation !== orientation)!.gaps
      const changes = [
        ...gaps,
        ...other.filter(gap => !gaps.some(own => sameGap(own, gap))),
      ]
        .map(gap =>
          isUnsure(gap) ? { ...gap, kind: 'unstated' as const } : gap,
        )
        .concat(inversions)
      const strandKey = `${key}\u0000${orientation}`
      if (openings.length) {
        openingsByLane.set(strandKey, openings)
      }
      if (changes.length) {
        changesByLane.set(strandKey, changes)
      }
    }
  }
  const keyOf = (assemblyName: string, refName: string, reversed: boolean) =>
    `${assemblyName}\u0000${refName}\u0000${reversed ? -1 : 1}`
  return {
    openings: (
      assemblyName: string,
      refName: string,
      reversed = false,
    ): readonly LaneOpening[] =>
      openingsByLane.get(keyOf(assemblyName, refName, reversed)) ?? NO_OPENINGS,
    changes: (
      assemblyName: string,
      refName: string,
      reversed = false,
    ): readonly LaneChange[] =>
      changesByLane.get(keyOf(assemblyName, refName, reversed)) ?? NO_CHANGES,
    repeats: (assemblyName: string, refName: string): readonly LaneRepeat[] =>
      repeatsByLane.get(`${assemblyName}\u0000${refName}`) ?? NO_REPEATS,
  }
}

function matesOf(feature: Feature): SyntenyGroupedMate[] {
  const mates = getMates(feature)
  const mate = getMate(feature)
  return mates !== undefined
    ? mates
    : mate === undefined
      ? []
      : [{ ...mate, orientation: feature.get('strand') === -1 ? -1 : 1 }]
}

function nameOf(value: unknown) {
  return typeof value === 'string' && value ? value : undefined
}

// Name before syntenyId, since an MCScan anchor gene carries a different
// syntenyId on each pair.
function groupKeyOf(feature: Feature) {
  const name = feature.get('name')
  if (name !== undefined) {
    return name
  }
  const syntenyId = feature.get('syntenyId')
  return syntenyId === undefined ? feature.id() : String(syntenyId)
}

/** each lane's groups, in `groups` order: the only ones that place it */
export function groupsByLane<G extends PlacedGroup>(groups: readonly G[]) {
  const out = new Map<string, G[]>()
  for (const group of groups) {
    for (const lane of group.mates.keys()) {
      const list = out.get(lane)
      if (list) {
        list.push(group)
      } else {
        out.set(lane, [group])
      }
    }
  }
  return out
}

export function groupFeatures(features: readonly Feature[]) {
  const byKey = new Map<string, MultiWayGroup>()
  const seen = new Map<string, number[]>()
  for (const feature of features) {
    const key = groupKeyOf(feature)
    let group = byKey.get(key)
    if (!group) {
      const start = feature.get('start')
      const end = feature.get('end')
      group = {
        key,
        anchor: {
          refName: feature.get('refName'),
          start,
          end,
          name: nameOf(feature.get('name')),
        },
        mates: new Map(),
        feature,
        weight: voteEvidence(isNamedRecord(feature), Math.max(end - start, 1)),
      }
      byKey.set(key, group)
    }
    for (const mate of matesOf(feature)) {
      const seenKey = `${key}|${mate.assemblyName}|${mate.refName}|${mate.start}|${mate.end}`
      const stated = seen.get(seenKey)
      if (stated) {
        if (mate.row !== undefined && !stated.includes(mate.row)) {
          stated.push(mate.row)
        }
      } else {
        const rows = mate.row === undefined ? [] : [mate.row]
        seen.set(seenKey, rows)
        let placements = group.mates.get(mate.assemblyName)
        if (!placements) {
          placements = []
          group.mates.set(mate.assemblyName, placements)
        }
        placements.push({
          refName: mate.refName,
          start: mate.start,
          end: mate.end,
          name: nameOf(mate.name),
          rows: mate.row === undefined ? undefined : rows,
          orientation: mate.orientation < 0 ? -1 : 1,
          feature,
        })
      }
    }
  }
  return [...byKey.values()].sort(
    (a, b) =>
      a.anchor.refName.localeCompare(b.anchor.refName) ||
      a.anchor.start - b.anchor.start,
  )
}

/**
 * Rows fetched on each lane's own window that place nothing on the anchor.
 * Rows sharing a placement are one group, however many lanes read them: a
 * table folds a lane's rows by that lane's gene, so a paralog pair reads as
 * two rows from one lane and one from the other. A group is keyed by its
 * lowest placement, and each placement's orientation is its gene's own
 * strand, since the rows of one group were read against different lanes. A
 * mate on the lane's own genome, a homoeolog, joins no group.
 */
export function anchorlessGroupsOf(
  byLane: Iterable<readonly [string, readonly Feature[]]>,
  onAnchor: (assemblyName: string) => boolean,
) {
  const parent = new Map<string, string>()
  const find = (id: string): string => {
    const up = parent.get(id) ?? id
    if (up === id) {
      return id
    }
    const root = find(up)
    parent.set(id, root)
    return root
  }
  const placements = new Map<
    string,
    { assemblyName: string; placement: MatePlacement }
  >()
  for (const [lane, features] of byLane) {
    for (const feature of features) {
      const mates = matesOf(feature).filter(mate => mate.assemblyName !== lane)
      if (
        mates.length > 0 &&
        !mates.some(mate => onAnchor(mate.assemblyName))
      ) {
        const ids = [
          {
            assemblyName: lane,
            refName: feature.get('refName'),
            start: feature.get('start'),
            end: feature.get('end'),
            name: feature.get('name'),
            strand: feature.get('strand'),
          },
          ...mates,
        ].map(p => {
          const id = `${p.assemblyName}:${p.refName}:${p.start}-${p.end}`
          if (!placements.has(id)) {
            placements.set(id, {
              assemblyName: p.assemblyName,
              placement: {
                refName: p.refName,
                start: p.start,
                end: p.end,
                name: nameOf(p.name),
                orientation: p.strand === -1 ? -1 : 1,
                feature,
              },
            })
          }
          return id
        })
        for (const id of ids.slice(1)) {
          const a = find(ids[0]!)
          const b = find(id)
          if (a !== b) {
            parent.set(a < b ? b : a, a < b ? a : b)
          }
        }
      }
    }
  }
  const byKey = new Map<string, PlacedGroup>()
  for (const [id, { assemblyName, placement }] of placements) {
    const key = find(id)
    let group = byKey.get(key)
    if (!group) {
      group = { key, mates: new Map(), feature: placement.feature }
      byKey.set(key, group)
    }
    const on = group.mates.get(assemblyName) ?? []
    on.push(placement)
    group.mates.set(assemblyName, on)
  }
  return [...byKey.values()]
}

/**
 * The slice of a placement's mate that the anchor interval [`start`, `end`]
 * takes: along its record's alignment ops where it carries them, as the
 * ribbon draws it, and in proportion to `anchor` where not
 */
export function placementMateInterval(
  anchor: MultiWayPlacement,
  placement: MatePlacement,
  ops: AlignmentOpsById,
  start: number,
  end: number,
) {
  const { feature, orientation } = placement
  const recordOps = ops.get(feature.id())
  const mate = getMate(feature)
  return (
    recordOps && mate
      ? cutAlignment(
          { start: feature.get('start'), end: feature.get('end') },
          mate,
          orientation,
          recordOps,
          start,
          end,
        )
      : cutAlignment(anchor, placement, orientation, undefined, start, end)
  ).mate
}

interface RefStretch {
  refName: string
  start: number
  end: number
}

/** an array record pairs no base, so it counts whole where it meets the window */
export function laneMatchedInterval(
  groups: readonly PlacedGroup[],
  lane: string,
  refName: string,
  ops: AlignmentOpsById,
  window: readonly RefStretch[],
  bounds: { start: number; end: number },
  canon: (refName: string) => string = name => name,
) {
  let start = Number.POSITIVE_INFINITY
  let end = Number.NEGATIVE_INFINITY
  for (const { anchor, mates } of groups) {
    if (anchor) {
      for (const p of mates.get(lane) ?? []) {
        for (const w of window) {
          const from = Math.max(anchor.start, w.start)
          const to = Math.min(anchor.end, w.end)
          if (
            p.refName === refName &&
            canon(anchor.refName) === w.refName &&
            to > from
          ) {
            const mate = isArrayRecord(p.feature)
              ? p
              : placementMateInterval(anchor, p, ops, from, to)
            const lo = Math.max(Math.min(mate.start, mate.end), bounds.start)
            const hi = Math.min(Math.max(mate.start, mate.end), bounds.end)
            if (hi > lo) {
              start = Math.min(start, lo)
              end = Math.max(end, hi)
            }
          }
        }
      }
    }
  }
  return end > start
    ? { start: Math.round(start), end: Math.round(end) }
    : undefined
}

export function clipGroupToAnchor(
  group: MultiWayGroup,
  start: number,
  end: number,
  ops: AlignmentOpsById = NO_OPS,
): MultiWayGroup {
  const { anchor } = group
  const from = Math.max(anchor.start, start)
  const to = Math.min(anchor.end, end)
  return from === anchor.start && to === anchor.end
    ? group
    : {
        ...group,
        anchor: { ...anchor, start: from, end: to },
        weight: voteEvidence(
          isNamedRecord(group.feature),
          Math.max(to - from, 1),
        ),
        mates: new Map(
          [...group.mates].map(([assemblyName, placements]) => [
            assemblyName,
            placements.map(p => {
              const mate = placementMateInterval(anchor, p, ops, from, to)
              return {
                ...p,
                start: Math.round(mate.start),
                end: Math.round(mate.end),
              }
            }),
          ]),
        ),
      }
}

export function groupSpansLanes(group: PlacedGroup) {
  return group.mates.size > 1 || isNamedRecord(group.feature)
}

/**
 * The `lanes` that `sort` names, in the order its entries are written. An
 * entry naming a lane takes it; one naming a genome takes each of that
 * genome's copy lanes no entry of `named` names; one naming a copy takes its
 * genome's lane where the lanes are genomes, so a sort written for one
 * `rows.field` orders the other.
 */
export function sortedLanes(
  lanes: readonly string[],
  sort: readonly string[],
  keyOf: (lane: string) => string,
  named: readonly string[] = sort,
) {
  const namedKeys = new Set(named.map(keyOf))
  const byKey = new Map<string, string[]>()
  const copiesOf = new Map<string, string[]>()
  const add = (map: Map<string, string[]>, key: string, lane: string) => {
    map.set(key, [...(map.get(key) ?? []), lane])
  }
  for (const lane of lanes) {
    const key = keyOf(lane)
    add(byKey, key, lane)
    if (isCopyLane(lane) && !namedKeys.has(key)) {
      add(copiesOf, keyOf(laneGenome(lane)), lane)
    }
  }
  const out = new Set<string>()
  for (const entry of sort) {
    const key = keyOf(entry)
    const taken = isCopyLane(entry)
      ? (byKey.get(key) ??
        (byKey.get(keyOf(laneGenome(entry))) ?? []).filter(
          lane => !isCopyLane(lane),
        ))
      : [...(byKey.get(key) ?? []), ...(copiesOf.get(key) ?? [])]
    for (const lane of taken) {
      out.add(lane)
    }
  }
  return [...out]
}

/**
 * Lanes densest first, a genome's copy lanes together under its densest,
 * `preferred` ones leading in its order (`sortedLanes`);
 * `placeless` lanes, which the window shows none of, sit at the foot whatever
 * `preferred` says, since a frameless lane between two others leaves both
 * gutters empty. `framed` lanes always have a frame (`rows.spans`), so one
 * the window places nothing of follows the placed lanes and `preferred`
 * places it as it places them
 */
export function rowAssembliesOf(
  groups: MultiWayGroup[],
  preferred: readonly string[],
  keyOf: (assemblyName: string) => string = name => name,
  placeless: readonly string[] = [],
  framed: readonly string[] = [],
) {
  const evidence = new Map<string, Map<string, number>>()
  for (const group of groups) {
    for (const [assemblyName, placements] of group.mates) {
      let byContig = evidence.get(assemblyName)
      if (!byContig) {
        byContig = new Map()
        evidence.set(assemblyName, byContig)
      }
      for (const p of placements) {
        byContig.set(p.refName, (byContig.get(p.refName) ?? 0) + group.weight)
      }
    }
  }
  const lanes = [...evidence].map(([assemblyName, byContig], appearance) => ({
    assemblyName,
    genome: keyOf(laneGenome(assemblyName)),
    appearance,
    density: [...byContig.values()].reduce((most, w) => Math.max(most, w), 0),
  }))
  const genomes = new Map<string, { appearance: number; density: number }>()
  for (const { genome, appearance, density } of lanes) {
    const seen = genomes.get(genome)
    genomes.set(genome, {
      appearance: seen?.appearance ?? appearance,
      density: Math.max(seen?.density ?? 0, density),
    })
  }
  const present = lanes
    .sort((a, b) => {
      const ga = genomes.get(a.genome)!
      const gb = genomes.get(b.genome)!
      return (
        gb.density - ga.density ||
        ga.appearance - gb.appearance ||
        b.density - a.density ||
        a.appearance - b.appearance
      )
    })
    .map(lane => lane.assemblyName)
  const placedKeys = new Set(present.map(keyOf))
  for (const name of framed) {
    if (!placedKeys.has(keyOf(name))) {
      placedKeys.add(keyOf(name))
      present.push(name)
    }
  }
  const pinned = new Set(sortedLanes(present, preferred, keyOf))
  const presentKeys = new Set(
    present.flatMap(name => [keyOf(name), keyOf(laneGenome(name))]),
  )
  const foot = new Map<string, string>()
  for (const name of placeless) {
    const key = keyOf(name)
    if (!presentKeys.has(key) && !foot.has(key)) {
      foot.set(key, name)
    }
  }
  return [
    ...pinned,
    ...present.filter(name => !pinned.has(name)),
    ...foot.values(),
  ]
}

export function tickIntervalFor(spanBp: number) {
  const target = Math.max(spanBp, 1) / 6
  const magnitude = 10 ** Math.floor(Math.log10(target))
  const step = [1, 2, 5].find(candidate => candidate * magnitude >= target)
  return (step === undefined ? 10 : step) * magnitude
}

const MAX_LANE_TICKS = 24

function framesOf(frame: RowFrame) {
  return [frame, ...(frame.morphFrom ?? []).map(from => from.frame)]
}

/** `cutOf` in the opened coordinate `min` and `max` are in */
function openedCut(frame: RowFrame) {
  const cut = cutOf(frame)
  const openings = frameOpenings(frame)
  return (
    cut && {
      start: openedBp(openings, cut.start, true),
      end: openedBp(openings, cut.end),
    }
  )
}

/** bp, over the frame and every frame a transition moves it from */
function frameExtent(frame: RowFrame) {
  let { min, max } = frame
  for (const from of frame.morphFrom ?? []) {
    min = Math.min(min, from.frame.min)
    max = Math.max(max, from.frame.max)
  }
  return { min, max }
}

/**
 * a screen either side of the frame, as `stackReach` reaches, cut to a
 * spanned row's span
 */
export function frameReach(frame: RowFrame) {
  const { min, max } = frameExtent(frame)
  const margin = max - min
  const cut = openedCut(frame)
  return cut
    ? {
        min: Math.max(min - margin, cut.start),
        max: Math.max(Math.min(max + margin, cut.end), cut.start),
      }
    : { min: min - margin, max: max + margin }
}

/** `frameReach` in the lane's own px, ascending */
export function frameReachPx(frame: RowFrame, width: number): Span {
  const { min, max } = frameReach(frame)
  const a = openedX(frame, min, width)
  const b = openedX(frame, max, width)
  return a <= b ? [a, b] : [b, a]
}

export function frameTickXs(frame: RowFrame, interval: number, width: number) {
  const xs: number[] = []
  const span = Math.min(...framesOf(frame).map(f => f.max - f.min))
  if (interval > 0 && span / interval <= MAX_LANE_TICKS) {
    const reach = frameReach(frame)
    const openings = frameOpenings(frame)
    const last = laneBpOfOpened(openings, reach.max)
    for (
      let bp = Math.max(
        0,
        Math.ceil(laneBpOfOpened(openings, reach.min) / interval) * interval,
      );
      bp <= last;
      bp += interval
    ) {
      if (!openings.some(({ at, to = at }) => bp > at && bp < to)) {
        xs.push(rowFrameX(frame, bp, width))
      }
    }
  }
  return xs
}

export function frameBpPerPx(frame: RowFrame, width: number) {
  return (frame.max - frame.min) / width
}

export function openedX(frame: RowFrame, opened: number, width: number) {
  const t = (opened - frame.min) / (frame.max - frame.min)
  return frame.flipped ? width * (1 - t) : width * t
}

/** the inverse of `openedX` */
export function openedAtX(frame: RowFrame, px: number, width: number) {
  const bpPerPx = frameBpPerPx(frame, width)
  return frame.flipped
    ? frame.min + (width - px) * bpPerPx
    : frame.min + px * bpPerPx
}

export function rowFrameX(frame: RowFrame, bp: number, width: number) {
  return openedX(frame, openedBp(frameOpenings(frame), bp), width)
}

// a drawn px is a Float32, so an end on a gap's edge can land just past it
const EDGE_PX = 1e-3

/**
 * The lane bp at `px`, one end of a span whose other end is at `otherPx`. Both
 * sides of a gap in the assembly can share its px, and the span's own is the
 * one it lies on.
 */
export function laneBpAt(
  frame: RowFrame,
  px: number,
  otherPx: number,
  width: number,
) {
  const openings = frameOpenings(frame)
  const opened = openedAtX(frame, px, width)
  const slack = EDGE_PX * frameBpPerPx(frame, width)
  const gap = openings.find(
    ({ at, to }) =>
      to !== undefined &&
      opened >= openedBp(openings, at) - slack &&
      opened <= openedBp(openings, at, true) + slack,
  )
  return gap
    ? openedAtX(frame, otherPx, width) > opened
      ? gap.to!
      : gap.at
    : laneBpOfOpened(openings, opened)
}

/** A px pair in the interval's own order, clipped to `frameReach`. */
export function frameSpan(
  frame: RowFrame,
  start: number,
  end: number,
  width: number,
): Span | undefined {
  const { min, max } = frameReach(frame)
  const openings = frameOpenings(frame)
  const lo = openedBp(openings, Math.min(start, end), true)
  const hi = Math.max(lo, openedBp(openings, Math.max(start, end)))
  if (!doesIntersect2(min, max, lo, hi)) {
    return undefined
  }
  const a = openedX(frame, clamp(lo, min, max), width)
  const b = openedX(frame, clamp(hi, min, max), width)
  return start <= end ? [a, b] : [b, a]
}

/**
 * The px either side of one bp of the lane: the edges of the hole open there,
 * in lane order, and one px twice where none is. A gap in the lane's assembly
 * is no such hole, and the point stays on the side before it.
 */
export function framePoint(
  frame: RowFrame,
  bp: number,
  width: number,
): Span | undefined {
  const { min, max } = frameReach(frame)
  const openings = frameOpenings(frame)
  const lo = openedBp(openings, bp)
  const hole = openings.find(o => o.at === bp && o.to === undefined)
  const hi = lo + (hole?.bp ?? 0)
  return hi < min || lo > max
    ? undefined
    : [
        openedX(frame, clamp(lo, min, max), width),
        openedX(frame, clamp(hi, min, max), width),
      ]
}

/** an ascending interval cut at every opening, less what an assembly gap closes */
function cutAtOpenings(
  openings: readonly LaneOpening[],
  start: number,
  end: number,
) {
  const pieces: Span[] = []
  let from = start
  for (const { at, to = at } of openings) {
    if (at > start && at < end) {
      pieces.push([from, at])
      from = to
    } else if (at <= start && to > start) {
      from = to
    }
  }
  return from <= end ? [...pieces, [from, end] as const] : pieces
}

/** `frameSpan` of each piece of an ascending interval, cut at every hole */
export function frameSpans(
  frame: RowFrame,
  start: number,
  end: number,
  width: number,
): Span[] {
  return cutAtOpenings(frameOpenings(frame), start, end).flatMap(
    ([from, to]) => {
      const span = frameSpan(frame, from, to, width)
      return span ? [span] : []
    },
  )
}

/** a piece of a stretch of a lane's sequence and the px it draws over */
export interface LaneSegment {
  start: number
  end: number
  px: Span
}

/**
 * each hole-free piece of a stretch of the lane, with its px span, cut to a
 * spanned row's span
 */
export function frameSegments(
  frame: RowFrame,
  start: number,
  end: number,
  width: number,
): LaneSegment[] {
  const openings = frameOpenings(frame)
  const span = cutOf(frame)
  const lo = span ? Math.max(start, span.start) : start
  const hi = span ? Math.min(end, span.end) : end
  if (hi <= lo && span) {
    return []
  }
  return cutAtOpenings(openings, lo, hi).map(([from, to]) => ({
    start: from,
    end: to,
    px: [
      openedX(frame, openedBp(openings, from, true), width),
      openedX(frame, openedBp(openings, to), width),
    ],
  }))
}

interface PlacementRun {
  min: number
  max: number
  orientation: number
  name?: string
  rows?: readonly number[]
  feature: Feature
}

export function groupRunsOnRow(
  group: PlacedGroup,
  assemblyName: string,
  frame: RowFrame,
  canon: (refName: string) => string = refName => refName,
): PlacementRun[] {
  const extent = frameExtent(frame)
  const refName = canon(frame.refName)
  // a spanned row places nothing outside its span
  const cut = openedCut(frame)
  const min = Math.max(extent.min, cut?.start ?? extent.min)
  const max = Math.min(extent.max, cut?.end ?? extent.max)
  const openings = frameOpenings(frame)
  const placements = (group.mates.get(assemblyName) ?? [])
    .filter(
      p =>
        canon(p.refName) === refName &&
        doesIntersect2(
          min,
          max,
          openedBp(openings, p.start, true),
          openedBp(openings, p.end),
        ),
    )
    .sort((a, b) => a.start - b.start)
  const runs: {
    min: number
    max: number
    signed: number
    names: Set<string | undefined>
    rows: Set<number> | undefined
    widest: MatePlacement
  }[] = []
  for (const p of placements) {
    const length = Math.max(p.end - p.start, 1)
    const last = runs.at(-1)
    if (last && p.start <= last.max) {
      last.max = Math.max(last.max, p.end)
      last.signed += p.orientation * length
      last.names.add(p.name)
      for (const row of p.rows ?? []) {
        last.rows?.add(row)
      }
      if (length > last.widest.end - last.widest.start) {
        last.widest = p
      }
    } else {
      runs.push({
        min: p.start,
        max: p.end,
        signed: p.orientation * length,
        names: new Set([p.name]),
        rows: p.rows && new Set(p.rows),
        widest: p,
      })
    }
  }
  return runs.map(({ min, max, signed, names, rows, widest }) => ({
    min,
    max,
    orientation: signed < 0 ? -1 : 1,
    name: names.size === 1 ? [...names][0] : undefined,
    rows: rows && [...rows],
    feature: widest.feature,
  }))
}

/**
 * Ordered px pairs, the end matching the anchor's start first, so a reversed
 * pair draws the inversion's twist. A caller drawing a box sorts them.
 */
export function groupRunSpansOnRow(
  group: PlacedGroup,
  assemblyName: string,
  frame: RowFrame,
  width: number,
  canon?: (refName: string) => string,
): {
  span: Span
  orientation: number
  interval: MultiWayPlacement
  feature: Feature
}[] {
  // every run holds a placement the frame shows, so `frameSpan` answers
  return groupRunsOnRow(group, assemblyName, frame, canon).map(run => {
    const [a, b] = frameSpan(frame, run.min, run.max, width)!
    return {
      span: run.orientation < 0 ? ([b, a] as const) : ([a, b] as const),
      orientation: run.orientation,
      interval: {
        refName: frame.refName,
        start: run.min,
        end: run.max,
        name: run.name,
        rows: run.rows,
      },
      feature: run.feature,
    }
  })
}

/** the lane bp the screen shows */
function laneScreenWindow(frame: RowFrame) {
  const openings = frameOpenings(frame)
  return {
    min: laneBpOfOpened(openings, frame.min),
    max: laneBpOfOpened(openings, frame.max),
  }
}

/**
 * every lane bp the screen can show as the frame slides over its fit; a
 * spanned frame's fit is its whole span, so it is read off the screen alone
 */
export function laneFetchWindow(frame: RowFrame) {
  const screen = laneScreenWindow(frame)
  const span = frame.max - frame.min
  return frame.span
    ? screen
    : {
        min: Math.min(screen.min, frame.fitMax - span),
        max: Math.max(screen.max, frame.fitMin + span),
      }
}

/** `window` with half a screen either side, snapped out to `grid` */
function snappedFetchRegion(
  frame: RowFrame,
  { min, max }: { min: number; max: number },
  grid: number,
) {
  const span = frame.max - frame.min
  return {
    refName: frame.refName,
    start: Math.max(0, Math.floor((min - span / 2) / grid) * grid),
    end: Math.ceil((max + span / 2) / grid) * grid,
  }
}

// The grid comes off the rung span alone, so a fitted-extent change cannot
// double it and refetch every lane.
export function laneFetchRegion(frame: RowFrame) {
  return snappedFetchRegion(
    frame,
    laneFetchWindow(frame),
    laneFetchGrid(frame.max - frame.min),
  )
}

/** `region` cut to a spanned frame's span, undefined where nothing is left */
function cutToSpan(
  { span }: RowFrame,
  region: { refName: string; start: number; end: number } | undefined,
) {
  if (!span || !region) {
    return region
  }
  const start = Math.max(region.start, span.start)
  const end = Math.min(region.end, span.end)
  return end > start ? { ...region, start, end } : undefined
}

/**
 * What a lane's dependent fetches read: `laneFetchRegion`, cut to a spanned
 * frame's span and undefined where the screen is far from it
 */
export function laneWindowRegion(frame: RowFrame) {
  return cutToSpan(frame, laneFetchRegion(frame))
}

interface RegionBounds {
  start: number
  end: number
}

/**
 * What a strip reads around `window`, the bp of it a screen of `spanBp` shows:
 * half a screen either side, out to a grid of half a screen to a whole one, and
 * as many cells at every pan. So what it reads, and whether the byte gate
 * refuses it, follows the zoom and never where the grid falls. Two and a half to
 * four screens, cut to `bounds`.
 */
export function stripRegionOf(
  window: { min: number; max: number },
  spanBp: number,
  bounds: RegionBounds = { start: 0, end: Infinity },
) {
  const grid = Math.max(1, laneFetchGrid(spanBp) / 4)
  const start = Math.floor((window.min - spanBp / 2) / grid) * grid
  const cells = Math.ceil((2 * spanBp) / grid) + 1
  return {
    start: Math.max(bounds.start, start),
    end: Math.min(bounds.end, start + cells * grid),
  }
}

/**
 * What a lane's strips read, cut to `contig`, past which a sequence has nothing
 * the byte gate should count, and to a spanned frame's span, undefined where the
 * screen is far from either
 */
export function laneStripRegion(frame: RowFrame, contig?: RegionBounds) {
  const { start, end } = stripRegionOf(
    laneScreenWindow(frame),
    frame.max - frame.min,
    contig,
  )
  return end > start
    ? cutToSpan(frame, { refName: frame.refName, start, end })
    : undefined
}

function laneFetchGrid(spanBp: number) {
  return 2 ** Math.ceil(Math.log2(Math.max(2 * spanBp, 1)))
}
