import { stripTrackIds } from '@jbrowse/core/util'
import { transaction } from 'mobx'

import { awaitSplitViewSettled, openOrReuseSplitView } from './openSplitView.ts'
import {
  breakpointBpPerPx,
  getBreakendAssemblyRegions,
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
} from '@jbrowse/core/util'
import type { TrackSnapshot } from '@jbrowse/core/util/tracks'

/** A locus a stacked launch opens a panel at. */
export interface PanelStop {
  refName: string
  pos: number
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
  const kept: { refName: string; min: number; max: number }[] = []
  for (const { refName, pos } of stops) {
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
      kept.push({ refName, min: pos, max: pos })
    }
  }
  return kept.map(k => ({
    refName: k.refName,
    pos: Math.round((k.min + k.max) / 2),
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
  const { assembly, chain } =
    stops !== undefined && stops.length > 0
      ? {
          assembly: await loadAssemblyRegions({ session, assemblyName }),
          chain: stops,
        }
      : await getBreakendAssemblyRegions({
          feature,
          session,
          assemblyName,
        }).then(({ assembly, coverage }) => ({
          assembly,
          chain: [
            { refName: coverage.refName, pos: coverage.pos },
            { refName: coverage.mateRefName, pos: coverage.matePos },
          ],
        }))
  // Stops arrive in their file's spelling; one on a contig the assembly lacks
  // gets no panel.
  const canonical = toCanonicalRefName(assembly)
  const panels = chain.flatMap(stop => {
    const refName = canonical(stop.refName)
    const region = assembly.getRegionForRefName(refName)
    return region
      ? [{ refName, region, pos: lastBaseAtMost(stop.pos, region) }]
      : []
  })
  if (panels.length === 0) {
    throw new Error(
      `regions ${[...new Set(chain.map(s => s.refName))].join(', ')} not found in assembly ${assemblyName}`,
    )
  }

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
        hideHeader: true,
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
  await awaitSplitViewSettled(view)
  const bpPerPx = breakpointBpPerPx(windowSize, view.views[0]!.width)
  for (const [idx, panel] of panels.entries()) {
    const lgv = view.views[idx]!
    transaction(() => {
      lgv.setDisplayedRegions(
        splitRegionAtPosition(panel.region, panel.pos, assemblyName),
      )
      lgv.zoomTo(bpPerPx)
      lgv.centerAt(panel.pos, panel.refName)
    })
  }
}
