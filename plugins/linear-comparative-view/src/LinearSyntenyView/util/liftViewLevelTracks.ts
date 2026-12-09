import { isTrackRecipe } from '@jbrowse/core/util/withLaunchInput'
import { liftSyntenyViewSettings } from '@jbrowse/synteny-core'

type Snap = Record<string, unknown>

function isBuiltTrack(entry: unknown): entry is Snap {
  return (
    !!entry &&
    typeof entry === 'object' &&
    !Array.isArray(entry) &&
    !isTrackRecipe(entry)
  )
}

/**
 * A session written before levels held their tracks puts the built synteny
 * tracks on the view itself. v4.3.0 read that list as level 0's; the launch key
 * `tracks` takes recipes only, so without this the view opens on "No tracks
 * active".
 */
export function liftViewLevelTracks(snap: Snap | undefined) {
  if (!snap || snap.levels !== undefined || !Array.isArray(snap.tracks)) {
    return snap
  }
  const built = snap.tracks.filter(isBuiltTrack)
  if (!built.length) {
    return snap
  }
  const { tracks, ...rest } = snap
  const recipes = (tracks as unknown[]).filter(t => !isBuiltTrack(t))
  return {
    ...rest,
    ...(recipes.length ? { tracks: recipes } : {}),
    levels: [{ tracks: built }],
  }
}

/**
 * v4.3.0's drawing toggles on the view, written only off their defaults.
 * `drawLocationMarkers` is `axis.grid` now (ADR-238), and
 * `drawCIGARMatchesOnly` drew indels as gaps, which this view does unset, so
 * it drops.
 */
export const V4_DRAWING_KEYS = [
  'drawCIGAR',
  'drawCIGARMatchesOnly',
  'drawCurves',
  'drawLocationMarkers',
] as const

function liftDrawingToggles(snap: Snap | undefined) {
  return snap && V4_DRAWING_KEYS.some(key => key in snap)
    ? withoutDrawingKeys(snap)
    : snap
}

function withoutDrawingKeys({
  drawCIGAR,
  drawCIGARMatchesOnly: _matchesOnly,
  drawCurves,
  drawLocationMarkers,
  ...rest
}: Snap) {
  return {
    ...rest,
    ...(drawCIGAR === false && rest.indels === undefined
      ? { indels: { show: false } }
      : {}),
    ...(drawCurves === true && rest.mark === undefined
      ? { mark: { interpolate: 'bump' } }
      : {}),
    ...(drawLocationMarkers === true && rest.axis === undefined
      ? { axis: { grid: true } }
      : {}),
  }
}

/** Every v4.3.0 spelling the linear synteny view still reads. */
export function liftLegacySyntenyView(snap: Snap | undefined) {
  return liftViewLevelTracks(liftDrawingToggles(liftSyntenyViewSettings(snap)))
}
