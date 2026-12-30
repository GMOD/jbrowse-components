import {
  readAllQueryParams,
  readLinkSession,
  setQueryParams,
} from '@jbrowse/app-core'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import SessionLoader from './SessionLoader.ts'

import type { SessionLoaderModel } from './SessionLoader.ts'
import type { ReloadOptions, Snap } from './types.ts'

// URL params that say what to open, taken out of the address bar once it has.
// `config`, `session` and `adminKey` stay, so a reload resolves the same ones.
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
  const params = readAllQueryParams()
  const read = (key: string) => params.get(key) ?? undefined
  return SessionLoader.create({
    configPath: read('config'),
    link: readLinkSession(params),
    sessionQuery: read('session'),
    password: read('password'),
    adminKey: read('adminKey'),
    sessionName: read('sessionName'),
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
  { configIsLive = false }: ReloadOptions = {},
) {
  return SessionLoader.create({
    ...getSnapshot(prev),
    initialTimestamp: Date.now(),
    configSnapshot,
    configIsLive,
    sessionSource: { type: 'snapshot', snapshot: sessionSnapshot },
    previouslyLoadedPlugins: structuredClone(
      [...(prev.runtimePlugins ?? []), ...(prev.sessionPlugins ?? [])].map(
        r => r.definition,
      ),
    ),
  })
}
