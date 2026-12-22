import PluginManager, { corePluginRecords } from '@jbrowse/core/PluginManager'
import { setConf } from '@jbrowse/core/configuration'
import { pluginUrl } from '@jbrowse/core/pluginDefinitions'

import corePlugins from '../corePlugins.ts'
import sessionModelFactory from '../sessionModel/index.ts'
import RootModel from './rootModel.ts'

import type { WebSessionModel } from '../sessionModel/index.ts'
import type Plugin from '@jbrowse/core/Plugin'
import type {
  PluginDefinition,
  PluginHome,
} from '@jbrowse/core/pluginDefinitions'

interface CreateTestSessionArgs {
  adminMode?: boolean
  sessionSnapshot?: Record<string, unknown>
  jbrowseConfig?: {
    configuration?: Record<string, unknown>
    [key: string]: unknown
  }
  // pre-loaded runtime plugins, mirroring how createPluginManager builds
  // metadata so installed-plugin/session-plugin UI flows can be exercised
  runtimePlugins?: {
    plugin: Plugin
    definition: PluginDefinition
    home?: PluginHome
  }[]
}

function buildTestRoot(args?: CreateTestSessionArgs) {
  const {
    sessionSnapshot = {},
    adminMode = false,
    jbrowseConfig = {},
    runtimePlugins = [],
  } = args ?? {}
  const pluginManager = new PluginManager([
    ...corePluginRecords(corePlugins),
    ...runtimePlugins.map(({ plugin, definition, home }) => ({
      plugin,
      definition,
      metadata: { url: pluginUrl(definition), home },
    })),
  ]).createPluggableElements()

  // `jbrowseConfig` supplies every assembly there is: with none passed, the
  // session has an empty assembly list, so a track naming one is exercising
  // the unresolvable case rather than the case the test is named for.
  const root = RootModel({
    pluginManager,
    sessionModelFactory,
    adminMode,
  }).create(
    {
      jbrowse: {
        ...jbrowseConfig,
        configuration: {
          rpc: {
            defaultDriver: 'MainThreadRpcDriver',
          },
          ...jbrowseConfig.configuration,
        },
      },
    },
    { pluginManager },
  )
  return {
    pluginManager,
    root,
    snapshot: {
      name: 'testSession',
      ...sessionSnapshot,
    },
  }
}

function finishTestSession({
  pluginManager,
  root,
  snapshot,
}: ReturnType<typeof buildTestRoot>) {
  root.setSession(snapshot)

  const session = root.session as WebSessionModel
  for (const view of session.views) {
    view.setWidth(800)
  }
  pluginManager.setRootModel(root)
  pluginManager.configure()
  return session
}

// Importing this costs a suite seconds (6.7s against an empty suite's 2.0s,
// warm, one worker), nearly all of it the web plugin set. Declined: a faster
// fixture built from only the plugins a suite names, which would be a second
// way to build a session, the drift this function exists to prevent.
export function createTestSession(args?: CreateTestSessionArgs) {
  return finishTestSession(buildTestRoot(args))
}

/**
 * `createTestSession` for a session snapshot that names a view type whose state
 * model is registered lazily — `setSession` is synchronous and throws on one
 * that has not been loaded, so the load has to happen first.
 */
export async function createTestSessionAsync(args?: CreateTestSessionArgs) {
  const built = buildTestRoot(args)
  await built.pluginManager.preloadSessionTypes(built.snapshot)
  return finishTestSession(built)
}

/**
 * Adds a track `t1` to the session and renames it in its working copy, the way
 * a settings control does, leaving the session's 400 ms save pending.
 */
export function editTrackName(
  root: { pluginManager: PluginManager; session?: WebSessionModel },
  name: string,
) {
  const session = root.session!
  session.addSessionTrackConf({
    trackId: 't1',
    type: 'FeatureTrack',
    name: 'Original name',
    assemblyNames: ['volvox'],
  })
  const config = session.getEditableTrackConfig(
    't1',
    root.pluginManager.pluggableConfigSchemaType('track'),
  )!
  setConf(config, 'name', name)
}
