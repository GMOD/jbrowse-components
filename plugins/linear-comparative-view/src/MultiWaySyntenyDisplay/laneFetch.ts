import { adapterConfigCacheKey } from '@jbrowse/core/data_adapters/dataAdapterCache'

import { lanePairKey } from './alignmentOps.ts'
import { laneGenome } from './copyLane.ts'
import { laneGeneFilter, laneGeneSettings } from './geneGlyph.ts'

import type { LaneLinks } from './alignmentOps.ts'
import type { LaneGene, LaneGeneSettings } from './geneGlyph.ts'
import type { FetchRegion } from './layoutMultiWay.ts'
import type { TrackConfigEntry } from '@jbrowse/core/configuration'
import type { Feature } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { LodTier } from '@jbrowse/synteny-core'

/**
 * What a lane's fetches ask for: `regions` its genes, `stripRegions` its lane
 * tracks, and `spanBp` the lane bp the screen shows, which the strips' byte
 * budget is for.
 */
export interface LaneWindow {
  regions: FetchRegion[]
  stripRegions: FetchRegion[]
  spanBp: number
  bpPerPx: number
}

export interface LanePair {
  upper: string
  lower: string
  key: string
  /** the upper lane's row in the stack */
  row: number
}

/** each adjacent pair of mate lanes in `order`, the stack top down */
export function lanePairsOf(
  order: readonly string[],
  anchor: string,
): LanePair[] {
  return order.slice(1).flatMap((lower, row) => {
    const upper = order[row]!
    return upper === anchor || lower === anchor
      ? []
      : [{ upper, lower, key: lanePairKey(upper, lower), row }]
  })
}

/** `lane` keys the held map; `assemblyName` is the genome the lane draws. */
export interface LaneFetchSpec {
  lane: string
  key: string
  assemblyName: string
}

export interface LaneGenesFetchSpec extends LaneFetchSpec {
  adapterConfig: Record<string, unknown>
  regions: FetchRegion[]
  settings: LaneGeneSettings
  filter: FieldPredicate[]
  withParts?: boolean
}

/**
 * `assemblyName` is the upper lane; with `onAnchor`, `regions` are the
 * anchor's window.
 */
export interface LaneLinksFetchSpec extends LaneFetchSpec {
  lowerAssembly: string
  regions: FetchRegion[]
  onAnchor: boolean
  lodTier: LodTier
}

export interface LaneGroupsFetchSpec extends LaneFetchSpec {
  regions: FetchRegion[]
  lodTier: LodTier
}

/** a failed fetch holds its empty result and the error, so it is not refetched */
export interface HeldLane {
  key: string
  error?: unknown
}

export interface HeldLaneGroups extends HeldLane {
  features: Feature[]
}

export interface HeldLaneGenes extends HeldLane {
  genes: LaneGene[]
  withParts?: boolean
}

export interface HeldLaneLinks extends HeldLane, LaneLinks {}

/**
 * `landed` once any run has committed; `landedFor` stamps the specs' own
 * anchor, so a run landing after a re-anchor cannot mark the new anchor
 * covered. `answeredFor` is stamped once a landing leaves no current spec
 * stale; until then a stale spec is still awaited.
 */
export interface LaneFetchState<Held extends HeldLane> {
  held: ReadonlyMap<string, Held>
  landed: boolean
  landedFor?: string
  answeredFor?: string
}

export function unlandedLaneFetch<
  Held extends HeldLane,
>(): LaneFetchState<Held> {
  return { held: new Map(), landed: false }
}

/** Not `length > 1`: an anchor without a gene track has no spec. */
export function specsCoverMate(specs: LaneFetchSpec[], anchor: string) {
  return specs.some(spec => spec.assemblyName !== anchor)
}

export function staleLaneSpecs<Spec extends LaneFetchSpec>(
  specs: Spec[],
  state: LaneFetchState<HeldLane>,
) {
  return specs.filter(spec => state.held.get(spec.lane)?.key !== spec.key)
}

export interface LaneFetchInFlight {
  anchor: string
  asked: ReadonlySet<string>
}

function askedKey(spec: Pick<LaneFetchSpec, 'lane' | 'key'>) {
  return `${spec.lane}|${spec.key}`
}

export function laneFetchInFlight(specs: LaneFetchSpec[], anchor: string) {
  return { anchor, asked: new Set(specs.map(askedKey)) }
}

/**
 * A run in flight answers every stale spec it was asked for, so a lane leaving
 * the list, or coming back, restarts nothing; only something newly stale does.
 */
export function inFlightAnswers(
  inFlight: LaneFetchInFlight | undefined,
  stale: LaneFetchSpec[],
  anchor: string,
) {
  return (
    inFlight?.anchor === anchor &&
    stale.every(spec => inFlight.asked.has(askedKey(spec)))
  )
}

export type KeptLanes = (lane: string, held: HeldLane) => boolean

/** a held answer under any key one of `specs` carries, on whichever lane */
export function keptUnderSpecKeys(specs: readonly LaneFetchSpec[]): KeptLanes {
  const keys = new Set(specs.map(spec => spec.key))
  return (_lane, held) => keys.has(held.key)
}

/** a held answer its own lane's spec among `specs` still asks for */
export function keptUnderLaneSpecs(specs: readonly LaneFetchSpec[]): KeptLanes {
  const asked = new Set(specs.map(askedKey))
  return (lane, held) => asked.has(askedKey({ lane, key: held.key }))
}

/**
 * Drops a lane no spec names, held or fetched, unless `kept` keeps it, as a
 * scrolled-out pair is kept. A held answer to its lane's own spec outlasts one
 * fetched for a window the view has left. A landing that changes nothing
 * returns `state` itself, so no observer wakes.
 */
export function landLaneFetch<Held extends HeldLane>(
  state: LaneFetchState<Held>,
  fetched: ReadonlyMap<string, Held>,
  specs: LaneFetchSpec[],
  anchor: string,
  kept: KeptLanes = () => false,
): LaneFetchState<Held> {
  const current = new Map(specs.map(spec => [spec.lane, spec.key]))
  const named = ([lane, result]: [string, Held]) =>
    current.has(lane) || kept(lane, result)
  const outlasted = ([lane, result]: [string, Held]) => {
    const prev = state.held.get(lane)
    return (
      prev !== undefined &&
      prev.key === current.get(lane) &&
      prev.key !== result.key
    )
  }
  const held = new Map([
    ...[...state.held].filter(named),
    ...[...fetched].filter(entry => named(entry) && !outlasted(entry)),
  ])
  const covers = specsCoverMate(specs, anchor)
  const landedFor = covers ? anchor : state.landedFor
  const answeredFor =
    covers && staleLaneSpecs(specs, { held, landed: true }).length === 0
      ? anchor
      : state.answeredFor
  const unchanged =
    state.landed &&
    landedFor === state.landedFor &&
    answeredFor === state.answeredFor &&
    held.size === state.held.size &&
    [...held].every(([lane, result]) => state.held.get(lane) === result)
  return unchanged ? state : { held, landed: true, landedFor, answeredFor }
}

/** each current spec whose held answer is a failure, with that answer */
export function failedLanesOf<Held extends HeldLane>(
  state: LaneFetchState<Held>,
  specs: readonly LaneFetchSpec[],
) {
  return specs.flatMap(spec => {
    const held = state.held.get(spec.lane)
    return held?.key === spec.key && held.error !== undefined
      ? [[spec, held] as const]
      : []
  })
}

/** drops each failed lane, so the next run asks for it again */
export function forgetFailedLanes<Held extends HeldLane>(
  state: LaneFetchState<Held>,
): LaneFetchState<Held> {
  return {
    ...state,
    held: new Map(
      [...state.held].filter(([, held]) => held.error === undefined),
    ),
  }
}

export function laneFetchAwaits(
  state: LaneFetchState<HeldLane>,
  specs: LaneFetchSpec[],
  anchor: string,
  describing: boolean,
) {
  const covers = specsCoverMate(specs, anchor)
  return (
    (!state.landed && specs.length > 0) ||
    (state.landedFor !== anchor && (describing || covers)) ||
    (state.answeredFor !== anchor &&
      covers &&
      staleLaneSpecs(specs, state).length > 0)
  )
}

export function regionKey(r: FetchRegion) {
  return `${r.refName}:${r.start}-${r.end}`
}

interface LaneGenesSpecInputs {
  windows: ReadonlyMap<string, Pick<LaneWindow, 'regions'>>
  adapters: ReadonlyMap<string, Record<string, unknown>>
  tracks: ReadonlyMap<string, TrackConfigEntry>
  withParts?: boolean
}

export function laneGenesFetchSpecsOf({
  windows,
  adapters,
  tracks,
  withParts,
}: LaneGenesSpecInputs) {
  const specs: LaneGenesFetchSpec[] = []
  for (const [assemblyName, { regions }] of windows) {
    const adapter = adapters.get(assemblyName)
    if (adapter) {
      const entry = tracks.get(assemblyName)
      const settings = laneGeneSettings(entry)
      const filter = laneGeneFilter(entry)
      const source = JSON.stringify({
        trackId: entry?.trackId,
        adapter: adapterConfigCacheKey(adapter),
        settings,
        filter,
        withParts,
      })
      specs.push({
        lane: assemblyName,
        key: `${source}@${regions.map(regionKey).join(',')}`,
        assemblyName: laneGenome(assemblyName),
        adapterConfig: adapter,
        regions,
        settings,
        filter,
        withParts,
      })
    }
  }
  return specs
}

/** what one read of the synteny track's own file, by its key, answers for */
function syntenyReadKey(
  adapterKey: string,
  regions: readonly FetchRegion[],
  lodTier: LodTier,
) {
  return `${adapterKey}@${regions.map(regionKey).join(',')}|${lodTier}`
}

export function laneGroupsFetchSpecsOf(
  adapterConfig: Record<string, unknown>,
  lanes: readonly string[],
  windows: ReadonlyMap<string, Pick<LaneWindow, 'regions'>>,
  lodTier: LodTier,
) {
  const adapterKey = adapterConfigCacheKey(adapterConfig)
  return lanes.flatMap(lane => {
    const regions = windows.get(lane)?.regions
    return regions
      ? [
          {
            lane,
            key: syntenyReadKey(adapterKey, regions, lodTier),
            assemblyName: laneGenome(lane),
            regions,
            lodTier,
          },
        ]
      : []
  })
}

interface LaneLinksSpecInputs {
  adapterConfig: Record<string, unknown>
  pairs: readonly LanePair[]
  windows: ReadonlyMap<string, Pick<LaneWindow, 'regions'>>
  rowFrames: ReadonlyMap<string, unknown>
  anchor: string
  onAnchor: boolean
  lodTier: LodTier
  nearViewport: (upperRow: number, lowerRow: number) => boolean
}

/**
 * One spec per adjacent mate-lane pair whose gutter is on screen or within a
 * screen of it.
 */
export function laneLinksFetchSpecsOf({
  adapterConfig,
  pairs,
  windows,
  rowFrames,
  anchor,
  onAnchor,
  lodTier,
  nearViewport,
}: LaneLinksSpecInputs) {
  const pairRegions = (upper: string, lower: string) => {
    if (onAnchor) {
      return rowFrames.get(upper) && rowFrames.get(lower)
        ? (windows.get(anchor)?.regions ?? [])
        : []
    }
    const upperWindow = windows.get(upper)
    return upperWindow && windows.get(lower) ? upperWindow.regions : []
  }
  const adapterKey = adapterConfigCacheKey(adapterConfig)
  const specs: LaneLinksFetchSpec[] = []
  for (const { upper, lower, key, row } of pairs) {
    const regions = nearViewport(row, row + 1) ? pairRegions(upper, lower) : []
    if (regions.length > 0) {
      specs.push({
        lane: key,
        key: syntenyReadKey(adapterKey, regions, lodTier),
        assemblyName: upper,
        lowerAssembly: lower,
        regions,
        onAnchor,
        lodTier,
      })
    }
  }
  return specs
}

/**
 * Each adjacent pair, by its upper row, that `laneLinksFetchSpecsOf` never asks for
 * because a placed lane's genome is not in the session, with those genomes
 */
export function unheldLanePairsOf({
  pairs,
  rowFrames,
  onAnchor,
  isMissing,
}: {
  pairs: readonly LanePair[]
  rowFrames: ReadonlyMap<string, unknown>
  onAnchor: boolean
  isMissing: (assemblyName: string) => boolean
}) {
  return onAnchor
    ? []
    : pairs.flatMap(({ upper, lower, row }) => {
        const missing = [upper, lower].filter(isMissing)
        return rowFrames.get(upper) && rowFrames.get(lower) && missing.length
          ? [{ row, missing }]
          : []
      })
}

/** a star source's header `anchorAssemblyName` */
export function starAnchorOf(header: unknown) {
  return typeof header === 'object' &&
    header !== null &&
    'anchorAssemblyName' in header &&
    typeof header.anchorAssemblyName === 'string'
    ? header.anchorAssemblyName
    : undefined
}
