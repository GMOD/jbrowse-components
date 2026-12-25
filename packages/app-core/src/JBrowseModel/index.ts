import { readConfObject } from '@jbrowse/core/configuration'
import { migrateRetiredDisplays } from '@jbrowse/core/pluggableElementTypes/models'
import { holdsPluginVersion } from '@jbrowse/core/pluginDefinitions'
import { expandLooseSearchIndex } from '@jbrowse/core/util/expandLooseSearchIndex'
import { expandLooseTrackConfig } from '@jbrowse/core/util/tracks'
import {
  cast,
  getParent,
  getSnapshot,
  isStateTreeNode,
  types,
} from '@jbrowse/mobx-state-tree'
import {
  assertNotReaddedDifferently,
  dropRetiredAccounts,
} from '@jbrowse/product-core'
import { toJS } from 'mobx'

import { JBrowseConfigF } from '../JBrowseConfig/index.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { BaseAssemblyConfigSchema } from '@jbrowse/core/assemblyManager'
import type {
  AnyConfiguration,
  AnyConfigurationModel,
  ConfigurationSchemaDefinition,
} from '@jbrowse/core/configuration'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'
import type RpcManager from '@jbrowse/core/rpc/RpcManager'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

// This config model always lives at rootModel.jbrowse, so its MST parent is the
// root model. This is the slice of the root model this file reaches for; typing
// it replaces `getParent<any>` so the contract is checked rather than assumed.
// setPluginsUpdated takes no argument: every product reacts to "plugins
// changed" by rebuilding the plugin manager (desktop reloads from disk, web
// reloads the page), so there is no state to pass.
interface JBrowseModelParent {
  rpcManager: RpcManager
  setPluginsUpdated: () => void
}

// A config with exactly one assembly is what every loose track and search index
// is on, so `assemblyNames` may be left off; with several, each has to say.
function expandLooseTracks(
  snapshot: Record<string, unknown>,
  pluginManager: PluginManager,
) {
  const { tracks, assemblies, aggregateTextSearchAdapters: indexes } = snapshot
  const only =
    Array.isArray(assemblies) && assemblies.length === 1
      ? (assemblies[0] as { name?: string }).name
      : undefined
  const expandedTracks = Array.isArray(tracks)
    ? tracks.map(t => {
        const track = expandLooseTrackConfig(t, pluginManager, only)
        return track && typeof track === 'object'
          ? migrateRetiredDisplays(pluginManager, track)
          : track
      })
    : tracks
  const expandedIndexes = Array.isArray(indexes)
    ? indexes.map(i => expandLooseSearchIndex(i, only ? [only] : undefined))
    : indexes
  const same = (a: unknown, b: unknown) =>
    !Array.isArray(a) || a.every((x, i) => x === (b as unknown[])[i])
  return same(expandedTracks, tracks) && same(expandedIndexes, indexes)
    ? snapshot
    : {
        ...snapshot,
        ...(expandedTracks ? { tracks: expandedTracks } : {}),
        ...(expandedIndexes
          ? { aggregateTextSearchAdapters: expandedIndexes }
          : {}),
      }
}

/**
 * #stateModel AppCoreJBrowseModel
 * #category root
 * Holds the loaded config file, usually at `rootModel.jbrowse`, with actions
 * that add and remove its assemblies and tracks. The model builds on the
 * [JBrowseRootConfig](/docs/config/jbrowserootconfig) config model, which a
 * state model can do because a config model is itself an MST tree.
 */
export function JBrowseModelF({
  pluginManager,
  assemblyConfigSchema,
  extraConfigSlots,
}: {
  pluginManager: PluginManager
  assemblyConfigSchema: BaseAssemblyConfigSchema
  extraConfigSlots?: ConfigurationSchemaDefinition
}) {
  const model = JBrowseConfigF({
    pluginManager,
    assemblyConfigSchema,
    extraConfigSlots,
  })
    .views(self => ({
      /**
       * #getter
       */
      get assemblyNames(): string[] {
        return self.assemblies.map(assembly => readConfObject(assembly, 'name'))
      },
      /**
       * #getter
       */
      get rpcManager(): RpcManager {
        return getParent<JBrowseModelParent>(self).rpcManager
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      addAssemblyConf(conf: AnyConfiguration) {
        const { name } = conf
        if (!name) {
          throw new Error('Can\'t add assembly with no "name"')
        }
        if (
          self.assemblies.some(a => a.name === name || a.aliases.includes(name))
        ) {
          throw new Error(
            `Can't add assembly with name "${name}", an assembly with that name already exists`,
          )
        }
        const length = self.assemblies.push(conf)
        return self.assemblies[length - 1]!
      },
      /**
       * #action
       */
      removeAssemblyConf(assemblyName: string) {
        const toRemove = self.assemblies.find(a => a.name === assemblyName)
        if (toRemove) {
          self.assemblies.remove(toRemove)
        }
      },
      /**
       * #action
       * Appends, or inserts at `index`, which is how an undone delete puts a
       * track back where it was. A `trackId` already in the catalog returns
       * that entry when the config matches it and throws when it differs.
       */
      addTrackConf(loose: { trackId: string; type?: string }, index?: number) {
        const trackConf = expandLooseTrackConfig(loose, pluginManager)
        const { type } = trackConf
        if (!type) {
          throw new Error(`track type not specified for "${trackConf.trackId}"`)
        }
        const entry = { ...trackConf, type }
        const existing = self.tracks.findLast(t => t.trackId === entry.trackId)
        if (existing) {
          assertNotReaddedDifferently(pluginManager, existing, entry)
          return existing
        } else {
          const at = Math.min(index ?? self.tracks.length, self.tracks.length)
          self.tracks = self.tracks.toSpliced(at, 0, entry)
          return self.tracks[at]
        }
      },
      /**
       * #action
       * Adds to the config's own `connections`, which every visitor to this
       * instance loads. Takes a snapshot as readily as a built config model —
       * the array coerces — since callers hand it plain JSON (a session spec's
       * `sessionConnections`, the CLI's add-connection output). A
       * `connectionId` already in the config returns that connection.
       */
      addConnectionConf(connectionConf: AnyConfiguration) {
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
      deleteConnectionConf(configuration: AnyConfigurationModel) {
        // key on connectionId: the connection schema's explicitIdentifier means
        // `.id` is undefined on every entry, so an id-based find always matched
        // the first connection and deleted the wrong one
        const elt = self.connections.find(
          conn => conn.connectionId === configuration.connectionId,
        )
        return elt ? self.connections.remove(elt) : false
      },
      /**
       * #action
       */
      deleteTrackConf(trackConf: AnyConfigurationModel | { trackId: string }) {
        const trackId = trackConf.trackId
        self.tracks = self.tracks.filter(t => t.trackId !== trackId)
      },
      /**
       * #action
       * Updates an existing track configuration. Used to sync editable configs
       * back to the frozen tracks array. A trackId the array repeats replaces
       * its last entry, the one the session resolves it to.
       */
      updateTrackConf(trackConf: { trackId: string; [key: string]: unknown }) {
        const { trackId } = trackConf
        const idx = self.tracks.findLastIndex(t => t.trackId === trackId)
        const old = self.tracks[idx]
        if (old) {
          const newTracks = [...self.tracks]
          newTracks[idx] = { type: old.type, ...trackConf }
          self.tracks = newTracks
        }
      },
      /**
       * #action
       */
      addPlugin(pluginDefinition: PluginDefinition) {
        self.plugins.push(pluginDefinition)
        getParent<JBrowseModelParent>(self).setPluginsUpdated()
      },
      /**
       * #action
       * Removes the entry the loaded copy came from — the version-pinned
       * definition, or the bare store ref that resolved to it. Not every entry
       * sharing a name or a ref, so the update flow's remove-then-add swaps one
       * version for another; `holdsPluginVersion` argues both halves.
       */
      removePlugin(pluginDefinition: PluginDefinition) {
        self.plugins = cast(
          self.plugins.filter(
            plugin => !holdsPluginVersion(plugin, pluginDefinition),
          ),
        )
        getParent<JBrowseModelParent>(self).setPluginsUpdated()
      },

      /**
       * #action
       * takes the live session or a plain session snapshot
       */
      setDefaultSessionConf(
        sessionConf: IStateTreeNode | { name: string; [key: string]: unknown },
      ) {
        const newDefault = isStateTreeNode(sessionConf)
          ? getSnapshot(sessionConf)
          : toJS(sessionConf)

        if (!newDefault.name) {
          throw new Error('default session must have a name')
        }

        self.defaultSession = cast(newDefault)
      },
      /**
       * #action
       */
      addInternetAccountConf(internetAccountConf: AnyConfigurationModel) {
        const { type } = internetAccountConf
        if (!type) {
          throw new Error('internet account type not specified')
        }
        const length = self.internetAccounts.push(internetAccountConf)
        return self.internetAccounts[length - 1]!
      },
      /**
       * #action
       */
      deleteInternetAccountConf(configuration: AnyConfigurationModel) {
        // key on internetAccountId, not the undefined `.id` (see
        // deleteConnectionConf) so the correct account is removed
        const elt = self.internetAccounts.find(
          a => a.internetAccountId === configuration.internetAccountId,
        )
        return elt ? self.internetAccounts.remove(elt) : false
      },
    }))

  // `tracks` stays frozen (ADR-032), so the loose `{ trackId, uri }` form is
  // expanded and a retired display type loaded as its successor here, where
  // the track selector and the trackId index read them, and never by a schema.
  return types.snapshotProcessor(model, {
    preProcessor(snapshot: Record<string, unknown>) {
      return expandLooseTracks(
        dropRetiredAccounts(snapshot, pluginManager),
        pluginManager,
      )
    },
  })
}
