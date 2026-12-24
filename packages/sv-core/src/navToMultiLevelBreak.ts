import { stripTrackIds } from '@jbrowse/core/util'
import { transaction } from 'mobx'

import { awaitLaunchSettled, openOrReuseSplitView } from './openSplitView.ts'
import {
  breakpointBpPerPx,
  getBreakendAssemblyRegions,
  junctionEnds,
  junctionFlipsPanel,
  lastBaseAtMost,
  loadAssemblyRegions,
  makeTitle,
  splitRegionAtPosition,
  toCanonicalRefName,
} from './util.ts'

import type {
  AbstractViewContainer,
  AssemblyHost,
  Feature,
  Region,
} from '@jbrowse/core/util'
import type { TrackSnapshot } from '@jbrowse/core/util/tracks'

/** A locus a stacked launch opens a panel at. */
export interface PanelStop {
  refName: string
  pos: number
  /**
   * The junction crossed to arrive at this stop joins ends that read against
   * each other (an inversion's), so this panel is turned relative to the one
   * before; see `junctionFlipsPanel`. Unset where the route has no orientation
   * to give (an event's loci, which are not a path), and then the panel stays
   * as the one before it.
   */
  flip?: boolean
  /**
   * Which way the sequence this stop keeps runs from it: 1 right, -1 left, 0
   * unknown. Read off the first stop alone, by the one-row launch, which turns
   * the whole route so it reads left to right; stacked panels start forward.
   */
  keeps?: number
}

/** A stop placed on its contig, and whether its window reads backwards. */
export interface PlacedStop {
  pos: number
  region: Region
  turned: boolean
}

/**
 * The loci a launch opens, on the assembly's own contigs: the given stops, or
 * the record's own two ends. Stops arrive in their file's spelling, and one on
 * a contig the assembly lacks gets no place but still passes its turn on. Each
 * stop's turn composes with the one before it, so a third is judged against the
 * second, not the first.
 */
export async function placeStops({
  feature,
  session,
  assemblyName,
  stops,
  startTurned = () => false,
}: {
  feature: Feature
  session: AssemblyHost
  assemblyName: string
  stops?: PanelStop[]
  /** whether the first stop itself is turned */
  startTurned?: (first: PanelStop) => boolean
}): Promise<PlacedStop[]> {
  const { assembly, route } =
    stops !== undefined && stops.length > 0
      ? {
          assembly: await loadAssemblyRegions({ session, assemblyName }),
          route: stops,
        }
      : await getBreakendAssemblyRegions({
          feature,
          session,
          assemblyName,
        }).then(({ assembly, coverage }) => {
          const ends = junctionEnds(feature)
          return {
            assembly,
            route: [
              {
                refName: coverage.refName,
                pos: coverage.pos,
                keeps: ends?.own.keeps,
              },
              {
                refName: coverage.mateRefName,
                pos: coverage.matePos,
                flip:
                  ends && junctionFlipsPanel(ends.own.keeps, ends.mate.keeps),
              },
            ] satisfies PanelStop[],
          }
        })
  const canonical = toCanonicalRefName(assembly)
  let turned = startTurned(route[0]!)
  const placed = route.flatMap(stop => {
    if (stop.flip === true) {
      turned = !turned
    }
    const region = assembly.getRegionForRefName(canonical(stop.refName))
    return region
      ? [{ region, pos: lastBaseAtMost(stop.pos, region), turned }]
      : []
  })
  if (placed.length === 0) {
    throw new Error(
      `regions ${[...new Set(route.map(s => s.refName))].join(', ')} not found in assembly ${assemblyName}`,
    )
  }
  return placed
}

/**
 * The stops in the order given, each folded into the first earlier stop on its
 * contig within `withinBp`, so two ends one window apart share a panel and the
 * route keeps its order. A folded stop sits midway between the ends it holds,
 * and folds in no end that would leave it more than `withinBp` from any of them.
 */
export function mergeStopsWithin(
  stops: PanelStop[],
  withinBp: number,
): PanelStop[] {
  // `turned` is the orientation the route has when it first reaches the panel,
  // the parity of every flip up to there, so a flip folded into an earlier panel
  // still counts for the panels after it.
  const kept: {
    refName: string
    min: number
    max: number
    turned: boolean
  }[] = []
  let turned = false
  for (const { refName, pos, flip } of stops) {
    if (flip === true) {
      turned = !turned
    }
    const near = kept.find(
      k =>
        k.refName === refName &&
        pos >= k.min - withinBp &&
        pos <= k.max + withinBp &&
        Math.max(k.max, pos) - Math.min(k.min, pos) <= 2 * withinBp,
    )
    if (near) {
      near.min = Math.min(near.min, pos)
      near.max = Math.max(near.max, pos)
    } else {
      kept.push({ refName, min: pos, max: pos, turned })
    }
  }
  const oriented = stops.some(s => s.flip !== undefined)
  const keeps = stops[0]?.keeps
  return kept.map((k, i) => ({
    refName: k.refName,
    pos: Math.round((k.min + k.max) / 2),
    ...(i === 0 && keeps !== undefined && { keeps }),
    // each panel is judged against the one before it in the merged list
    ...(oriented && i > 0 && { flip: k.turned !== kept[i - 1]!.turned }),
  }))
}

export async function navToMultiLevelBreak({
  stableViewId,
  feature,
  assemblyName,
  session,
  mirror,
  tracks: viewTracks,
  defaultTrackIds,
  windowSize = 0,
  stops,
}: {
  stableViewId?: string
  feature: Feature
  assemblyName: string
  windowSize?: number
  session: AbstractViewContainer & AssemblyHost
  mirror?: boolean
  /**
   * The tracks every panel is built from. `undefined` (no source view to copy
   * from) lets a relaunch re-navigate the view it already opened; see
   * `openOrReuseSplitView`.
   */
  tracks?: TrackSnapshot[]
  /**
   * Tracks every panel opens when the launcher has no source view. Kept out of
   * `tracks`, which `openOrReuseSplitView` reads as the rebuild signal, so a
   * chord click does not rebuild the view.
   */
  defaultTrackIds?: string[]
  /**
   * The loci to open, one panel each, in chain order, e.g. from
   * `walkBreakendChain` or a split read's junctions. Omit for the record's own
   * two ends.
   */
  stops?: PanelStop[]
}) {
  const panels = await placeStops({ feature, session, assemblyName, stops })

  const { view, reused } = await openOrReuseSplitView({
    session,
    stableViewId,
    tracks: viewTracks,
    defaultTrackIds,
    stillFits: v => v.views.length === panels.length,
    snapshot: tracks => ({
      type: 'BreakpointSplitView',
      displayName: makeTitle(feature),
      views: panels.map((_panel, idx) => ({
        type: 'LinearGenomeView',
        header: { show: false },
        // `mirror` reverses the track order on every other panel, so each
        // pileup faces the panel it connects to
        tracks: stripTrackIds(
          mirror === true && idx % 2 === 1 ? [...tracks].reverse() : tracks,
        ),
      })),
    }),
  })
  if (reused) {
    view.setDisplayName(makeTitle(feature))
  }
  // Contig and window in one transaction: a panel left at whole-contig zoom
  // between them fetches the whole contig.
  await awaitLaunchSettled(view)
  const bpPerPx = breakpointBpPerPx(windowSize, view.views[0]!.width)
  for (const [idx, panel] of panels.entries()) {
    const lgv = view.views[idx]!
    transaction(() => {
      // A turned region lists its high half first, the left of a reversed row.
      const halves = splitRegionAtPosition(
        panel.turned ? { ...panel.region, reversed: true } : panel.region,
        panel.pos,
        assemblyName,
      )
      lgv.setDisplayedRegions(panel.turned ? halves.reverse() : halves)
      lgv.zoomTo(bpPerPx)
      lgv.centerAt(panel.pos, panel.region.refName)
    })
  }
}
