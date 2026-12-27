import { migrateRetiredDisplays } from '@jbrowse/core/pluggableElementTypes/models'
import { isPlainObject } from '@jbrowse/core/util'
import { expandLooseSearchIndex } from '@jbrowse/core/util/expandLooseSearchIndex'
import { expandLooseTrackConfig } from '@jbrowse/core/util/tracks'

import type PluginManager from '@jbrowse/core/PluginManager'
import type {
  AnyConfiguration,
  AnyConfigurationModel,
} from '@jbrowse/core/configuration'
import type { BaseConnectionConfigModel } from '@jbrowse/core/pluggableElementTypes/models/baseConnectionConfig'
import type { IMSTArray, IType } from '@jbrowse/mobx-state-tree'

/**
 * The `tracks` and `aggregateTextSearchAdapters` a config snapshot holds, their
 * shorthand expanded and retired display types renamed. `tracks` is frozen, so
 * a retired type would stay spelt as written until the track hydrates, and the
 * track selector reads these entries before that. `assemblyName` is the
 * assembly a track or index naming none is on.
 */
export function expandLooseCatalog(
  snapshot: Record<string, unknown>,
  pluginManager: PluginManager,
  assemblyName: string | undefined,
) {
  const { tracks, aggregateTextSearchAdapters: indexes } = snapshot
  return {
    ...(Array.isArray(tracks)
      ? {
          tracks: tracks.map((t: unknown) => {
            const track = expandLooseTrackConfig(t, pluginManager, assemblyName)
            return isPlainObject(track)
              ? migrateRetiredDisplays(pluginManager, track)
              : track
          }),
        }
      : {}),
    ...(Array.isArray(indexes)
      ? {
          aggregateTextSearchAdapters: indexes.map((i: unknown) =>
            expandLooseSearchIndex(
              i,
              assemblyName ? [assemblyName] : undefined,
            ),
          ),
        }
      : {}),
  }
}

/** The actions a root config's own `connections` take. */
export function connectionConfActions(self: {
  connections: IMSTArray<IType<unknown, unknown, BaseConnectionConfigModel>>
}) {
  return {
    /**
     * #action
     * Adds to the config's own `connections`, which every visitor to this
     * instance loads. Takes a snapshot as readily as a built config model —
     * the array coerces — since callers hand it plain JSON (a session spec's
     * `sessionConnections`, the CLI's add-connection output). A
     * `connectionId` already in the config returns that connection.
     */
    addConnectionConf(
      connectionConf: AnyConfiguration,
    ): BaseConnectionConfigModel {
      const { connectionId, type } = connectionConf
      if (!type) {
        throw new Error('connection type not specified')
      }
      const existing = self.connections.find(
        c => c.connectionId === connectionId,
      )
      if (existing) {
        return existing
      }
      const length = self.connections.push(connectionConf)
      return self.connections[length - 1]!
    },
    /**
     * #action
     */
    deleteConnectionConf(configuration: AnyConfigurationModel): boolean {
      // key on connectionId: the connection schema's explicitIdentifier means
      // `.id` is undefined on every entry, so an id-based find always matched
      // the first connection and deleted the wrong one
      const elt = self.connections.find(
        conn => conn.connectionId === configuration.connectionId,
      )
      return elt ? self.connections.remove(elt) : false
    },
  }
}
