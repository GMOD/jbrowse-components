import {
  isSameAssemblyName,
  normalizeTrackInit,
} from '@jbrowse/core/util/tracks'

import type { NotificationSink } from '@jbrowse/core/util'
import type { AssemblyNameResolver, TrackInit } from '@jbrowse/core/util/tracks'
import type { InitState } from '@jbrowse/plugin-linear-genome-view'

// `view.type` is the discriminant; the LinearGenomeView model owns setLaunch,
// `pendingLaunch` and assemblyNames, none of which are on the base view interface
interface LinearGenomeViewLike {
  type: string
  assemblyNames: string[]
  // a snapshot can leave the assembly to the regions it shows
  pendingLaunch?: Partial<InitState>
  setLaunch: (launch: InitState) => void
}

interface SessionLike extends Pick<NotificationSink, 'notify'> {
  views: { type: string }[]
  assemblyNames: string[]
  assemblyManager: AssemblyNameResolver
}

/**
 * Layers URL params onto the defaultSession's first LinearGenomeView via its
 * existing init autorun (which waits for the assembly and navigates), instead
 * of replacing the session. Params with no view or assembly to apply to are
 * reported.
 */
export function applyDefaultSessionViewInit(
  session: SessionLike,
  // the URL-param subset of InitState (assembly relaxed to optional — it falls
  // back below). Derived from InitState so it can't drift.
  init: Partial<InitState>,
) {
  const view = session.views.find(v => v.type === 'LinearGenomeView') as
    | LinearGenomeViewLike
    | undefined
  const refuse = (why: string) => {
    const params = Object.keys(init).map(key => `&${key}=`)
    session.notify(
      `${params.join(', ')} in this link was not applied: ${why}`,
      'warning',
    )
  }
  if (!view) {
    refuse('the default session has no linear genome view.')
    return
  }
  // The URL may omit assembly. A defaultSession view launched from a locstring
  // hasn't navigated yet, so assemblyNames (derived from displayedRegions) is
  // still empty and only its pending launch names one. A view on its import
  // form names none, and takes the only assembly there is.
  const pending = view.pendingLaunch
  const assembly =
    init.assembly ??
    pending?.assembly ??
    view.assemblyNames[0] ??
    (session.assemblyNames.length === 1 ? session.assemblyNames[0] : undefined)
  if (!assembly) {
    refuse(
      'the default session shows no assembly, so the link needs &assembly=.',
    )
    return
  }
  // extendSession means "add to the defaultSession", so the URL's keys layer
  // over the view's own pending launch rather than replacing it — a config
  // that opened tracks via `tracks` keeps them, and its tracks and highlights
  // are joined by the URL's. buildLgvInit omits the params the URL didn't
  // carry, so no key here is present-but-undefined, which would erase its
  // counterpart.
  //
  // Unless the URL switches assemblies: the pending launch's tracks and loc
  // belong to the old one, and carrying them over opens tracks whose adapters
  // resolve no refNames — an empty track, not an error.
  //
  // Through the assembly manager, so the two names are compared the way the
  // rest of the subsystem compares them: `hg38` in the URL beside `GRCh38` in
  // the config is one assembly, and a raw `===` read it as a switch and threw
  // the defaultSession's tracks away without a diagnostic.
  const base: Partial<InitState> =
    pending &&
    isSameAssemblyName(
      pending.assembly ?? view.assemblyNames[0],
      assembly,
      session.assemblyManager,
    )
      ? init.loc || init.regions
        ? withoutLocation(pending)
        : pending
      : {}
  const tracks = uniqueTracks(joined(base.tracks, init.tracks))
  const highlight = joined(base.highlight, init.highlight)
  view.setLaunch({
    ...base,
    ...init,
    ...(tracks.length ? { tracks } : {}),
    ...(highlight.length ? { highlight } : {}),
    assembly,
  })
}

// a view ignores `regions` beside a `loc`, so one location replaces the other
function withoutLocation({
  loc: _loc,
  grow: _grow,
  regions: _regions,
  ...rest
}: Partial<InitState>): Partial<InitState> {
  return rest
}

// flat, for a hand-written config naming one entry with no list around it
function joined<T>(base: T[] = [], added: T[] = []) {
  const list: T[] = []
  return list.concat(base, added)
}

// the config's entry first, which can carry display settings
function uniqueTracks(tracks: TrackInit[]) {
  const seen = new Set<string>()
  return tracks.filter(track => {
    const { trackId } = normalizeTrackInit(track)
    const isNew = !seen.has(trackId)
    seen.add(trackId)
    return isNew
  })
}
