import {
  readHubUrlParam,
  readNavParam,
  readTracklistParam,
  readQueryParams,
  setQueryParams,
} from '@jbrowse/app-core'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import SessionLoader from './SessionLoader.ts'

import type { SessionLoaderModel } from './SessionLoader.ts'
import type { Snap } from './types.ts'

// URL params the loader reads but leaves in the address bar, so a reload
// resolves the same config/session/admin mode.
const preservedParams = ['config', 'session', 'adminKey'] as const

// URL params that say what to open, taken out of the address bar once it has.
// Kept as its own list, with the read below derived from both, so a new param
// can't be added to the read and silently left behind in the URL.
const consumedParams = [
  'loc',
  'tracks',
  'assembly',
  'password',
  'sessionTracks',
  'hubURL',
  'tracklist',
  'nav',
  'highlight',
  'regions',
  'sessionName',
  'extendSession',
] as const

// Pure read of the session-relevant URL params. No side effects, so it is
// safe under React StrictMode's double-invoked useState initializer (a second
// call must observe the same params as the first).
export function createSessionLoaderFromUrl(initialTimestamp: number) {
  const p = readQueryParams([...preservedParams, ...consumedParams])
  return SessionLoader.create({
    configPath: p.config,
    sessionQuery: p.session,
    password: p.password,
    adminKey: p.adminKey,
    loc: p.loc,
    assembly: p.assembly,
    tracks: p.tracks,
    regions: p.regions,
    sessionTracks: p.sessionTracks,
    // shared with parseSessionSpecUrl, which reads the same two params off a
    // link Desktop was handed. Their defaults are opposite ways round and
    // absent stays absent in both — see the readers for why — which is more
    // than enough to get wrong twice.
    tracklist: readTracklistParam(p.tracklist),
    nav: readNavParam(p.nav),
    highlight: p.highlight,
    extendSession: p.extendSession === 'true',
    hubURL: readHubUrlParam(p.hubURL),
    sessionName: p.sessionName,
    initialTimestamp,
  })
}

/**
 * Points the address bar at the open session in place of the params that asked
 * for it. Called once the session is on screen: until then a refresh has only
 * the link to go by, whether the load is slow, failed, or waiting on a prompt.
 */
export function pointUrlAtSession(id: string) {
  setQueryParams({
    ...Object.fromEntries(consumedParams.map(key => [key, undefined])),
    session: `local-${id}`,
  })
}

export function reloadSessionLoader(
  prev: SessionLoaderModel,
  configSnapshot: Snap,
  sessionSnapshot: Snap,
) {
  return SessionLoader.create({
    ...getSnapshot(prev),
    initialTimestamp: Date.now(),
    configSnapshot,
    sessionSource: { type: 'snapshot', snapshot: sessionSnapshot },
    previouslyLoadedPlugins: structuredClone(
      [...(prev.runtimePlugins ?? []), ...(prev.sessionPlugins ?? [])].map(
        r => r.definition,
      ),
    ),
  })
}
