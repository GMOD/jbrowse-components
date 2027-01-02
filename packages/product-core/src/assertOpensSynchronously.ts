import type PluginManager from '@jbrowse/core/PluginManager'

/**
 * Explain a synchronous `createViewState` that failed on `session`, where the
 * session names a type whose model is still to be fetched. Only after the
 * failure: a session can name such a type and never build it.
 */
export function assertOpensSynchronously(
  pluginManager: PluginManager,
  session: unknown,
  cause: unknown,
) {
  const unloaded = pluginManager.unloadedSessionTypes(session)
  if (unloaded.length > 0) {
    throw new Error(
      `createViewState cannot open this session, because it names ${unloaded.join(', ')}, which JBrowse loads on demand. Use "await createViewStateAsync(options)" with the same options, or useCreateViewState(options) in a React component: https://jbrowse.org/jb2/docs/embedded_components/`,
      { cause },
    )
  }
}
