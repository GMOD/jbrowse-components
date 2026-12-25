import {
  HistoryManagementMixin,
  JBrowseModelF,
  PluginsUpdatedMixin,
  RootAppMenuMixin,
  aboutMenuItem,
  exportSessionMenuItem,
  helpMenuItem,
  importSessionMenuItem,
  newSessionMenuItem,
  onPluginsUpdated,
  processMutableMenuActions,
  redoMenuItem,
  undoMenuItem,
} from '@jbrowse/app-core'
import assemblyConfigSchemaFactory from '@jbrowse/core/assemblyManager/assemblyConfigSchema'
import { viewPartConfigSchema } from '@jbrowse/core/configuration/viewPartConfigSchema'
import { dedupePlugins } from '@jbrowse/core/pluginDefinitions'
import { addDisposer, types } from '@jbrowse/mobx-state-tree'
import {
  BaseRootModelFactory,
  HoldsKeysMixin,
  InternetAccountsRootModelMixin,
  getShareableSessionSnapshot,
  openConnectionMenuItem,
  openTrackMenuItem,
  preferencesMenuItem,
} from '@jbrowse/product-core'

import { version } from '../version.ts'

import type productSessionModelFactory from '../sessionModel/index.ts'
import type { AbstractWebRootModel } from '@jbrowse/app-core'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'
import type { RpcManagerOptions } from '@jbrowse/core/rpc/RpcManager'
import type { IsAny } from '@jbrowse/core/util/types'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type {
  AssertExtends,
  AssertNotAny,
  SessionSnapshot,
} from '@jbrowse/product-core'

/**
 * What a host needs to rebuild the app after its plugin set changed: the
 * plugins to `loadPlugins`, and the session to hand back as `session` so the
 * user lands where they were.
 */
export interface PluginsUpdate {
  plugins: PluginDefinition[]
  session: SessionSnapshot | undefined
}

/**
 * #stateModel JBrowseReactAppRootModel
 *
 * Holds the top-level state of the embeddable JBrowse React app: the loaded
 * config, the session, internet accounts and the app menus.
 *
 * Many properties of the root model are available through the session, and
 * we generally prefer using the session model (via e.g. `getSession`) over the
 * root model (via e.g. `getRoot`) in plugin code.
 */
export default function RootModel({
  pluginManager,
  sessionModelFactory,
  rpcManagerOptions,
}: {
  pluginManager: PluginManager
  sessionModelFactory: typeof productSessionModelFactory
  rpcManagerOptions?: RpcManagerOptions
}) {
  const assemblyConfigSchema = assemblyConfigSchemaFactory(pluginManager)
  return types
    .compose(
      BaseRootModelFactory({
        pluginManager,
        jbrowseModelType: JBrowseModelF({
          pluginManager,
          assemblyConfigSchema,
        }),
        sessionModelType: sessionModelFactory({
          pluginManager,
          assemblyConfigSchema,
        }),
        rpcManagerOptions,
      }),
      InternetAccountsRootModelMixin(pluginManager),
      RootAppMenuMixin(),
      PluginsUpdatedMixin(),
      HoldsKeysMixin(),
      HistoryManagementMixin(),
    )
    .props({
      /**
       * #property
       * The app bar across the top, a [](/docs/config/viewpart) object:
       * `{ show: false }` leaves out the menus, the session name and the
       * host's `headerButtons`.
       */
      menuBar: types.stripDefault(viewPartConfigSchema, {}),
    })

    .volatile(() => ({
      /**
       * #volatile
       */
      version,
      /**
       * #volatile
       * host hook for {@link PluginsUpdated}, set from createViewState's
       * `onPluginsUpdated`. Undefined means the host didn't ask to handle it.
       */
      pluginsUpdatedCallback: undefined as
        | ((args: PluginsUpdate) => void)
        | undefined,
    }))
    .actions(self => ({
      afterCreate() {
        // A plugin set can only change by rebuilding the plugin manager, and
        // this app cannot do that for itself: it never fetches plugins
        // (loadPlugins is the host's call, since createViewState is
        // synchronous), and it does not own the React tree it is mounted into.
        // window.location.reload() would reload the *host's* page and, with no
        // autosave behind it, lose the whole session. So hand the host what a
        // rebuild needs and let it remount; with no host hook, say so.
        addDisposer(
          self,
          onPluginsUpdated(self, () => {
            const { session } = self
            if (self.pluginsUpdatedCallback) {
              self.pluginsUpdatedCallback({
                plugins: dedupePlugins([
                  ...self.jbrowse.plugins,
                  ...(session?.sessionPlugins ?? []),
                ]),
                // `name` is restated so this satisfies SessionSnapshot: the
                // bake returns an open record, but the model guarantees the
                // session has one
                session: session
                  ? {
                      ...getShareableSessionSnapshot(session),
                      name: session.name,
                    }
                  : undefined,
              })
            } else {
              session?.notify(
                'Plugin changes take effect the next time this page loads',
                'info',
              )
            }
          }),
        )
      },
      /**
       * #action
       */
      setPluginsUpdatedCallback(callback: (args: PluginsUpdate) => void) {
        self.pluginsUpdatedCallback = callback
      },
    }))
    .actions(self => {
      // Nothing here saves the session being replaced, and replacing it clears
      // the undo history, so the notice is the way back to it
      function replaceSession(replace: () => void) {
        const { session } = self
        const closed =
          session && session.views.length > 0
            ? { ...getShareableSessionSnapshot(session), name: session.name }
            : undefined
        replace()
        if (closed) {
          self.session?.notify(`Closed "${closed.name}"`, 'info', {
            name: 'Undo',
            onClick: () => {
              pluginManager.preloadSessionTypes(closed).then(
                () => {
                  // offers back what was made since, as this does
                  replaceSession(() => {
                    self.setSession(closed)
                  })
                },
                (e: unknown) => {
                  console.error(e)
                  self.session?.notifyError(`${e}`, e)
                },
              )
            },
          })
        }
      }
      return {
        /**
         * #action
         * File > New session. A host calling `setDefaultSession` or
         * `setSession` itself gets no notice.
         */
        startNewSession() {
          replaceSession(() => {
            self.setDefaultSession()
          })
        },
        /**
         * #action
         * Opens an imported session file, under a fresh id
         */
        async openSessionCopy(snapshot: Record<string, unknown>) {
          const { id: _id, ...rest } = snapshot
          await pluginManager.preloadSessionTypes(rest)
          replaceSession(() => {
            self.setSession(rest)
          })
        },
      }
    })
    .views(self => ({
      /**
       * #method
       */
      menus() {
        return processMutableMenuActions(
          [
            {
              label: 'File',
              menuItems: () => [
                newSessionMenuItem({
                  setDefaultSession: () => {
                    self.startNewSession()
                  },
                }),
                importSessionMenuItem(),
                exportSessionMenuItem(),
                { type: 'divider' },
                openTrackMenuItem(),
                openConnectionMenuItem(),
              ],
            },
            {
              label: 'Add',
              menuItems: () => [],
            },
            {
              label: 'Tools',
              menuItems: () => [
                undoMenuItem(self.history),
                redoMenuItem(self.history),
                { type: 'divider' },
                preferencesMenuItem(pluginManager),
              ],
            },
            {
              label: 'Help',
              menuItems: () => [aboutMenuItem(), helpMenuItem()],
            },
          ],
          self.mutableMenuActions,
        )
      },
    }))
}

export type WebRootModelType = ReturnType<typeof RootModel>
export type WebRootModel = Instance<WebRootModelType>

// Verify the react-app root satisfies AbstractWebRootModel at compile time.
// react-app is a reduced web root: it deliberately omits the saved-session
// database (AbstractWebSessionDbRootModel), so it satisfies
// only the narrow contract its session (BaseWebSession, without the management
// mixin) requires.
export type _ReactAppRootModelContracts = AssertExtends<
  WebRootModel,
  AbstractWebRootModel
>
export type _SessionIsTyped = AssertNotAny<
  IsAny<NonNullable<WebRootModel['session']>>
>
