import { collectPendingArcsByLane } from './arcChains.ts'
import { collectArcs, resolveArcs, resolveArcsByGroup } from './compute.ts'

import type { WorkerPileupData } from '../../RenderAlignmentDataRPC/types.ts'
import type {
  ArcChainContext,
  ArcRegions,
  ArcSettings,
  ReadEntry,
  RegionInfo,
} from './arcTypes.ts'

export function computeArcsByGroup(
  rawDataByGroup: ReadonlyMap<string, Map<number, WorkerPileupData>>,
  regions: ArcRegions,
  settings: ArcSettings,
) {
  return resolveArcsByGroup(
    collectArcs(rawDataByGroup, regions.loaded, settings),
    regions,
    settings,
  )
}

/**
 * One lane's arcs, cross-region arcs and ticks before they are packed per
 * region. `displayedRegions` defaults to the fetched list (`ArcRegions`).
 */
export function computeArcsFromPileupData(
  rpcDataMap: Map<number, WorkerPileupData>,
  regions: RegionInfo[],
  settings: ArcSettings,
  displayedRegions: RegionInfo[] = regions,
) {
  const { lanes, clusters } = collectArcs(
    new Map([['', rpcDataMap]]),
    regions,
    settings,
  )
  return resolveArcs(
    lanes[0]!.pending,
    settings,
    { loaded: regions, displayed: displayedRegions },
    clusters,
  )
}

/** Every lane's pending arcs in one list. */
export function collectPendingArcs(
  readsByName: Map<string, ReadEntry[]>,
  ctx: ArcChainContext,
) {
  return [...collectPendingArcsByLane(readsByName, ctx).values()].flatMap(
    lane => lane.arcs,
  )
}
