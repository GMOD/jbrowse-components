import { isPlainObject } from '@jbrowse/core/util'

import type { PastedTrackConf } from './parseTrackConfigs.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { PluggableElementTypeGroup } from '@jbrowse/core/PluginManager'
import type { AbstractSessionModel } from '@jbrowse/core/util'

export interface PastedTrackProblem {
  /** the setting's path in its track, led by the trackId where several were pasted */
  where: string
  message: string
}

// Every type this build registers, without slots, so that a plugin's is known
// by name and its settings go unjudged
function registeredTypes(
  pluginManager: PluginManager,
  group: PluggableElementTypeGroup,
) {
  return Object.fromEntries(
    pluginManager
      .getElementTypesInGroup(group)
      .map(({ name }) => [name, { slots: [] }]),
  )
}

// Whether `displayDefaults` may be read by a display a plugin added to the
// track's type, whose settings are not known: by any setting unknown to core's
// displays, or by all of them where `type` names it
function readByPluginDisplay(
  path: string,
  unknownSetting: boolean,
  defaults: unknown,
  pluginDisplays: string[],
) {
  const type = isPlainObject(defaults) ? defaults.type : undefined
  return (
    path.startsWith('displayDefaults.') &&
    pluginDisplays.length > 0 &&
    (unknownSetting ||
      (typeof type === 'string' && pluginDisplays.includes(type)))
  )
}

// The button's "Checking…" has to reach the screen before ajv's compile holds
// the page
function nextPaint() {
  return new Promise<void>(resolve => {
    requestAnimationFrame(() => {
      setTimeout(resolve, 0)
    })
  })
}

/**
 * What `jbrowse validate` says of the pasted tracks, read beside the session's
 * assemblies and tracks.
 */
export async function checkPastedTracks({
  confs,
  session,
  pluginManager,
}: {
  confs: PastedTrackConf[]
  session: AbstractSessionModel
  pluginManager: PluginManager
}): Promise<PastedTrackProblem[]> {
  // ajv, the config schema and the manifest: nothing may import this statically
  const { configManifest, coreSchemaValidator, trackTypeOf, validateConfig } =
    await import('@jbrowse/config-validator')
  await nextPaint()
  const { problems } = validateConfig(
    {
      assemblies: session.assemblyManager.assemblies.map(
        ({ name, aliases }) => ({ name, aliases }),
      ),
      plugins: pluginManager.runtimePluginDefinitions,
      tracks: confs,
    },
    {
      ...configManifest,
      tracks: {
        ...registeredTypes(pluginManager, 'track'),
        ...configManifest.tracks,
      },
      displays: {
        ...registeredTypes(pluginManager, 'display'),
        ...configManifest.displays,
      },
      adapters: {
        ...registeredTypes(pluginManager, 'adapter'),
        ...configManifest.adapters,
      },
      textSearchAdapters: {
        ...registeredTypes(pluginManager, 'text search adapter'),
        ...configManifest.textSearchAdapters,
      },
    },
    coreSchemaValidator,
    {
      trackIds: [
        ...session.tracks,
        ...(session.connectionInstances ?? []).flatMap(c => c.tracks),
      ].map(t => t.trackId),
    },
  )
  const pluginDisplaysOf = (conf: PastedTrackConf) => {
    const type = trackTypeOf({ ...conf })
    return pluginManager
      .getTrackElements()
      .filter(track => track.name === type)
      .flatMap(track => track.displayTypes.map(display => display.name))
      .filter(name => !Object.hasOwn(configManifest.displays, name))
  }
  return problems.flatMap(({ where, message, brief, unknownSetting }) => {
    const [, index, path = ''] = /^tracks\[(\d+)\]\.?(.*)$/.exec(where) ?? []
    const conf = index === undefined ? undefined : confs[Number(index)]
    return conf &&
      !readByPluginDisplay(
        path,
        !!unknownSetting,
        conf.displayDefaults,
        pluginDisplaysOf(conf),
      )
      ? [
          {
            where: [confs.length > 1 ? conf.trackId : '', path]
              .filter(Boolean)
              .join(': '),
            message: brief ?? message,
          },
        ]
      : []
  })
}
