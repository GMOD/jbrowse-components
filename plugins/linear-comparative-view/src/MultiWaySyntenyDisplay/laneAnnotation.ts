import { getConfAssemblyNamesOrNone } from '@jbrowse/core/util/tracks'
import { isSyntenyTrack } from '@jbrowse/synteny-core'

import type { AnyTrackConfig } from '@jbrowse/core/configuration'

// Ranked, not a set: a flat set would pick a BED repeat track over GFF3 genes.
const ANNOTATION_ADAPTER_RANK = [
  ['Gff3Adapter', 'Gff3TabixAdapter'],
  ['GtfAdapter', 'GtfTabixAdapter'],
  ['BigBedAdapter', 'BedTabixAdapter', 'BedAdapter'],
  ['NCListAdapter', 'FromConfigAdapter', 'SPARQLAdapter'],
]

/** lower is better; `undefined` for a type that is not gene annotation */
export function annotationRank(type: string | undefined) {
  if (type === undefined) {
    return undefined
  }
  const rank = ANNOTATION_ADAPTER_RANK.findIndex(tier => tier.includes(type))
  return rank < 0 ? undefined : rank
}

export interface LaneGeneTracksInputs {
  lanes: readonly string[]
  keyOf: (lane: string) => string
  tracks: Iterable<AnyTrackConfig>
  namedTracks: (key: string) => AnyTrackConfig[]
  takesFallback?: (lane: string) => boolean
  /** an unnamed track taken only where no other is, whatever its format */
  isAdded?: (track: AnyTrackConfig) => boolean
}

/**
 * A track's rank as a lane's unnamed gene track; `undefined` for an adapter
 * that is no gene annotation, or a BED one whose `geneHeuristic` is off,
 * under that name or v4's, since a track entry is as its config wrote it
 */
function fallbackRank(track: AnyTrackConfig) {
  const adapter = track.adapter as
    | {
        type?: unknown
        geneHeuristic?: { enabled?: unknown }
        disableGeneHeuristic?: unknown
      }
    | undefined
  const enabled =
    adapter?.geneHeuristic?.enabled ?? adapter?.disableGeneHeuristic !== true
  return enabled === false
    ? undefined
    : annotationRank(
        typeof adapter?.type === 'string' ? adapter.type : undefined,
      )
}

/**
 * Each lane's gene track, keyed by the lane's own spelling: the one the
 * config names for its genome, else, where `takesFallback` allows, the
 * best-ranked single-assembly annotation track.
 */
export function laneGeneTracksOf({
  lanes,
  keyOf,
  tracks,
  namedTracks,
  takesFallback = () => true,
  isAdded = () => false,
}: LaneGeneTracksInputs) {
  const lanesByKey = new Map<string, string[]>()
  for (const lane of lanes) {
    const key = keyOf(lane)
    lanesByKey.set(key, [...(lanesByKey.get(key) ?? []), lane])
  }
  const best = new Map<string, { rank: number; track: AnyTrackConfig }>()
  for (const track of tracks) {
    const names = getConfAssemblyNamesOrNone(track)
    const formatRank = fallbackRank(track)
    if (names.length === 1 && formatRank !== undefined) {
      const key = keyOf(names[0]!)
      const held = best.get(key)
      const rank =
        formatRank + (isAdded(track) ? ANNOTATION_ADAPTER_RANK.length : 0)
      if (lanesByKey.has(key) && (held === undefined || rank < held.rank)) {
        best.set(key, { rank, track })
      }
    }
  }
  const out = new Map<string, AnyTrackConfig>()
  for (const [key, keyLanes] of lanesByKey) {
    // one table may hold every genome's genes; a synteny track lists several
    // genomes too, and holds none
    const named = namedTracks(key).find(t => !isSyntenyTrack(t))
    for (const lane of keyLanes) {
      const track =
        named ?? (takesFallback(lane) ? best.get(key)?.track : undefined)
      if (track) {
        out.set(lane, track)
      }
    }
  }
  return out
}
