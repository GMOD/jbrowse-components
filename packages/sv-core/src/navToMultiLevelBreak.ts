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
 * route keeps its order: a read that leaves a locus and returns a few hundred
 * bases away is one panel, not two. A folded stop sits midway between the ends
 * it holds, and folds in no end that would leave it more than `withinBp` from
 * any of them.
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
   * The tracks every panel is built from. `undefined` — a launcher with no
   * source view to copy from — lets a relaunch re-navigate the view it already
   * opened rather than rebuild it; see `openOrReuseSplitView`.
   */
  tracks?: TrackSnapshot[]
  /**
   * Tracks every panel opens when the launcher has no source view — the SV
   * inspector's callset and the reader's evidence tracks. Separate from
   * `tracks`, which `openOrReuseSplitView` reads as the rebuild signal: passing
   * these there would rebuild, and flash, on every chord click.
   */
  defaultTrackIds?: string[]
  /**
   * The loci to open, one panel each, in the order the chain crosses them. Omit
   * for the record's own two ends, the two a single BND describes.
   *
   * More than two comes from `walkBreakendChain`: a rearrangement whose
   * junctions leave from each other's loci is one shape across three or four
   * chromosomes, and a two-panel view of any one of its junctions shows a third
   * of it. The walk is the caller's, not this function's, so a caller with its
   * own idea of the chain (a spreadsheet row set, or a split read's own
   * junctions) can pass that instead.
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
  // A stop arrives in its file's spelling (a read's SA tag names `chr3` where
  // the assembly keeps `3`), so it is canonicalized the way the record's own
  // ends are. A stop on a contig the assembly lacks, a split read's piece on a
  // decoy, gets no panel, and the others still open.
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
    // A view reused across launches was built for the panel count of whichever
    // record opened it first, so a chain of a different length has to rebuild
    // it rather than nav a panel that isn't there (or leave a stale one behind).
    stillFits: v => v.views.length === panels.length,
    snapshot: tracks => ({
      type: 'BreakpointSplitView',
      displayName: makeTitle(feature),
      views: panels.map((_panel, idx) => ({
        type: 'LinearGenomeView',
        hideHeader: true,
        // `mirror` reverses the copied track order on every panel after the
        // first, so a pileup meets the junction from the same side in the panel
        // above and the panel below. On a three-panel chain the middle panel is
        // read against both of its neighbours, and reversing it once is what
        // puts its reads next to the panel they connect to on each side.
        tracks: stripTrackIds(
          mirror === true && idx % 2 === 1 ? [...tracks].reverse() : tracks,
        ),
      })),
    }),
  })
  if (reused) {
    view.setDisplayName(makeTitle(feature))
  }
  // Settled first, then each panel takes its contig and its window in one
  // transaction. Handed the contig first and zoomed after, a panel spent the
  // interval at whole-contig zoom, where a force-loaded display fetches the
  // contig and the window's own fetch then queues behind it on the adapter's
  // worker: filmed on COLO829's tumour CRAM, the panels sat at "Downloading
  // alignments" for nine minutes.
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
