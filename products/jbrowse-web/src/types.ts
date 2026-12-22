import type { LinkSession, SessionMetadata } from '@jbrowse/app-core'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'
import type { DBSchema } from 'idb'

// JSON-shaped snapshot used for configs and session payloads as they cross the
// URL / IDB / network / MST boundaries.
export type Snap = Record<string, unknown>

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
  id: string
  sessionPlugins?: PluginDefinition[]
  [key: string]: unknown
}

export type SessionTriagedInfo =
  | {
      origin: 'session' | 'own'
      snap: SessionSnap
      reason: PluginDefinition[]
      storeUnreachable: boolean
    }
  | {
      origin: 'config'
      snap: Snap
      reason: PluginDefinition[]
      storeUnreachable: boolean
    }

/**
 * The single resolved session the loader hands to createPluginManager: a link's
 * session as read, or the snapshot fetched or decoded for one that needs it.
 */
export type SessionSource =
  | { type: 'snapshot'; snapshot: Snap }
  | Exclude<LinkSession, { type: 'imported' | 'local' }>

export { type SessionMetadata } from '@jbrowse/app-core'
