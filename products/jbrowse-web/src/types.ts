import type { LinkSession, SessionMetadata } from '@jbrowse/app-core'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'
import type { DBSchema } from 'idb'

// JSON-shaped snapshot used for configs and session payloads as they cross the
// URL / IDB / network / MST boundaries.
export type Snap = Record<string, unknown>

export interface ReloadOptions {
  // configSnapshot is the config the page is running, not one from elsewhere,
  // so the reload does not ask about its plugins
  configIsLive?: boolean
}

/** Rebuilds the app on another config and session, e.g. to add a plugin */
export type ReloadPluginManagerCallback = (
  configSnapshot: Snap,
  sessionSnapshot: Snap,
  options?: ReloadOptions,
) => void

export interface Session {
  name: string
  id: string
  [key: string]: unknown
}

export interface SessionDB extends DBSchema {
  sessions: {
    key: string
    value: Session
  }
  metadata: {
    key: string
    value: SessionMetadata
  }
}

// The session-spec shapes (ViewSpec/LayoutNode) live in @jbrowse/app-core
// alongside loadSessionSpec, so Desktop shares one definition of the spec
// format with Web. `TrackInit` is not one of them — it belongs to
// @jbrowse/core/util/tracks, next to the `normalizeTrackInit` that interprets
// it, and consumers import it from there.
export type { LayoutNode, ViewSpec } from '@jbrowse/app-core'

export interface SessionSnap {
  // absent on one that is not saved here, and that the app gives an id
  id?: string
  sessionPlugins?: PluginDefinition[]
  [key: string]: unknown
}

/**
 * The single resolved session the loader hands to createPluginManager: a link's
 * session as read, or the snapshot fetched or decoded for one that needs it.
 */
export type SessionSource =
  // `notice` is shown on the session it opens
  | { type: 'snapshot'; snapshot: Snap; notice?: string }
  | Exclude<LinkSession, { type: 'imported' | 'local' }>

export { type SessionMetadata } from '@jbrowse/app-core'
