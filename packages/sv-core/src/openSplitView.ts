import { addOrReplaceView, getEnv } from '@jbrowse/core/util'
import { whenViewSettled } from '@jbrowse/core/util/whenViewSettled'
import { getSnapshot, isStateTreeNode } from '@jbrowse/mobx-state-tree'

import type { BreakpointSplitView } from './types.ts'
import type {
  AbstractViewContainer,
  AbstractViewModel,
} from '@jbrowse/core/util'
import type { TrackSnapshot } from '@jbrowse/core/util/tracks'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

/**
 * Open a launcher's default tracks on every panel of a view it just built (a
 * reused one would get back tracks the reader closed). A stale trackId is
 * logged, not fatal. `displaySettings` are what a track opens with, its display's
 * `type` among them.
 */
export async function openDefaultTracks(
  views: {
    launchTrack: (
      trackId: string,
      options?: { settings?: { type?: string } },
    ) => Promise<unknown>
  }[],
  trackIds: string[] = [],
  displaySettings: Record<string, { type?: string }> = {},
) {
  for (const view of views) {
    for (const trackId of trackIds) {
      try {
        await view.launchTrack(trackId, { settings: displaySettings[trackId] })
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

function isLinearGenomeView(
  view: AbstractViewModel | undefined,
): view is LinearGenomeViewModel {
  return view?.type === 'LinearGenomeView'
}

interface LaunchTarget {
  session: AbstractViewContainer
  stableViewId?: string
  tracks?: TrackSnapshot[]
  /** opened on a view built with nothing named and nothing carried */
  defaultTrackIds?: string[]
  /** by trackId, what a default track opens with */
  displaySettings?: Record<string, { type?: string }>
  /** what to build when reuse is declined; `id` is filled in from here */
  snapshot: (tracks: TrackSnapshot[]) => Record<string, unknown>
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
 * reverses the odd ones). Between one row and stacked panels it carries which
 * tracks are open and not how each is drawn, since a row draws its callset as
 * links.
 */
async function openOrReuse<V extends AbstractViewModel>({
  session,
  stableViewId,
  tracks,
  defaultTrackIds,
  displaySettings,
  snapshot,
  typeName,
  isType,
  panelsOf,
  stillFits,
}: LaunchTarget & {
  typeName: string
  isType: (view: AbstractViewModel | undefined) => view is V
  panelsOf: (view: V) => LinearGenomeViewModel[]
  stillFits: (view: V) => boolean
}): Promise<{ view: V; reused: boolean }> {
  // awaited before the lookup, so that an overlapping launch finds the view this
  // one adds; tracks carried over have their displays loaded already
  if (isStateTreeNode(session)) {
    await getEnv(session).pluginManager.preloadSessionTypes({
      views: [{ ...snapshot(tracks ?? []), type: typeName }],
    })
  }
  const found = session.views.find(f => f.id === stableViewId)
  if (isType(found) && tracks === undefined && stillFits(found)) {
    return { view: found, reused: true }
  }
  const panel =
    tracks !== undefined
      ? undefined
      : isBreakpointSplitView(found)
        ? found.views[0]
        : isLinearGenomeView(found)
          ? found
          : undefined
  const carried = panel && isType(found) ? getSnapshot(panel.tracks) : undefined
  const carriedIds = panel?.tracks.map(t => t.configuration.trackId)
  const view = addOrReplaceView({
    session,
    typeName,
    initialState: { ...snapshot(tracks ?? carried ?? []), id: stableViewId },
    replacing: found,
  })
  if (!isType(view)) {
    throw new Error(`a ${typeName} launch built a ${view.type}`)
  }
  if (tracks === undefined && carried === undefined) {
    await openDefaultTracks(
      panelsOf(view),
      carriedIds ?? defaultTrackIds,
      displaySettings,
    )
  }
  return { view, reused: false }
}

/** Stacked panels, reused or built as `openOrReuse` says. */
export function openOrReuseSplitView({
  stillFits = () => true,
  ...target
}: LaunchTarget & {
  /** whether an existing view's shape can be re-navigated */
  stillFits?: (view: BreakpointSplitView) => boolean
}): Promise<{ view: BreakpointSplitView; reused: boolean }> {
  return openOrReuse({
    ...target,
    typeName: 'BreakpointSplitView',
    isType: isBreakpointSplitView,
    panelsOf: view => view.views,
    stillFits,
  })
}

/** One linear row, reused or built as `openOrReuse` says. */
export function openOrReuseRow(
  target: LaunchTarget,
): Promise<{ view: LinearGenomeViewModel; reused: boolean }> {
  return openOrReuse({
    ...target,
    typeName: 'LinearGenomeView',
    isType: isLinearGenomeView,
    panelsOf: view => [view],
    stillFits: () => true,
  })
}

/** `whenViewSettled` for a launcher: throws on a view error. */
export async function awaitLaunchSettled(view: {
  initialized: boolean
  error: unknown
}) {
  if (!(await whenViewSettled(view))) {
    throw new Error(`Cannot open the breakends: ${view.error}`, {
      cause: view.error,
    })
  }
}
