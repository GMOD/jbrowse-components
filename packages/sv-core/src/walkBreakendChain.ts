import { unwrapFeature } from '@jbrowse/core/util/simpleFeature'

import { junctionEnds, junctionFlipsPanel, toCanonicalRefName } from './util.ts'

import type { Assembly } from '@jbrowse/core/assemblyManager/assembly'
import type { Feature } from '@jbrowse/core/util'

/**
 * One junction, reduced to what a chain walk needs: its two ends, and the record
 * ids that tell "the way I came" from another junction at the same locus.
 *
 * **Both refNames are canonical**; build one only with `junctionFromFeature`.
 * The walk compares refNames, `findJunctionsNear` turns a stop into an RPC
 * region, and `navToMultiLevelBreak` looks a stop up in `assembly.regions`.
 */
export interface Junction {
  id?: string
  mateId?: string
  refName: string
  pos: number
  mateRefName: string
  matePos: number
  /**
   * Ids of the caller's assembly contigs supporting this junction (GRIDSS
   * `BEID`, Esvee `ASMID`). Two junctions sharing one were phased cis.
   */
  assemblyIds?: string[]
  /** which way the sequence each end keeps runs: 1 right, -1 left, 0 unknown */
  keeps?: number
  mateKeeps?: number
  /** the caller's FILTER rejected the record, so it is no way onward */
  filtered?: boolean
}

/** A stop on the chain: one panel of the split view. */
export interface ChainStop {
  refName: string
  pos: number
  /** see `PanelStop`; set on every stop but the first */
  flip?: boolean
  /** see `PanelStop`; the first stop's is the one read */
  keeps?: number
  /** id of the junction crossed to arrive here; undefined for the first stop */
  viaId?: string
}

/**
 * The caller's read of the callset the starting record came from. Supplying one
 * opts an entry point into chain walking; without it a launch opens the record's
 * two ends.
 */
export type FindJunctionsNear = (region: {
  refName: string
  start: number
  end: number
}) => Promise<Junction[]>

/**
 * How close two different junctions' breakends have to be to leave from one
 * locus. They sit either side of the short piece of sequence the rearrangement
 * kept there, so the gap is that piece, not caller jitter: COLO829's der(3)
 * triangle has 182-457 bp gaps. Keep it well under the 5 kb default panel
 * window so a hop lands inside the panel it came from.
 */
export const BREAKEND_COLOCATION_BP = 1000

/**
 * The junction an SV record describes, or undefined when it names no other end
 * (a single breakend, a symbolic ALT with no END, a plain SNV) or when either
 * end is on a contig the assembly lacks. Ends come from `junctionEnds`, as the
 * split-view launchers' do, and both refNames are canonicalized here.
 *
 * `id` is the VCF ID only where MATEID pairs records by it; elsewhere names are
 * not unique (BEDPE `.`, STAR-Fusion rows of one gene pair). The feature is
 * unwrapped because a `jexlFeatureProxy`'s `id` is the data field, not the
 * method.
 */
export function junctionFromFeature(
  proxiedOrRaw: Feature,
  assembly: Assembly,
): Junction | undefined {
  const feature = unwrapFeature(proxiedOrRaw)
  const ends = junctionEnds(feature)
  if (!ends) {
    return undefined
  }
  const info = feature.get('INFO') as Record<string, unknown> | undefined
  const mateId = (info?.MATEID as string[] | undefined)?.[0]
  const assemblyIds = [
    ...((info?.BEID as string[] | undefined) ?? []),
    ...((info?.ASMID as string[] | undefined) ?? []),
  ]
  const filter = feature.get('FILTER') as string | string[] | undefined
  const f = toCanonicalRefName(assembly)
  const refName = f(ends.own.refName)
  const mateRefName = f(ends.mate.refName)
  return assembly.getRegionForRefName(refName) &&
    assembly.getRegionForRefName(mateRefName)
    ? {
        id: mateId === undefined ? feature.id() : feature.get('name'),
        ...(mateId !== undefined && { mateId }),
        ...(assemblyIds.length > 0 && { assemblyIds }),
        ...([filter ?? []].flat().some(v => v !== 'PASS' && v !== '.') && {
          filtered: true,
        }),
        refName,
        pos: ends.own.pos,
        keeps: ends.own.keeps,
        mateRefName,
        matePos: ends.mate.pos,
        mateKeeps: ends.mate.keeps,
      }
    : undefined
}

function near(a: number, b: number, tolerance: number) {
  return Math.abs(a - b) <= tolerance
}

function sameLocus(
  a: { refName: string; pos: number },
  b: { refName: string; pos: number },
  tolerance: number,
) {
  return a.refName === b.refName && near(a.pos, b.pos, tolerance)
}

interface JunctionEndAt {
  pos: number
  keeps: number
}

// The end of `j` at `stop`: stops are built from junction ends, so it is the
// nearer of the two.
function endAt(j: Junction, stop: { refName: string; pos: number }) {
  const distance = (refName: string, pos: number) =>
    refName === stop.refName ? Math.abs(pos - stop.pos) : Infinity
  return distance(j.refName, j.pos) <= distance(j.mateRefName, j.matePos)
    ? { pos: j.pos, keeps: j.keeps ?? 0 }
    : { pos: j.matePos, keeps: j.mateKeeps ?? 0 }
}

// Breakpoint placement and junction microhomology run to a few dozen bases.
const JUNCTION_OVERLAP_BP = 50

// Whether a molecule that arrived by `arrival` can leave by `leaves`: the
// departing end keeps the opposite way and sits on the arrival's kept side. An
// unknown kept side is not held to either.
function continues(arrival: JunctionEndAt, leaves: JunctionEndAt) {
  return (
    arrival.keeps === 0 ||
    leaves.keeps === 0 ||
    (leaves.keeps === -arrival.keeps &&
      (leaves.pos - arrival.pos) * arrival.keeps >= -JUNCTION_OVERLAP_BP)
  )
}

/**
 * The locus a stop was reached FROM: the end of the arrival junction that is not
 * this stop. Which end the walk came in on belongs to the hop, not the record.
 */
function arrivedFrom(
  arrivedBy: Junction,
  stop: { refName: string; pos: number },
  tolerance: number,
) {
  const mateEnd = { refName: arrivedBy.mateRefName, pos: arrivedBy.matePos }
  return sameLocus(arrivedBy, stop, tolerance)
    ? mateEnd
    : { refName: arrivedBy.refName, pos: arrivedBy.pos }
}

/**
 * Which junction the chain leaves this stop by, given every junction with an end
 * at it. Pure, and the whole of the walk's judgment.
 *
 * Returns `undefined`, ending the chain, when:
 *
 * - nothing else is here
 * - the only continuation returns to a stop already on the chain (a closed
 *   cycle)
 * - more than one destination is open: the records cannot say which molecule
 *   carries which, so the walk does not guess — unless exactly one shares an
 *   assembly contig (`assemblyIds`) with the arrival junction. ADR-140
 */
export function nextJunctionFrom({
  stop,
  arrivedBy,
  candidates,
  visited,
  tolerance = BREAKEND_COLOCATION_BP,
}: {
  stop: { refName: string; pos: number }
  /** the junction crossed to reach `stop`, whose own record is not a way onward */
  arrivedBy?: Junction
  /** every junction with an end near `stop`, in any order */
  candidates: Junction[]
  /** stops already on the chain, `stop` included */
  visited: { refName: string; pos: number }[]
  tolerance?: number
}):
  | {
      junction: Junction
      next: { refName: string; pos: number }
      /** the end the junction leaves `stop` by, and the end it enters `next` by */
      leaves: { keeps: number }
      enters: { keeps: number }
    }
  | undefined {
  const onward = candidates.flatMap(j => {
    const fromThisEnd = sameLocus(j, stop, tolerance)
    const fromMateEnd = sameLocus(
      { refName: j.mateRefName, pos: j.matePos },
      stop,
      tolerance,
    )
    const next = fromThisEnd
      ? { refName: j.mateRefName, pos: j.matePos }
      : fromMateEnd
        ? { refName: j.refName, pos: j.pos }
        : undefined
    const leaves = fromThisEnd
      ? { pos: j.pos, keeps: j.keeps ?? 0 }
      : { pos: j.matePos, keeps: j.mateKeeps ?? 0 }
    const enters = fromThisEnd ? (j.mateKeeps ?? 0) : (j.keeps ?? 0)
    return next === undefined
      ? []
      : [{ junction: j, next, leaves, enters: { keeps: enters } }]
  })
  const arrival = arrivedBy === undefined ? undefined : endAt(arrivedBy, stop)

  const arrivalIds = new Set(
    [arrivedBy?.id, arrivedBy?.mateId].filter(id => id !== undefined),
  )
  // Beyond `visited`, this catches one junction filed twice a kilobase apart,
  // as merging two callers gives.
  const cameFrom =
    arrivedBy === undefined
      ? undefined
      : arrivedFrom(arrivedBy, stop, tolerance)
  const fresh = onward.filter(
    o =>
      o.junction.filtered !== true &&
      (arrival === undefined || continues(arrival, o.leaves)) &&
      // not the record we arrived on, nor its own mate record: a reciprocal
      // pair is one junction written twice and both spellings sit at this locus
      (o.junction.id === undefined || !arrivalIds.has(o.junction.id)) &&
      // and not a second copy of the arrival junction filed under other ids,
      // which is what a callset with no MATEID gives instead
      (cameFrom === undefined || !sameLocus(o.next, cameFrom, tolerance)),
  )
  const open = fresh.filter(
    o => !visited.some(v => sameLocus(o.next, v, tolerance)),
  )
  // Ambiguity counts open destinations, not records: a reciprocal pair is one
  // junction written twice, and a branch back into the chain is no second answer.
  const destinations: typeof open = []
  for (const o of open) {
    if (!destinations.some(d => sameLocus(d.next, o.next, tolerance))) {
      destinations.push(o)
    }
  }
  if (destinations.length === 1) {
    return destinations[0]
  }
  const arrivalContigs = new Set(arrivedBy?.assemblyIds ?? [])
  const phased = destinations.filter(d =>
    open.some(
      o =>
        sameLocus(o.next, d.next, tolerance) &&
        (o.junction.assemblyIds ?? []).some(id => arrivalContigs.has(id)),
    ),
  )
  return phased.length === 1 ? phased[0] : undefined
}

/**
 * Walk a chain of co-located junctions outward from one, both ways, and return
 * the stops a breakpoint split view should show. Always at least two: the
 * record's own two ends. Stops past the mate end are walked first and fill
 * `maxStops` first; stops past the record's own end go in front.
 *
 * `findJunctionsNear` is the caller's read of the same callset; the walk does
 * no fetching, so `nextJunctionFrom` stays pure.
 *
 * A hop needs a record with an end at the stop. A coordinate-indexed query
 * returns only records filed at it, so a junction written once, at its other
 * end, is not found: the walk relies on reciprocal BND pairs or adapters that
 * file a row under both contigs (`BedpeAdapter`, `StarFusionAdapter`); see
 * `makeFindJunctionsNear`.
 *
 * `maxStops` bounds dense callsets: every stop is another panel dividing the
 * same viewport height.
 */
export async function walkBreakendChain({
  start,
  findJunctionsNear,
  tolerance = BREAKEND_COLOCATION_BP,
  maxStops = 4,
}: {
  start: Junction
  findJunctionsNear: FindJunctionsNear
  tolerance?: number
  maxStops?: number
}): Promise<ChainStop[]> {
  const stops: ChainStop[] = [
    { refName: start.refName, pos: start.pos, keeps: start.keeps },
    {
      refName: start.mateRefName,
      pos: start.matePos,
      viaId: start.id,
      flip: junctionFlipsPanel(start.keeps ?? 0, start.mateKeeps ?? 0),
    },
  ]
  // `viaId` is the junction crossed to arrive reading top to bottom, so a stop
  // unshifted to the front hands its junction to the old head.
  const extend = async (backwards: boolean) => {
    let arrivedBy = start
    while (stops.length < maxStops) {
      const stop = backwards ? stops[0]! : stops.at(-1)!
      const candidates = await findJunctionsNear({
        refName: stop.refName,
        start: Math.max(0, stop.pos - tolerance),
        end: stop.pos + tolerance + 1,
      })
      const hop = nextJunctionFrom({
        stop,
        arrivedBy,
        candidates,
        visited: stops,
        tolerance,
      })
      if (!hop) {
        break
      }
      if (backwards) {
        // the new head is left of `stop`, so it leaves and `stop` is entered
        stop.viaId = hop.junction.id
        stop.flip = junctionFlipsPanel(hop.enters.keeps, hop.leaves.keeps)
        stops.unshift({ ...hop.next, keeps: hop.enters.keeps })
      } else {
        stops.push({
          ...hop.next,
          viaId: hop.junction.id,
          flip: junctionFlipsPanel(hop.leaves.keeps, hop.enters.keeps),
        })
      }
      arrivedBy = hop.junction
    }
  }
  await extend(false)
  await extend(true)
  return stops
}
