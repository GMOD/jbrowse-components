import { getConf } from '@jbrowse/core/configuration'
import { holdsPlugin, samePlugin } from '@jbrowse/core/pluginDefinitions'
import { editableConfig, pluralize } from '@jbrowse/core/util'
import {
  restoreFileHandles,
  restoreFileHandlesFromSnapshot,
} from '@jbrowse/core/util/tracks'
import {
  cast,
  flow,
  getParent,
  getSnapshot,
  isAlive,
  types,
} from '@jbrowse/mobx-state-tree'
import {
  TrackMenuItemsSessionMixin,
  copyTrackSnapshot,
  finalizeSession,
  trackActionItems,
} from '@jbrowse/product-core'

import { AppSessionModel } from '../AppSession/index.ts'
import { loadedFromEntry } from '../PluginsUpdated/index.ts'
import { WebSessionConnectionsMixin } from './SessionConnections.ts'

import type {
  AbstractWebRootModel,
  AbstractWebSessionDbRootModel,
} from './WebRootModel.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { BaseAssemblyConfigSchema } from '@jbrowse/core/assemblyManager'
import type {
  AnyConfiguration,
  AnyTrackConfig,
} from '@jbrowse/core/configuration'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'
import type { MenuItem } from '@jbrowse/core/ui'
import type { TrackActionView } from '@jbrowse/core/util/types'

/**
 * #stateModel BaseWebSessionModel
 *
 * Composable web session shared by jbrowse-web and react-app, before
 * `finalizeSession` (the snapshotProcessor can't be `compose`d).
 * jbrowse-web composes `WebSessionManagementMixin` onto this; react-app uses it
 * as-is.
 */
export function BaseWebSessionModel({
  pluginManager,
  assemblyConfigSchema,
}: {
  pluginManager: PluginManager
  assemblyConfigSchema: BaseAssemblyConfigSchema
}) {
  return types
    .compose(
      'WebCoreSessionModel',
      AppSessionModel({ pluginManager, assemblyConfigSchema }),
      WebSessionConnectionsMixin(pluginManager),
      TrackMenuItemsSessionMixin(pluginManager),
    )
    .props({
      /**
       * #property
       */
      sessionPlugins: types.array(
        types.frozen<PluginDefinition & { name: string }>(),
      ),
    })
    .volatile(() => ({
      /**
       * #volatile
       */
      pendingFileHandleIds: [] as string[],
    }))
    .views(self => ({
      // `tracks` (with session-override shadowing) comes from
      // SessionTracksManagerSessionMixin — no need to redefine it here
      /**
       * #getter
       */
      get root(): AbstractWebRootModel {
        return getParent<AbstractWebRootModel>(self)
      },
    }))

    .views(self => ({
      /**
       * #method
       * whether the user may edit this track's config (admins may edit any;
       * everyone else only session tracks)
       */
      canEditTrack(trackId: string): boolean {
        return (
          self.adminMode || self.sessionTracks.some(t => t.trackId === trackId)
        )
      },

      /**
       * #getter
       */
      get shareURL() {
        return getConf(editableConfig(self), 'shareURL')
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      addAssemblyConf(conf: AnyConfiguration) {
        const name = String(conf.name)
        if (self.findAssemblyConf(name)) {
          throw new Error(
            `Can't add assembly with name "${name}", an assembly with that name already exists`,
          )
        }
        editableConfig(self).addAssemblyConf(conf)
      },
      /**
       * #action
       */
      addSessionPlugin(plugin: PluginDefinition & { name: string }) {
        self.sessionPlugins = cast([
          ...self.sessionPlugins.filter(p => !samePlugin(p, plugin)),
          plugin,
        ])
        self.root.setPluginsUpdated()
      },

      /**
       * #action
       * asks for the whole-app reload only when a plugin the loader took from
       * the session list came from the entry or from the definition passed,
       * which a session opened since the load may not list; removing one that
       * did not load changes nothing until the next load
       */
      removeSessionPlugin(pluginDefinition: PluginDefinition) {
        // A snapshot can list one plugin at two urls, so the name is the
        // fallback for a descriptor no entry's url or store ref matches.
        const held = self.sessionPlugins.filter(p =>
          holdsPlugin(p, pluginDefinition),
        )
        const removed =
          held.length > 0
            ? held
            : self.sessionPlugins.filter(p => samePlugin(p, pluginDefinition))
        const rebuild = [pluginDefinition, ...removed].some(entry =>
          loadedFromEntry(pluginManager, 'session', entry),
        )
        self.sessionPlugins = cast(
          self.sessionPlugins.filter(p => !removed.includes(p)),
        )
        if (rebuild) {
          self.root.setPluginsUpdated()
        }
      },

      /**
       * #action
       */
      // the snapshot is typed the way the root that consumes it types it, not
      // as `SnapshotIn<typeof self>`: the latter is this whole composed model's
      // snapshot, and naming it here makes the emitted .d.ts inline the entire
      // session shape into this one signature — past the length tsc will
      // serialize (TS7056), which fails the packed build for every consumer.
      setSession(sessionSnapshot: Record<string, unknown>) {
        self.root.setSession(sessionSnapshot)
      },
    }))
    .views(self => ({
      /**
       * #method
       * raw track actions (Settings, Copy, Delete) without submenu wrapper
       */
      getTrackActions(
        config: AnyTrackConfig,
        view?: TrackActionView,
      ): MenuItem[] {
        return trackActionItems({
          session: self,
          config,
          view,
          canEdit: self.canEditTrack(config.trackId),
          // a non-admin's copy is routed to sessionTracks (see addTrackConf) and
          // the selector groups it under "Session tracks" from that membership;
          // clear the original category so it isn't also nested there
          makeCopy: () =>
            copyTrackSnapshot(config, {
              clearCategory: !self.adminMode,
            }),
        })
      },
    }))
    .actions(self => ({
      setPendingFileHandleIds(ids: string[]) {
        self.pendingFileHandleIds = ids
      },
    }))
    .actions(self => ({
      afterAttach() {
        // themeName is persisted by ThemeManagerSessionMixin's own autorun,
        // which writes the *raw* selection rather than the `themeName` getter's
        // coerced one — a second writer here overwrote it with 'default'
        // whenever the chosen theme wasn't currently registered, permanently
        // losing the selection instead of restoring it once the plugin
        // providing that theme loads again.
        //
        // The IndexedDB round-trip below outlives a session swap (setSession
        // destroys this node), so the result lands on a dead node unless the
        // write is gated on liveness.
        restoreFileHandlesFromSnapshot(
          self.adminMode
            ? [getSnapshot(self), getSnapshot(self.jbrowse)]
            : getSnapshot(self),
          false,
        )
          .then(results => {
            const pending = results.filter(r => !r.success && !r.missing)
            const missing = results.filter(r => !r.success && r.missing).length
            if (isAlive(self)) {
              if (pending.length > 0) {
                self.setPendingFileHandleIds(pending.map(r => r.handleId))
              }
              if (missing > 0) {
                self.notify(
                  `${missing} local ${pluralize(missing, 'file')} in this session ${pluralize(missing, 'is', 'are')} unknown to this browser; choose ${pluralize(missing, 'it', 'them')} again from ${pluralize(missing, 'its track', 'their tracks')}`,
                  'warning',
                )
              }
            }
          })
          .catch((err: unknown) => {
            console.error('Error restoring file handles:', err)
            if (isAlive(self)) {
              self.notifyError(`Error restoring file handles: ${err}`, err)
            }
          })
      },
      restorePendingFileHandles: flow(function* restorePendingFileHandles() {
        const results: Awaited<ReturnType<typeof restoreFileHandles>> =
          yield restoreFileHandles(self.pendingFileHandleIds, true)
        if (isAlive(self)) {
          self.setPendingFileHandleIds(
            results.filter(r => !r.success && !r.missing).map(r => r.handleId),
          )
        }
      }),
    }))
}

/**
 * Finalized web session without the session-database management surface, used
 * by the embedded react-app; jbrowse-web composes `WebSessionManagementMixin`
 * before finalizing. This is just {@link BaseWebSessionModel} run through
 * `finalizeSession`, so its state-model shape is documented there (the
 * autogen documents a single composable model per source file).
 */
export function BaseWebSession(args: {
  pluginManager: PluginManager
  assemblyConfigSchema: BaseAssemblyConfigSchema
}) {
  return finalizeSession(
    args.pluginManager,
    BaseWebSessionModel(args)
      .views(() => ({
        /**
         * #getter
         * the page that mounts the app wrote its config
         */
        get trustsConfigThemes() {
          return true
        },
      }))
      .actions(self => ({
        /**
         * #action
         * Opens a session file in place of this session, which the root offers
         * back
         */
        openSessionCopy(snapshot: Record<string, unknown>) {
          return getParent<
            Pick<AbstractWebSessionDbRootModel, 'openSessionCopy'>
          >(self).openSessionCopy(snapshot)
        },
      })),
  )
}
