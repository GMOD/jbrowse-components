import { launchOrReplaceView } from '@jbrowse/core/util'
import { whenViewSettled } from '@jbrowse/core/util/whenViewSettled'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import type { BreakpointSplitView } from './types.ts'
import type {
  AbstractViewContainer,
  AbstractViewModel,
} from '@jbrowse/core/util'
import type { TrackSnapshot } from '@jbrowse/core/util/tracks'

/**
 * Open a launcher's default tracks on every panel of a view it just built (a
 * reused one would get back tracks the reader closed). A stale trackId is
 * logged, not fatal. View-as-pairs stays off in these panels: it swaps the
 * colored evidence curves for a grey hairline and greys out sort.
 */
export async function openDefaultTracks(
  views: { launchTrack: (trackId: string) => Promise<unknown> }[],
  trackIds: string[] = [],
) {
  for (const view of views) {
    for (const trackId of trackIds) {
      try {
        await view.launchTrack(trackId)
      } catch (e) {
        console.error(e)
      }
    }
  }
}

function isBreakpointSplitView(
  view: AbstractViewModel | undefined,
): view is AbstractViewModel & BreakpointSplitView {
  return view?.type === 'BreakpointSplitView'
}

/**
 * The view a launch should land in: the one `stableViewId` already names, when
 * that view can simply be re-navigated, or a freshly built one in the slot (and
 * focus) the old one occupied.
 *
 * Re-navigating keeps what the reader has done to the view but carries only
 * regions and display name, so a launch with a track list (`[]` included)
 * rebuilds. `tracks === undefined` is a launcher with no opinion (a chord click,
 * a spreadsheet row) and re-navigates, which keeps chord-after-chord from
 * flashing.
 *
 * A view that no longer fits rebuilds too, and a launcher with no opinion then
 * carries the first panel's tracks across (the first, because `mirror`
 * reverses the odd ones).
 */
export async function openOrReuseSplitView({
  session,
  stableViewId,
  tracks,
  defaultTrackIds,
  stillFits,
  snapshot,
}: {
  session: AbstractViewContainer
  stableViewId?: string
  tracks?: TrackSnapshot[]
  /** opened on a view built with nothing named and nothing carried */
  defaultTrackIds?: string[]
  /** whether an existing view's shape can be re-navigated */
  stillFits?: (view: BreakpointSplitView) => boolean
  /** what to build when reuse is declined; `id` is filled in from here */
  snapshot: (tracks: TrackSnapshot[]) => Record<string, unknown>
}): Promise<{ view: BreakpointSplitView; reused: boolean }> {
  const found = session.views.find(f => f.id === stableViewId)
  const existing = isBreakpointSplitView(found) ? found : undefined
  if (
    existing !== undefined &&
    tracks === undefined &&
    (stillFits?.(existing) ?? true)
  ) {
    return { view: existing, reused: true }
  }
  const panel = tracks === undefined ? existing?.views[0] : undefined
  const carried = panel ? getSnapshot(panel.tracks) : undefined
  const view = await launchOrReplaceView({
    session,
    typeName: 'BreakpointSplitView',
    initialState: { ...snapshot(tracks ?? carried ?? []), id: stableViewId },
    replacing: found,
  })
  if (!isBreakpointSplitView(view)) {
    throw new Error(`a BreakpointSplitView launch built a ${view.type}`)
  }
  if (tracks === undefined && carried === undefined) {
    await openDefaultTracks(view.views, defaultTrackIds)
  }
  return { view, reused: false }
}

/** `whenViewSettled` for a launcher: throws on a view error. */
export async function awaitSplitViewSettled(view: BreakpointSplitView) {
  if (!(await whenViewSettled(view))) {
    throw new Error(`Cannot open breakpoint split view: ${view.error}`, {
      cause: view.error,
    })
  }
}
