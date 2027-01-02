import { expandAssemblyShorthand } from '@jbrowse/core/assemblyManager/assemblyConfigSchema'
import {
  dedupePlugins,
  dropVendoredPlugins,
  pluginLabel,
  pluginsNotIn,
} from '@jbrowse/core/pluginDefinitions'
import { withPageBaseUri } from '@jbrowse/core/util/addRelativeUris'
import { expandLooseTrackConfig } from '@jbrowse/core/util/tracks'
import {
  assertOpensSynchronously,
  notifyPluginLoadFailures,
  registerLocalFiles,
  resolveLocalConfig,
  warnUnknownOptions,
} from '@jbrowse/product-core'

import createModel, { hasSession } from './createModel.ts'
import { destroyViewState } from './destroyViewState.ts'

import type { ViewModel } from './createModel.ts'
import type { PluginsUpdate } from './rootModel/rootModel.ts'
import type {
  Config,
  LocalFileInput,
  PluginInput,
  SessionSnapshot,
} from './types.ts'

export interface CreateViewStateOptions {
  config: Config
  plugins?: PluginInput[]
  /**
   * A serialized session to open now — e.g. one restored from a URL via
   * {@link decodeSession}, or a `getSnapshot(viewState.session)` you stored
   * yourself. It only decides what opens at launch: `config.defaultSession` is
   * left alone, so File → New session still returns to the app's own starting
   * state rather than to whatever was restored.
   */
  session?: SessionSnapshot
  /**
   * In-memory files, `name -> bytes`, that `config.tracks` may then refer to by
   * that name as if it were a URL — for a host whose data lives in a process
   * rather than at a URL (a notebook kernel, an R session), with no web server
   * and no CORS. They are read by byte range, so register an index under its
   * conventional sibling name (`peaks.bed.gz` + `peaks.bed.gz.tbi`) and the
   * file stays indexed: only the bytes the current view needs are touched.
   */
  localFiles?: LocalFileInput
  /**
   * `{ show: false }` leaves out the app bar: the menus, the session name and
   * your `headerButtons`. For a page with its own controls.
   */
  menuBar?: { show?: boolean }
  /** Builds the RPC worker; without it, data loads on the main thread: https://jbrowse.org/jb2/docs/embedded_components/#the-rpc-worker */
  makeWorkerInstance?: () => Worker
  /**
   * Called when something changes the plugin set — the plugin store widget,
   * `session.addSessionPlugin`. A plugin set can only change by rebuilding the
   * plugin manager, which this app can't do for itself (it never fetches
   * plugins, and it doesn't own the React tree it's mounted into), so it hands
   * you what a rebuild needs: `await loadPlugins(plugins)`, then remount with
   * the new `plugins` and the given `session` so the user lands where they
   * were. Without this, the change is only reported to the user.
   */
  onPluginsUpdated?: (args: PluginsUpdate) => void
}

export default function createViewState(
  opts: CreateViewStateOptions,
): ViewModel {
  const { plugins = [], makeWorkerInstance } = opts
  const { model, pluginManager } = createModel({
    runtimePlugins: plugins,
    makeWorkerInstance,
  })
  try {
    return finishCreateViewState(opts, model, pluginManager)
  } catch (e) {
    assertOpensSynchronously(
      pluginManager,
      opts.session ?? opts.config.defaultSession,
      e,
    )
    throw e
  }
}

/**
 * `createViewState` for a config or session naming lazily registered view
 * types: preloads their state models. The synchronous `createViewState`
 * throws on one.
 */
export async function createViewStateAsync(opts: CreateViewStateOptions) {
  const { plugins = [], makeWorkerInstance } = opts
  const { model, pluginManager } = createModel({
    runtimePlugins: plugins,
    makeWorkerInstance,
  })
  // `defaultSession` even beside a `session`: File → New session opens it later
  await pluginManager.preloadSessionTypes(
    opts.config.defaultSession,
    opts.config.tracks,
  )
  await pluginManager.preloadSessionTypes(opts.session, opts.config.tracks)
  return finishCreateViewState(opts, model, pluginManager)
}

function finishCreateViewState(
  opts: CreateViewStateOptions,
  model: ReturnType<typeof createModel>['model'],
  pluginManager: ReturnType<typeof createModel>['pluginManager'],
): ViewModel {
  const {
    config,
    session,
    onPluginsUpdated,
    localFiles,
    menuBar,
    plugins: _plugins,
    makeWorkerInstance: _makeWorkerInstance,
    ...unread
  } = opts
  warnUnknownOptions('createViewState', unread)
  // the config model's own default for this slot, restated because a root with
  // no session at all is a different (broken) state than one with an empty
  // session — `session` is a types.maybe, so passing undefined means "no
  // session", not "the default one"
  const { defaultSession = { name: 'New Session' } } = config
  const onlyAssembly =
    config.assemblies.length === 1 ? config.assemblies[0]!.name : undefined
  // the `plugins` that carried a definition (a bare plugin class carries none),
  // including one whose install() threw, which its own notice reports
  const loaded = [
    ...pluginManager.runtimePluginDefinitions,
    ...pluginManager.installFailures.map(f => f.definition),
  ]
  const blobs = localFiles ? registerLocalFiles(localFiles) : undefined
  const stateTree = model.create(
    {
      jbrowse: {
        ...config,
        tracks: config.tracks?.map(t =>
          resolveLocalConfig(
            expandLooseTrackConfig(t, pluginManager, onlyAssembly),
            pluginManager,
            blobs,
          ),
        ),
        connections: withPageBaseUri(config.connections),
        aggregateTextSearchAdapters: withPageBaseUri(
          config.aggregateTextSearchAdapters,
        ),
        defaultSession: withPageBaseUri(config.defaultSession),
        // The assemblies too, not only the tracks: a sequence adapter is the
        // same shape, and a host whose genome is a file on disk rather than a
        // hub — a non-model organism, an in-house build — has nowhere to put it.
        // Their own shorthand is expanded first, by a different door than an
        // adapter's — see the lgv product's createViewState for why.
        assemblies: config.assemblies.map(a =>
          resolveLocalConfig(
            expandAssemblyShorthand(a, pluginManager),
            pluginManager,
            blobs,
          ),
        ),
        // The plugins the host loaded for us belong in the app's own plugin
        // list, not only in the plugin manager. `onPluginsUpdated` answers
        // "what does a rebuild have to load" out of `jbrowse.plugins`, so a
        // list holding only the config's own entries hands the host back a set
        // missing everything it passed as `plugins` — and remounting on that
        // set silently drops them. <JBrowse>/createApp take no `config.plugins`
        // at all, so for those this is the only place they are written down.
        plugins: dedupePlugins([...(config.plugins ?? []), ...loaded]),
      },
      menuBar,
    },
    { pluginManager },
  )
  pluginManager.setRootModel(stateTree)
  pluginManager.configure()
  try {
    stateTree.setSession(withPageBaseUri(session ?? defaultSession))
  } catch (e) {
    destroyViewState(stateTree)
    throw e
  }
  if (!hasSession(stateTree)) {
    throw new Error('createViewState built a root with no session')
  }

  if (onPluginsUpdated) {
    stateTree.setPluginsUpdatedCallback(onPluginsUpdated)
  }

  // A config.json names its plugins in `config.plugins`, and a session that was
  // shared or saved out of jbrowse-web can carry its own in `sessionPlugins`.
  // That app fetches both itself; this one can't, because fetching is async and
  // this function is synchronous, so the host has to await loadPlugins and pass
  // the result in. Silently opening a session whose plugins are missing is the
  // worst outcome — every track that needed one then fails on its own, far from
  // the cause — so name the ones that never arrived.
  //
  // Compared against what was actually loaded rather than "did the host pass
  // anything at all": a host that loads two of the three a config names has the
  // same problem for the third, and used to hear nothing. Vendored names go
  // first, since core already bundles those and `loadPlugins` drops them, so
  // they are never among the loaded definitions.
  const missing = pluginsNotIn(
    dropVendoredPlugins(
      dedupePlugins([
        ...(config.plugins ?? []),
        ...stateTree.session.sessionPlugins,
      ]),
    ),
    loaded,
  )
  if (missing.length > 0) {
    console.warn(
      `This config/session names ${missing.length} plugin(s) that were not passed in, and createViewState does not fetch them: ${missing.map(d => pluginLabel(d)).join(', ')}. Load them yourself: const plugins = await loadPlugins(defs); createViewState({ config, plugins })`,
    )
  }

  notifyPluginLoadFailures(stateTree.session, pluginManager.installFailures)
  return stateTree
}
