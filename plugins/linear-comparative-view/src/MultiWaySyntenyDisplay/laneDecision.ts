import { compareStructural } from 'mobx'

import {
  blocksOf,
  extentOf,
  pickBlock,
  rungCovers,
} from '../alignmentBlocks.ts'
import {
  LANE_SWITCH_MARGIN,
  NEARLY_ALL,
  preferIncumbent,
  voteEvidence,
} from '../syntenyHysteresis.ts'
import { isArrayRecord, isNamedRecord } from '../syntenyMate.ts'
import { isPieceLane } from './copyLane.ts'
import { flipPinOf, placePinOf } from './lanePins.ts'
import {
  frameOpenings,
  groupRunsOnRow,
  groupsByLane,
  laneIndelsOf,
  lanePointOfOpened,
  openedBp,
  openedAtX,
  openedOfLanePoint,
  rowFrameX,
} from './layoutMultiWay.ts'

import type { Weighed } from '../alignmentBlocks.ts'
import type { LanePin, LanePlacePin } from './lanePins.ts'
import type {
  FetchRegion,
  LaneBlock,
  LaneSpan,
  LaneOpening,
  MultiWayGroup,
  MultiWayPlacement,
  RowFrame,
} from './layoutMultiWay.ts'

type OpeningsOf = (
  assemblyName: string,
  refName: string,
  reversed?: boolean,
) => readonly LaneOpening[]

export interface AnchorCoord {
  refName: string
  coord: number
}

/**
 * Holds nothing a pan or zoom changes. `flipped` is against the anchor's
 * order, not the screen.
 */
export interface LaneDecision {
  refName: string
  flipped: boolean
  rung: number
  pivotAnchor: AnchorCoord
  pivotLaneBp: number
  /** bp into the hole opening at `pivotLaneBp`, where the pivot sits in one */
  pivotInHoleBp: number
  fitMin: number
  fitMax: number
  alsoOn: string[]
  alsoOnMore: number
  alsoAt: LaneBlock[]
  /** the reader's pin chose the contig, so it is no incumbent once unpinned */
  pinned: boolean
  orientationPinned: boolean
  /** the lane bp a `rows.spans` row draws, which nothing moves */
  span?: LaneSpan
}

/** decisions in `anchor`'s coordinates; `window` is what the view showed */
export interface FrozenLanes {
  anchor: string
  decisions: Record<string, LaneDecision>
  window: FetchRegion[]
}

/** Moves `d`'s content `dxPx` screen px right; its pivot anchor stays put. */
export function nudgeDecision(
  d: LaneDecision,
  dxPx: number,
  bpPerPx: number,
  anchorReversed: boolean,
  openings: readonly LaneOpening[] = [],
): LaneDecision {
  const mirrored = d.flipped !== anchorReversed
  const { bp, inHole } = lanePointOfOpened(
    openings,
    openedOfLanePoint(openings, pivotOf(d)) +
      (mirrored ? 1 : -1) * dxPx * bpPerPx,
  )
  return { ...d, pivotLaneBp: bp, pivotInHoleBp: inHole }
}

function pivotOf(d: LaneDecision) {
  return { bp: d.pivotLaneBp, inHole: d.pivotInHoleBp }
}

// multiples of the anchor's visible span; rung 1 never zooms in past the anchor
const SCALE_LADDER = [1, 1.5, 2, 3, 5, 8, 12, 20, 40, 80]

// the share of a lower rung a fit must leave unused before the lane drops to it
const SHRINK_ROOM = 0.85
const MIN_SHARED_FOR_ORIENTATION = 3
// three reversed genes is a small inversion, not a lane reading backwards
const MIN_POSITIONS_TO_SWITCH = 5
// well under the switch margin, so a copy the lane never picks is still named
const ALSO_ON_SHARE = 0.2
// a polyploid's other copies are a couple; past three it is a scaffold dump
const ALSO_ON_MAX = 3
// relative, since a lane aligned on its median can overhang its frame
const HOLD_COVERAGE = 0.9
// of the width, how far a held lane's median may sit from its reference's
const HOLD_DRIFT = 1 / 16

function mid(p: MultiWayPlacement) {
  return (p.start + p.end) / 2
}

// of the window, at each end of a whole piece on any rung
const OVERHANG = 0.01

/** `whole` covers all but `OVERHANG` at each end */
export function pickRung(need: number, incumbent?: number, whole = false) {
  const covers = (rung: number) =>
    whole ? rung + 2 * OVERHANG >= need : rungCovers(rung, need)
  const up = SCALE_LADDER.find(covers) ?? Math.ceil(need)
  if (incumbent === undefined || !covers(incumbent)) {
    return up
  }
  const below = SCALE_LADDER.filter(r => r < incumbent).at(-1)
  // past the ladder every whole number is a rung
  const lower = below === SCALE_LADDER.at(-1) ? incumbent : below
  return lower !== undefined && need <= Math.max(lower * SHRINK_ROOM, 1)
    ? up
    : incumbent
}

function pickContig(
  groups: MultiWayGroup[],
  assemblyName: string,
  incumbent: string | undefined,
  pinned: string | undefined,
) {
  const byRef = new Map<string, WeighedPlacement[]>()
  const evidence = new Map<string, number>()
  for (const group of groups) {
    for (const p of group.mates.get(assemblyName) ?? []) {
      let bucket = byRef.get(p.refName)
      if (!bucket) {
        bucket = []
        byRef.set(p.refName, bucket)
      }
      bucket.push({ placement: p, weight: group.weight })
      evidence.set(p.refName, (evidence.get(p.refName) ?? 0) + group.weight)
    }
  }
  let best: { refName: string; overlap: number } | undefined
  for (const [refName, overlap] of evidence) {
    if (!best || overlap > best.overlap) {
      best = { refName, overlap }
    }
  }
  const held =
    incumbent !== undefined && evidence.has(incumbent)
      ? { refName: incumbent, overlap: evidence.get(incumbent)! }
      : undefined
  const chosen =
    pinned !== undefined && evidence.has(pinned)
      ? { refName: pinned, overlap: evidence.get(pinned)! }
      : preferIncumbent(best, held, LANE_SWITCH_MARGIN)
  const named = chosen
    ? [...evidence]
        .filter(
          ([refName, overlap]) =>
            refName !== chosen.refName &&
            overlap >= chosen.overlap * ALSO_ON_SHARE,
        )
        .sort((a, b) => b[1] - a[1])
        .map(([refName]) => refName)
    : []
  return (
    chosen && {
      refName: chosen.refName,
      placements: byRef.get(chosen.refName)!,
      alsoOn: named.slice(0, ALSO_ON_MAX),
      alsoOnMore: Math.max(named.length - ALSO_ON_MAX, 0),
    }
  )
}

type WeighedPlacement = Weighed<MultiWayPlacement>

/**
 * The block the lane draws, and the others holding a comparable share of its
 * evidence, which the lane header names. Two blocks a window or more apart
 * draw one at a time rather than zoomed out to hold both. A piece lane is one
 * block already, filed so, and fits whole.
 */
function fitBlocks(
  placements: WeighedPlacement[],
  unitBp: number,
  incumbentCenter: number | undefined,
  pinnedAt: number | undefined,
  heldFit?: { lo: number; hi: number },
  whole = false,
  openings: readonly LaneOpening[] = [],
) {
  if (unitBp <= 0 || whole) {
    return { fit: extentOf(placements), alsoAt: [] }
  }
  const blocks = blocksOf(placements, unitBp, heldFit, {
    keep: pinnedAt,
    gaps: openings.flatMap(({ at, to, bp }) =>
      to === undefined ? [] : [{ start: at, end: to, bp }],
    ),
  })
  const chosen = pickBlock(blocks, pinnedAt, incumbentCenter)
  return {
    fit: { lo: chosen.lo, hi: chosen.hi },
    alsoAt: blocks
      .filter(b => b !== chosen && b.overlap >= chosen.overlap * ALSO_ON_SHARE)
      .sort((a, b) => b.overlap - a.overlap)
      .map(b => ({ start: b.lo, end: b.hi })),
  }
}

/** negative where the lane runs against the anchor: by its genes' order, or its alignments' strand */
function anchorOrderSign(
  groups: MultiWayGroup[],
  assemblyName: string,
  refName: string,
) {
  let order = 0
  let strand = 0
  let arrayStrand = 0
  let prev: number | undefined
  for (const group of groups) {
    const p = group.mates.get(assemblyName)?.find(m => m.refName === refName)
    if (p) {
      const vote = p.orientation * group.weight
      if (isArrayRecord(group.feature)) {
        arrayStrand += vote
      } else {
        strand += vote
      }
      if (isNamedRecord(group.feature)) {
        const center = mid(p)
        if (prev !== undefined) {
          order += Math.sign(center - prev)
        }
        prev = center
      }
    }
  }
  return order || strand || arrayStrand
}

/** `unitBp` of 0 makes the fitted extent the frame. */
export function computeRowFrame(
  groups: MultiWayGroup[],
  assemblyName: string,
  unitBp = 0,
): RowFrame | undefined {
  return fitLane(
    groups,
    assemblyName,
    unitBp,
    undefined,
    undefined,
    laneIndelsOf(groups).openings,
  )?.frame
}

function withOpenings(frame: RowFrame, openings: readonly LaneOpening[]) {
  return openings.length ? { ...frame, openings } : frame
}

type FitIncumbent = Pick<
  LaneDecision,
  'refName' | 'rung' | 'fitMin' | 'fitMax' | 'pinned' | 'span'
>

function unlessReleased<T extends FitIncumbent>(
  incumbent: T | undefined,
  pinned: LanePlacePin | undefined,
) {
  return incumbent?.span ||
    (incumbent?.pinned && incumbent.refName !== pinned?.refName)
    ? undefined
    : incumbent
}

/**
 * The lane's frame on the strand it is drawn on, `reversed` against the
 * anchor's order, by default the order its placements run in
 */
function fitLane(
  groups: MultiWayGroup[],
  assemblyName: string,
  unitBp: number,
  incumbent: FitIncumbent | undefined,
  pinned: LanePlacePin | undefined,
  openingsOf: OpeningsOf,
  reversed?: boolean,
) {
  const contig = pickContig(
    groups,
    assemblyName,
    incumbent?.refName,
    pinned?.refName,
  )
  if (!contig) {
    return undefined
  }
  const onPin = pinned !== undefined && contig.refName === pinned.refName
  const held = incumbent?.refName === contig.refName ? incumbent : undefined
  const flipped =
    reversed ?? anchorOrderSign(groups, assemblyName, contig.refName) < 0
  const openings = openingsOf(assemblyName, contig.refName, flipped)
  const { fit, alsoAt } = fitBlocks(
    contig.placements,
    unitBp,
    held && (held.fitMin + held.fitMax) / 2,
    onPin ? pinned.at : undefined,
    held && { lo: held.fitMin, hi: held.fitMax },
    isPieceLane(assemblyName),
    openings,
  )
  const openedLo = openedBp(openings, fit.lo, true)
  const openedHi = Math.max(openedLo + 1, openedBp(openings, fit.hi))
  const rung =
    unitBp > 0
      ? pickRung(
          Math.max(openedHi - openedLo, unitBp) / unitBp,
          held?.rung,
          isPieceLane(assemblyName),
        )
      : 0
  const span = unitBp > 0 ? rung * unitBp : openedHi - openedLo
  const min = (openedLo + openedHi) / 2 - span / 2
  return {
    rung,
    pinned: onPin,
    frame: withOpenings(
      {
        refName: contig.refName,
        min,
        max: min + span,
        flipped,
        fitMin: fit.lo,
        fitMax: fit.hi,
        alsoOn: contig.alsoOn,
        alsoOnMore: contig.alsoOnMore,
        alsoAt,
      },
      openings,
    ),
  }
}

interface LanePlacement {
  group: MultiWayGroup
  center: number
  orientation: number
  bp: number
  // the run's say in where the lane sits: one per gene on a gene table, its bp
  // on an alignment, as in the contig vote, so a lane aligns on its many short
  // orthologs and not on one long gene
  weight: number
}

function lanePlacements(
  groups: MultiWayGroup[],
  assemblyName: string,
  frame: RowFrame,
): LanePlacement[] {
  const out: LanePlacement[] = []
  for (const group of groups) {
    for (const run of groupRunsOnRow(group, assemblyName, frame)) {
      const bp = Math.max(run.max - run.min, 1)
      out.push({
        group,
        center: (run.min + run.max) / 2,
        orientation: run.orientation,
        bp,
        weight: voteEvidence(isNamedRecord(group.feature), bp),
      })
    }
  }
  return out
}

/** what a lane is read against: the anchor, or the lane drawn before it */
interface LaneReference {
  /** px of each group's centre */
  x: ReadonlyMap<string, number>
  /** whether the group's anchor stretch is drawn right to left */
  turned: (groupKey: string) => boolean
}

function laneReference(
  placements: LanePlacement[],
  frame: RowFrame,
  width: number,
): LaneReference {
  const heaviest = new Map<string, LanePlacement>()
  for (const p of placements) {
    const held = heaviest.get(p.group.key)
    if (!held || p.bp > held.bp) {
      heaviest.set(p.group.key, p)
    }
  }
  return {
    x: new Map(
      [...heaviest].map(([key, p]) => [key, rowFrameX(frame, p.center, width)]),
    ),
    turned: key => {
      const reversed = heaviest.get(key)!.orientation < 0
      return frame.flipped !== reversed
    },
  }
}

function orientationVote(
  reference: LaneReference,
  lane: LanePlacement[],
  minShared: number,
) {
  const columns = new Map<number, LanePlacement[]>()
  const shared = new Set<string>()
  const centers = new Set<number>()
  for (const p of lane) {
    const x = reference.x.get(p.group.key)
    if (x !== undefined) {
      shared.add(p.group.key)
      centers.add(p.center)
      const column = columns.get(x)
      if (column) {
        column.push(p)
      } else {
        columns.set(x, [p])
      }
    }
  }
  if (shared.size < minShared) {
    return undefined
  }
  const runs = [...columns].sort(([a], [b]) => a - b).map(([, r]) => r)
  // an array pairs no base, so its strand speaks only for a lane of arrays
  const arraysAlone = runs.flat().every(p => isArrayRecord(p.group.feature))
  const { total, backwards } = weightedPairs(runs, p => {
    const { feature, key } = p.group
    const reversed = p.orientation < 0
    return isNamedRecord(feature) || (isArrayRecord(feature) && !arraysAlone)
      ? undefined
      : reversed !== reference.turned(key)
  })
  const share = total > 0 ? backwards / total : 0.5
  return {
    share,
    // the copies of a tandem array sit at one place on the other lane
    positions: Math.min(columns.size, centers.size),
    backwards: share === 0.5 ? undefined : share > 0.5,
  }
}

/**
 * The weight of the pairs of runs that the reference and the lane both put in
 * an order, and of those the two order oppositely. `columns` are the runs at
 * each reference px, left to right. A run also pairs with itself where
 * `runsBackwards` says which way its bases run.
 */
function weightedPairs(
  columns: LanePlacement[][],
  runsBackwards: (p: LanePlacement) => boolean | undefined,
) {
  const centers = new Set(columns.flat().map(r => r.center))
  const rankOf = new Map(
    [...centers].sort((a, b) => a - b).map((center, i) => [center, i + 1]),
  )
  // a Fenwick tree over the centers' ranks sums the earlier weight below a run
  const tree = new Float64Array(rankOf.size + 1)
  const upTo = (rank: number) => {
    let sum = 0
    for (let i = rank; i > 0; i -= i & -i) {
      sum += tree[i]!
    }
    return sum
  }
  let seen = 0
  let total = 0
  let backwards = 0
  for (const column of columns) {
    for (const run of column) {
      const rank = rankOf.get(run.center)!
      const { weight } = run.group
      const before = upTo(rank - 1)
      const after = seen - upTo(rank)
      total += weight * (before + after)
      backwards += weight * after
      const turned = runsBackwards(run)
      if (turned !== undefined) {
        const own = weight ** 2 / 2
        total += own
        backwards += turned ? own : 0
      }
    }
    for (const { center, group } of column) {
      for (let i = rankOf.get(center)!; i < tree.length; i += i & -i) {
        tree[i]! += group.weight
      }
      seen += group.weight
    }
  }
  return { total, backwards }
}

function decideOrientation(
  fitted: boolean,
  vote: { share: number; backwards?: boolean; enough: boolean } | undefined,
  incumbent: boolean | undefined,
) {
  const held = incumbent ?? fitted
  if (
    vote?.backwards === undefined ||
    vote.backwards === held ||
    !vote.enough
  ) {
    return held
  }
  if (incumbent === undefined) {
    return vote.backwards
  }
  const share = vote.backwards ? vote.share : 1 - vote.share
  return share >= NEARLY_ALL ? vote.backwards : incumbent
}

/**
 * The value at the halfway point of the summed weights: each sample counts its
 * weight, one per gene on a gene table and its bp on an alignment.
 */
function weightedMedian(samples: { value: number; weight: number }[]) {
  const sorted = [...samples].sort((a, b) => a.value - b.value)
  const total = sorted.reduce((sum, s) => sum + s.weight, 0)
  let acc = 0
  for (const sample of sorted) {
    acc += sample.weight
    if (acc >= total / 2) {
      return sample.value
    }
  }
  return 0
}

// Unclamped, so part of the fit can fall off an edge and homologs line up.
// Bounding the shift by the bulk was tried: it held the E. coli operon lanes
// off their alignment to keep edge genes in view.
function alignFrameTo(
  reference: LaneReference,
  lane: LanePlacement[],
  frame: RowFrame,
  width: number,
): RowFrame {
  const shift =
    ((frame.flipped ? 1 : -1) *
      offsetFrom(reference, lane, frame, width) *
      (frame.max - frame.min)) /
    width
  return shift
    ? { ...frame, min: frame.min + shift, max: frame.max + shift }
    : frame
}

/** px the reference draws the lane's shared groups right of `frame`; 0 if none */
function offsetFrom(
  reference: LaneReference,
  lane: LanePlacement[],
  frame: RowFrame,
  width: number,
) {
  const samples = lane.flatMap(p => {
    const x = reference.x.get(p.group.key)
    return x === undefined
      ? []
      : [{ value: x - rowFrameX(frame, p.center, width), weight: p.weight }]
  })
  return samples.length ? weightedMedian(samples) : 0
}

function holdsFit(frame: RowFrame, rung: number) {
  const openings = frameOpenings(frame)
  const slack = (OVERHANG * (frame.max - frame.min)) / rung
  return (
    openedBp(openings, frame.fitMin, true) >= frame.min - slack &&
    openedBp(openings, frame.fitMax) <= frame.max + slack
  )
}

/** a piece lane draws all of its piece */
function holdingFit(frame: RowFrame): RowFrame {
  const openings = frameOpenings(frame)
  const lo = openedBp(openings, frame.fitMin, true)
  const hi = openedBp(openings, frame.fitMax)
  const span = frame.max - frame.min
  const min =
    hi - lo > span
      ? (lo + hi) / 2 - span / 2
      : Math.min(Math.max(frame.min, hi - span), lo)
  return { ...frame, min, max: min + span }
}

function weightInside(placements: LanePlacement[], frame: RowFrame) {
  const openings = frameOpenings(frame)
  let inside = 0
  for (const p of placements) {
    const center = openedBp(openings, p.center)
    if (center >= frame.min && center <= frame.max) {
      inside += p.weight
    }
  }
  return inside
}

/** `pivotPx` and `unitBp` are the view's live pivot px and visible span. */
export function frameFromDecision(
  d: LaneDecision,
  pivotPx: number,
  unitBp: number,
  width: number,
  anchorReversed = false,
  openings: readonly LaneOpening[] = [],
): RowFrame {
  const span = d.rung * unitBp
  const bpPerPx = span / width
  const flipped = d.flipped !== anchorReversed
  const pivot = openedOfLanePoint(openings, pivotOf(d))
  const min = flipped
    ? pivot - (width - pivotPx) * bpPerPx
    : pivot - pivotPx * bpPerPx
  return withOpenings(
    {
      refName: d.refName,
      min,
      max: min + span,
      flipped,
      fitMin: d.fitMin,
      fitMax: d.fitMax,
      alsoOn: d.alsoOn,
      alsoOnMore: d.alsoOnMore,
      alsoAt: d.alsoAt,
      ...(d.span ? { span: d.span } : {}),
    },
    openings,
  )
}

export interface DecideLaneFramesOpts {
  groups: MultiWayGroup[]
  /** outward from the anchor, each voting against the one before it */
  assemblyNames: string[]
  // px of each group's centre on the anchor lane
  anchorX: Map<string, number>
  /** by group, where a view shows regions both ways; else `anchorReversed` */
  anchorTurned?: LaneReference['turned']
  anchorCoordOf: (group: MultiWayGroup) => AnchorCoord
  pxOfAnchor: (coord: AnchorCoord) => number | undefined
  unitBp: number
  width: number
  anchorReversed?: boolean
  previous: ReadonlyMap<string, LaneDecision | undefined>
  /** each naming its lane as `assemblyNames` spells it */
  pins?: readonly LanePin[]
  frozen?: ReadonlyMap<string, LaneDecision>
  /** read off every fetched group, so a hole does not wait on the viewport */
  openingsOf: OpeningsOf
  /** each lane votes and aligns against the anchor alone, not the lane before it */
  vsAnchor?: boolean
}

/**
 * A lane that held returns its previous object, so a caller compares by
 * identity.
 */
export function decideLaneFrames({
  groups: allGroups,
  assemblyNames,
  anchorX,
  anchorCoordOf,
  pxOfAnchor,
  unitBp,
  width,
  anchorReversed = false,
  anchorTurned = () => anchorReversed,
  previous,
  pins = [],
  frozen,
  openingsOf,
  vsAnchor = false,
}: DecideLaneFramesOpts) {
  const out = new Map<string, LaneDecision | undefined>()
  if (unitBp <= 0 || width <= 0) {
    for (const assemblyName of assemblyNames) {
      out.set(assemblyName, undefined)
    }
    return out
  }
  const anchor: LaneReference = { x: anchorX, turned: anchorTurned }
  let upper = anchor
  const byLane = groupsByLane(allGroups)
  for (const [i, assemblyName] of assemblyNames.entries()) {
    const groups = byLane.get(assemblyName) ?? []
    const kept = frozen?.get(assemblyName)
    const keptPx = kept && pxOfAnchor(kept.pivotAnchor)
    if (kept && keptPx !== undefined) {
      out.set(assemblyName, kept)
      if (!vsAnchor && i + 1 < assemblyNames.length) {
        const frame = frameFromDecision(
          kept,
          keptPx,
          unitBp,
          width,
          anchorReversed,
          openingsOf(assemblyName, kept.refName, kept.flipped),
        )
        upper = laneReference(
          lanePlacements(groups, assemblyName, frame),
          frame,
          width,
        )
      }
      continue
    }
    const placePin = placePinOf(pins, assemblyName)
    const prev = unlessReleased(previous.get(assemblyName), placePin)
    const fit = fitLane(
      groups,
      assemblyName,
      unitBp,
      prev,
      placePin,
      openingsOf,
    )
    if (fit === undefined) {
      out.set(assemblyName, undefined)
      continue
    }
    const fitted = fit.frame
    const placements = lanePlacements(groups, assemblyName, fitted)
    // the vote reads screen px; the decision is against the anchor's order
    const upperVote = orientationVote(
      upper,
      placements,
      MIN_SHARED_FOR_ORIENTATION,
    )
    const reference = upperVote ? upper : anchor
    // one alignment can fill the window, where a few genes are a few points
    const alignments = placements.some(p => !isNamedRecord(p.group.feature))
    const vote =
      upperVote ??
      orientationVote(
        anchor,
        placements,
        alignments ? 1 : MIN_SHARED_FOR_ORIENTATION,
      )
    const voted = decideOrientation(
      fitted.flipped,
      vote && {
        enough: alignments || vote.positions >= MIN_POSITIONS_TO_SWITCH,
        share: anchorReversed ? 1 - vote.share : vote.share,
        backwards:
          vote.backwards === undefined
            ? undefined
            : vote.backwards !== anchorReversed,
      },
      prev?.orientationPinned ? undefined : prev?.flipped,
    )
    const flipPin = flipPinOf(pins, assemblyName)
    const orientationPinned = flipPin?.refName === fitted.refName
    const relativeFlipped = orientationPinned ? flipPin.flipped : voted
    const drawn =
      relativeFlipped === fitted.flipped
        ? fit
        : (fitLane(
            groups,
            assemblyName,
            unitBp,
            prev,
            placePin,
            openingsOf,
            relativeFlipped,
          ) ?? fit)
    const { rung, pinned: onPin } = drawn
    const drawnPlacements =
      drawn === fit
        ? placements
        : lanePlacements(groups, assemblyName, drawn.frame)
    const oriented = {
      ...drawn.frame,
      flipped: relativeFlipped !== anchorReversed,
    }
    const lined = alignFrameTo(reference, drawnPlacements, oriented, width)
    const aligned = isPieceLane(assemblyName) ? holdingFit(lined) : lined

    let decision: LaneDecision | undefined
    let decisionPx: number | undefined
    const held =
      prev &&
      prev.refName === aligned.refName &&
      prev.flipped === relativeFlipped
        ? prev
        : undefined
    const heldPx = held && pxOfAnchor(held.pivotAnchor)
    if (held && heldPx !== undefined) {
      const carried = {
        ...held,
        rung,
        pinned: onPin,
        orientationPinned,
        fitMin: aligned.fitMin,
        fitMax: aligned.fitMax,
        alsoOn: aligned.alsoOn,
        alsoOnMore: aligned.alsoOnMore,
        alsoAt: aligned.alsoAt,
      }
      const heldFrame = frameFromDecision(
        carried,
        heldPx,
        unitBp,
        width,
        anchorReversed,
        frameOpenings(aligned),
      )
      if (
        weightInside(drawnPlacements, heldFrame) >=
          HOLD_COVERAGE * weightInside(drawnPlacements, aligned) &&
        Math.abs(offsetFrom(reference, drawnPlacements, heldFrame, width)) <=
          HOLD_DRIFT * width &&
        (!isPieceLane(assemblyName) || holdsFit(heldFrame, rung))
      ) {
        decision = compareStructural(held, carried) ? held : carried
        decisionPx = heldPx
      }
    }
    if (!decision) {
      const pivot = drawnPlacements
        .map(p => ({ group: p.group, x: anchorX.get(p.group.key) }))
        .filter(
          (p): p is { group: MultiWayGroup; x: number } => p.x !== undefined,
        )
        .sort((a, b) => Math.abs(a.x - width / 2) - Math.abs(b.x - width / 2))
        .map(({ group }) => {
          const coord = anchorCoordOf(group)
          return { coord, px: pxOfAnchor(coord) }
        })
        .find(
          (p): p is { coord: AnchorCoord; px: number } => p.px !== undefined,
        )
      if (pivot) {
        const lanePivot = lanePointOfOpened(
          frameOpenings(aligned),
          openedAtX(aligned, pivot.px, width),
        )
        decision = {
          refName: aligned.refName,
          flipped: relativeFlipped,
          rung,
          pivotAnchor: pivot.coord,
          pivotLaneBp: lanePivot.bp,
          pivotInHoleBp: lanePivot.inHole,
          fitMin: aligned.fitMin,
          fitMax: aligned.fitMax,
          alsoOn: aligned.alsoOn,
          alsoOnMore: aligned.alsoOnMore,
          alsoAt: aligned.alsoAt,
          pinned: onPin,
          orientationPinned,
        }
        if (prev && compareStructural(prev, decision)) {
          decision = prev
        }
        decisionPx = pivot.px
      }
    }
    out.set(assemblyName, decision)
    if (!vsAnchor && i + 1 < assemblyNames.length) {
      const frame =
        decision && decisionPx !== undefined
          ? frameFromDecision(
              decision,
              decisionPx,
              unitBp,
              width,
              anchorReversed,
              frameOpenings(aligned),
            )
          : aligned
      upper = laneReference(
        lanePlacements(groups, assemblyName, frame),
        frame,
        width,
      )
    }
  }
  return out
}

export function sameDecisions(
  a: ReadonlyMap<string, LaneDecision | undefined>,
  b: ReadonlyMap<string, LaneDecision | undefined>,
) {
  if (a.size !== b.size) {
    return false
  }
  for (const [key, value] of a) {
    if (!b.has(key) || b.get(key) !== value) {
      return false
    }
  }
  return true
}
