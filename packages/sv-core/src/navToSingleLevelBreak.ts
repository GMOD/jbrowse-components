import {
  gatherOverlaps,
  getNotificationSink,
  stripTrackIds,
} from '@jbrowse/core/util'
import { bpToOffset, compareBpOffsets } from '@jbrowse/core/util/Base1DUtils'

import { awaitSplitViewSettled, openOrReuseSplitView } from './openSplitView.ts'
import {
  breakpointBpPerPx,
  getBreakendAssemblyRegions,
  junctionEnds,
  makeTitle,
  panelIsTurned,
} from './util.ts'

import type {
  AbstractViewContainer,
  AssemblyHost,
  Feature,
  Region,
} from '@jbrowse/core/util'
import type { TrackSnapshot } from '@jbrowse/core/util/tracks'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

function singleLevelSnap(feature: Feature, regions: Region[]) {
  return {
    type: 'BreakpointSplitView',
    views: [
      {
        type: 'LinearGenomeView',
        displayedRegions: gatherOverlaps(regions, 0),
      },
    ],
    displayName: makeTitle(feature),
  }
}

/**
 * `getBreakendAssemblyRegions`, with the two ends put in the order a single row
 * lays them out and each turned the way the join reads across the seam
 * (`panelIsTurned`, as `pairedEndsLocString`).
 *
 * Turned only across two contigs: on one contig `gatherOverlaps` sorts the row
 * into genomic order and merges touching windows, so which panel an end lands
 * on is not the record's to say. For the same reason a same-contig pair whose
 * mate is upstream (`]chr1:1000000]` at chr1:2000000) is swapped into genomic
 * order; across two contigs the row keeps the record's own end first.
 */
async function orderedBreakendEnds(args: {
  feature: Feature
  session: AbstractViewContainer & AssemblyHost
  assemblyName: string
}) {
  const {
    coverage,
    region: ownRegion,
    mateRegion: farRegion,
  } = await getBreakendAssemblyRegions(args)
  const { refName, pos, mateRefName, matePos } = coverage
  const ends = junctionEnds(args.feature)
  const turn = (r: Region, keeps: number, side: 'left' | 'right') => ({
    ...r,
    reversed: refName !== mateRefName && panelIsTurned(keeps, side),
  })
  const region = turn(ownRegion, ends?.own.keeps ?? 0, 'left')
  const mateRegion = turn(farRegion, ends?.mate.keeps ?? 0, 'right')
  return refName === mateRefName && matePos < pos
    ? {
        // one contig, so `region` and `mateRegion` are the same region
        coverage: { ...coverage, pos: matePos, matePos: pos },
        region,
        mateRegion,
      }
    : { coverage, region, mateRegion }
}

export async function singleLevelFocusedSnapshotFromBreakendFeature({
  feature,
  session,
  assemblyName,
  windowSize = 0,
}: {
  feature: Feature
  session: AbstractViewContainer & AssemblyHost
  assemblyName: string
  windowSize?: number
}) {
  const { coverage, region, mateRegion } = await orderedBreakendEnds({
    feature,
    session,
    assemblyName,
  })
  // Each region keeps the side of its breakend facing the seam: high for the
  // left, low for the right, swapped when turned.
  const { pos, matePos } = coverage
  const through = (at: number) => at + 1 + windowSize
  const from = (at: number) => Math.max(0, at - windowSize)
  return {
    coverage,
    snap: singleLevelSnap(feature, [
      region.reversed
        ? { ...region, start: from(pos), assemblyName }
        : { ...region, end: Math.min(region.end, through(pos)), assemblyName },
      mateRegion.reversed
        ? {
            ...mateRegion,
            end: Math.min(mateRegion.end, through(matePos)),
            assemblyName,
          }
        : { ...mateRegion, start: from(matePos), assemblyName },
    ]),
  }
}

export async function singleLevelEncompassingSnapshotFromBreakendFeature({
  feature,
  session,
  assemblyName,
}: {
  feature: Feature
  session: AbstractViewContainer & AssemblyHost
  assemblyName: string
}) {
  const { coverage, region, mateRegion } = await orderedBreakendEnds({
    feature,
    session,
    assemblyName,
  })
  return {
    coverage,
    snap: singleLevelSnap(feature, [
      { ...region, assemblyName },
      { ...mateRegion, assemblyName },
    ]),
  }
}

/**
 * Frame both breakends with `pad` bp of their region outside each, on the
 * screen side away from the other end (the higher coordinate in a turned
 * region). Clamped into the region holding each breakend, since near a contig's
 * end the padded coordinate is in no displayed region.
 */
function frameBreakends({
  view,
  refName,
  startPos,
  mateRefName,
  endPos,
  pad,
}: {
  view: LinearGenomeViewModel
  refName: string
  startPos: number
  mateRefName: string
  endPos: number
  pad: number
}) {
  const { displayedRegions } = view
  const outside = (name: string, coord: number, screenLeft: boolean) => {
    const r = displayedRegions.find(
      r => r.refName === name && coord >= r.start && coord <= r.end,
    )
    const padded =
      screenLeft !== (r?.reversed === true) ? coord - pad : coord + pad
    return bpToOffset({
      refName: name,
      coord: r ? Math.min(Math.max(padded, r.start), r.end) : padded,
      displayedRegions,
    })
  }
  const l0 = outside(refName, startPos, true)
  const r0 = outside(mateRefName, endPos, false)
  if (l0 && r0) {
    const [a, b] = compareBpOffsets(l0, r0) <= 0 ? [l0, r0] : [r0, l0]
    view.moveTo(a, b)
  } else {
    getNotificationSink(view).notify('Unable to navigate to breakpoint')
  }
}

export async function navToSingleLevelBreak({
  stableViewId,
  feature,
  assemblyName,
  session,
  tracks,
  defaultTrackIds,
  windowSize = 0,
  focusOnBreakends,
}: {
  stableViewId?: string
  feature: Feature
  assemblyName: string
  windowSize?: number
  session: AbstractViewContainer & AssemblyHost
  /**
   * The panel's tracks. `undefined` (no source view to copy from) lets a
   * relaunch re-navigate the view it already opened; see `openOrReuseSplitView`.
   */
  tracks?: TrackSnapshot[]
  /**
   * Tracks a view this call builds opens when the launcher has no source view;
   * a reused view already has them.
   */
  defaultTrackIds?: string[]
  focusOnBreakends?: boolean
}) {
  const { snap, coverage } = await (focusOnBreakends === true
    ? singleLevelFocusedSnapshotFromBreakendFeature({
        feature,
        assemblyName,
        session,
        windowSize,
      })
    : singleLevelEncompassingSnapshotFromBreakendFeature({
        feature,
        assemblyName,
        session,
      }))
  const { refName, pos: startPos, mateRefName, matePos: endPos } = coverage
  const { view, reused } = await openOrReuseSplitView({
    session,
    stableViewId,
    tracks,
    defaultTrackIds,
    stillFits: v => v.views.length === 1,
    snapshot: built => ({
      ...snap,
      views: [{ ...snap.views[0], tracks: stripTrackIds(built) }],
    }),
  })
  if (reused) {
    view.views[0]?.setDisplayedRegions(snap.views[0]!.displayedRegions)
    view.setDisplayName(snap.displayName)
  }
  await awaitSplitViewSettled(view)
  const lgv = view.views[0]!
  const defaultPad = (breakpointBpPerPx(0, lgv.width) * lgv.width) / 2
  frameBreakends({
    view: lgv,
    refName,
    startPos,
    mateRefName,
    endPos,
    pad:
      focusOnBreakends === true && windowSize === 0 ? defaultPad : windowSize,
  })
}
