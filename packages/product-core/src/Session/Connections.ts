import { types } from '@jbrowse/mobx-state-tree'

import { asSession } from '../siblingCast.ts'
import { isBaseSession } from './BaseSession.ts'
import { ReferenceManagementSessionMixin } from './ReferenceManagement.ts'

import type { SessionWithSessionTracks } from './SessionTracks.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type {
  AnyConfiguration,
  AnyConfigurationModel,
  TrackConfigEntry,
} from '@jbrowse/core/configuration'
import type { BaseConnectionConfigModel } from '@jbrowse/core/pluggableElementTypes/models/baseConnectionConfig'
import type { TextSearchAdapterConfig } from '@jbrowse/core/util/expandLooseSearchIndex'
import type { IAnyStateTreeNode, Instance } from '@jbrowse/mobx-state-tree'

/**
 * Persisted config of a connection track the user has opened. Keyed by trackId
 * in `connectionTrackConfigs`. `connectionId` records provenance so the track
 * can be grouped under its connection and re-hydrated on demand.
 */
export interface ConnectionTrackConfigEntry {
  connectionId: string
  config: TrackConfigEntry
}

function isSessionWithTrackEdits(
  session: IAnyStateTreeNode,
): session is SessionWithSessionTracks {
  return 'trackBaseById' in session && 'resetTrackConfiguration' in session
}

/**
 * #stateModel ConnectionManagementSessionMixin
 * Adds connections to a session: the connection instances it has made, and
 * the configs of the connection tracks the user opened, so those tracks load
 * on session restore without reconnecting.
 */
export function ConnectionManagementSessionMixin(pluginManager: PluginManager) {
  return types
    .compose(
      'ConnectionManagementSessionMixin',
      ReferenceManagementSessionMixin(pluginManager),
      types.model({
        /**
         * #property
         */
        connectionInstances: types.stripDefault(
          types.array(
            pluginManager.pluggableMstType('connection', 'stateModel'),
          ),
          [],
        ),
        /**
         * #property
         * Persisted configs of connection tracks the user has opened, keyed by
         * trackId. Unlike `connectionInstances` (stripped from snapshots, holds
         * the whole fetched hub), this holds only the tracks in use, so an open
         * connection track resolves synchronously on session load without
         * re-establishing the connection.
         */
        connectionTrackConfigs: types.stripDefault(
          types.frozen<Record<string, ConnectionTrackConfigEntry>>(),
          {},
        ),
        /**
         * #property
         * The aggregate search indexes each connection's hub declares for the
         * genomes it loads, keyed by connectionId. Persisted, one small entry
         * per index, so gene search works on session load without
         * re-establishing the connection.
         */
        connectionTextSearchAdapters: types.stripDefault(
          types.frozen<Record<string, TextSearchAdapterConfig[]>>(),
          {},
        ),
      }),
    )
    .views(self => ({
      /**
       * #getter
       */
      get connections(): BaseConnectionConfigModel[] {
        const { jbrowse } = asSession(self)
        return jbrowse.connections
      },
    }))
    .actions(self => {
      const session = asSession(self)
      return {
        /**
         * #action
         */
        makeConnection(
          configuration: AnyConfigurationModel,
          initialSnapshot: object = {},
        ) {
          const { type, connectionId } = configuration
          if (!type) {
            throw new Error('connection configuration has no `type` listed')
          }
          const existing = self.connectionInstances.find(
            c => c.connectionId === connectionId,
          )
          if (existing) {
            return existing
          } else {
            const length = self.connectionInstances.push({
              ...initialSnapshot,
              type,
              configuration,
            })
            return self.connectionInstances[length - 1]!
          }
        },

        /**
         * #action
         * Remove a live connection instance. Tolerant of an already-dormant
         * connection (its instance is stripped from the session on reload).
         * Leaves persisted open-track configs alone — the connect() error path
         * calls this and the user's already-open tracks must survive a transient
         * failure. Full removal goes through `deleteConnection`.
         */
        breakConnection(configuration: AnyConfigurationModel) {
          const { connectionId } = configuration
          const connection = self.connectionInstances.find(
            c => c.connectionId === connectionId,
          )
          if (connection) {
            self.connectionInstances.remove(connection)
          }
        },

        /**
         * #action
         * Close every track a connection contributed — the live instance's
         * tracks plus any persisted open-track configs (a dormant connection,
         * never expanded this session, still renders its opened tracks from
         * `connectionTrackConfigs`) — from all views/widgets, drop their edits,
         * the live instance, the persisted configs and its search indexes. The session is left as
         * if the connection had never loaded. A track whose id resolves to
         * another source, a config track or another hub's, stays open.
         */
        teardownConnection(configuration: AnyConfigurationModel) {
          const connectionId = configuration.connectionId as string
          const connection = self.connectionInstances.find(
            c => c.connectionId === connectionId,
          )
          const entries = [
            ...(connection?.tracks ?? []),
            ...Object.values(self.connectionTrackConfigs)
              .filter(e => e.connectionId === connectionId)
              .map(e => e.config),
          ]
          const trackIds = [
            ...new Set(
              entries
                .filter(
                  t =>
                    !isSessionWithTrackEdits(self) ||
                    self.trackBaseById(t.trackId) === t,
                )
                .map(t => t.trackId),
            ),
          ]
          const referring = session.getReferringMultiple(trackIds)
          for (const trackId of trackIds) {
            session.dereferenceTrack(trackId, referring.get(trackId) ?? [])
            if (isSessionWithTrackEdits(self)) {
              self.resetTrackConfiguration(trackId)
            }
          }
          this.breakConnection(configuration)
          // closing the tracks above prunes their configs via hideTrack; this
          // mops up any orphaned entry that had no open view
          const remaining = Object.fromEntries(
            Object.entries(self.connectionTrackConfigs).filter(
              ([, e]) => e.connectionId !== connectionId,
            ),
          )
          if (
            Object.keys(remaining).length !==
            Object.keys(self.connectionTrackConfigs).length
          ) {
            self.connectionTrackConfigs = remaining
          }
          this.setConnectionTextSearchAdapters(connectionId, [])
        },

        /**
         * #action
         * Fully remove a connection: tear down its tracks and live instance, then
         * delete its config.
         */
        deleteConnection(configuration: AnyConfigurationModel) {
          this.teardownConnection(configuration)
          return session.jbrowse.deleteConnectionConf(configuration)
        },

        /**
         * #action
         * Adds to the **config**, not the session: `jbrowse.connections`, which
         * every visitor to this instance loads. jbrowse-web overrides this so a
         * non-admin's connection goes to `sessionConnections` instead — see
         * WebSessionConnectionsMixin, whose `addSessionConnectionConf` adds to
         * the session specifically rather than to "wherever this user's edits
         * go".
         *
         * Applications without that override (Desktop, the embedded products)
         * have only this one destination, and it is the right one there: their
         * config and session are saved as a single document.
         */
        addConnectionConf(connectionConf: AnyConfiguration) {
          return session.jbrowse.addConnectionConf(connectionConf)
        },

        /**
         * #action
         */
        clearConnections() {
          self.connectionInstances.clear()
        },

        /**
         * #action
         * Snapshot an opened or edited connection track's config into
         * `connectionTrackConfigs` so it survives session reload; its edits
         * are deltas over that copy. No-op if the track resolves to no hub's
         * entry, a config or session track of the same id included, or is
         * already captured.
         */
        captureConnectionTrack(trackId: string) {
          if (!(trackId in self.connectionTrackConfigs)) {
            for (const conn of self.connectionInstances) {
              const track = conn.tracks.find(t => t.trackId === trackId)
              if (
                track &&
                (!isSessionWithTrackEdits(self) ||
                  self.trackBaseById(trackId) === track)
              ) {
                this.setConnectionTrackConfig(trackId, conn.connectionId, track)
                break
              }
            }
          }
        },

        /**
         * #action
         * Upsert one opened connection track's persisted config.
         */
        setConnectionTrackConfig(
          trackId: string,
          connectionId: string,
          config: TrackConfigEntry,
        ) {
          self.connectionTrackConfigs = {
            ...self.connectionTrackConfigs,
            [trackId]: { connectionId, config },
          }
        },

        /**
         * #action
         * Replace the search indexes a connection's hub declares; an empty list
         * drops its entry.
         */
        setConnectionTextSearchAdapters(
          connectionId: string,
          indexes: TextSearchAdapterConfig[],
        ) {
          const { [connectionId]: previous, ...rest } =
            self.connectionTextSearchAdapters
          if (indexes.length) {
            self.connectionTextSearchAdapters = {
              ...rest,
              [connectionId]: indexes,
            }
          } else if (previous) {
            self.connectionTextSearchAdapters = rest
          }
        },

        /**
         * #action
         * Drop a connection track's persisted config once no open view still
         * references it, so the session doesn't accumulate closed tracks. An
         * edited track keeps it: its edits are a delta over that copy, and
         * `teardownConnection` finds them through it.
         */
        pruneConnectionTrackConfig(trackId: string) {
          if (
            trackId in self.connectionTrackConfigs &&
            session.getReferring(trackId).length === 0 &&
            !(
              isSessionWithTrackEdits(self) && trackId in self.trackConfigDeltas
            )
          ) {
            const { [trackId]: _removed, ...rest } = self.connectionTrackConfigs
            self.connectionTrackConfigs = rest
          }
        },

        /**
         * #action
         * Lazily establish a single connection by id if it isn't already live;
         * the track selector calls it when the connection's category is
         * expanded. Fetches without launching a view or showing a success
         * snackbar; already-open tracks keep
         * rendering from `connectionTrackConfigs` meanwhile. Idempotent.
         */
        hydrateConnection(connectionId: string) {
          // makeConnection is idempotent (returns the existing live instance if
          // one matches), so no separate liveness check is needed
          const conf = self.connections.find(
            c => c.connectionId === connectionId,
          )
          if (conf) {
            this.makeConnection(conf, { silent: true })
          }
        },
      }
    })
    .postProcessSnapshot(snap => {
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      if (!snap) {
        return snap
      }
      const { connectionInstances, ...rest } = snap
      return rest as typeof snap
    })
}

/** Session mixin MST type for a session that has connections */
export type SessionWithConnectionsType = ReturnType<
  typeof ConnectionManagementSessionMixin
>

/** Instance of a session that has connections: `connectionInstances`,
 * `makeConnection()`, etc. */
export type SessionWithConnections = Instance<SessionWithConnectionsType>

/** Type guard for SessionWithConnections */
export function isSessionWithConnections(
  session: IAnyStateTreeNode,
): session is SessionWithConnections {
  return isBaseSession(session) && 'connectionInstances' in session
}
