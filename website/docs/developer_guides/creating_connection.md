---
title: Custom connections
description:
  Add many tracks at once, or dynamically query a remote resource, with a
  connection type
guide_category: Plugins
---

A connection adds many tracks to a session at once, by reading a list of tracks
from somewhere else, such as a UCSC track hub. A connection type has four parts:
the registration, a config schema, a state model, and the function that fetches
the tracks. The files here are the built-in `JB2TrackHubConnection`, which reads
another JBrowse's `config.json`.

## Adding a connection type

<!-- include: plugins/data-management/src/JB2TrackHubConnection/index.ts -->

```ts
import { ConnectionType } from '@jbrowse/core/pluggableElementTypes'

import configSchema from './configSchema.ts'
import stateModelFactory from './model.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export default function JB2TrackHubConnectionF(pluginManager: PluginManager) {
  pluginManager.addConnectionType(() => {
    return new ConnectionType({
      name: 'JB2TrackHubConnection',
      configSchema,
      stateModel: stateModelFactory(pluginManager),
      displayName: 'JB2 Track Hub',
      description: 'A JBrowse 2 config file based trackhub',
      url: 'https://jbrowse.org/jb2/',
    })
  })
}
```

- **`name`** (required) is the type a config file writes.
- **`configSchema`** and **`stateModel`** (required) are below.
- **`displayName`** is what the "Add connection" dropdown lists, instead of
  `name`.
- **`description`** is the sentence under the dropdown once the type is
  selected.
- **`url`** is a link after the description, to the resource or its format.
- **`configEditorComponent`** replaces the built-in form for the connection's
  settings. It receives a `model` whose `target` is the connection config: write
  a slot with `model.target.setSlot('name', 'someNewName')`, and get the session
  with `getSession(model.target)`.

## Config schema

The schema declares what a user fills in to add the connection.
`baseConnectionConfig` supplies `name` and the other slots every connection has:

<!-- include: plugins/data-management/src/JB2TrackHubConnection/configSchema.ts -->

````ts
import { ConfigurationSchema, fillLocations } from '@jbrowse/core/configuration'
import { baseConnectionConfig } from '@jbrowse/core/pluggableElementTypes/models'

import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * #config JB2TrackHubConnection
 * Adds the tracks of another JBrowse 2 `config.json` to the session, along
 * with any assemblies it declares that the session lacks.
 *
 * #example
 * An entry in the config's `connections`, pointing at another JBrowse 2
 * `config.json`. Its tracks — and any assemblies it declares that the session
 * lacks — are added on connect, so one instance can publish a track set that
 * others subscribe to.
 * ```js
 * {
 *   type: 'JB2TrackHubConnection',
 *   connectionId: 'jb2_hub_example',
 *   name: 'Shared JBrowse 2 tracks',
 *   assemblyNames: ['hg38'],
 *   configJsonLocation: { uri: 'https://example.com/jbrowse/config.json' },
 * }
 * ```
 */

const JB2TrackHubConnection = ConfigurationSchema(
  'JB2TrackHubConnection',
  {
    /**
     * #slot
     */
    configJsonLocation: {
      type: 'fileLocation',
      defaultValue: {
        uri: 'https://mysite.com/path/to/config.json',
        locationType: 'UriLocation',
      },
      description:
        'location of the jb2 config file (usually called config.json)',
    },
    /**
     * #slot
     */
    assemblyNames: {
      type: 'stringArray',
      defaultValue: [],
      description:
        'optional list of genomes to import from this config.json, by name or alias; if empty all genomes will be imported',
    },
  },
  {
    /**
     * #baseConfiguration
     */
    baseConfiguration: baseConnectionConfig,
    closed: true,
    /**
     * #preProcessSnapshot
     *
     *
     * preprocessor to allow minimal config, where `uri` points at the jb2
     * config.json:
     *
     * ```json
     * {
     *   "type": "JB2TrackHubConnection",
     *   "connectionId": "jb2_hub_example",
     *   "name": "Shared JBrowse 2 tracks",
     *   "uri": "https://mysite.com/path/to/config.json"
     * }
     * ```
     */
    preProcessSnapshot: snap => {
      return snap.uri
        ? fillLocations(snap, {
            configJsonLocation: {
              uri: snap.uri,
              baseUri: snap.baseUri,
            },
          })
        : snap
    },
  },
)

export interface JB2TrackHubConnectionConfigModel extends Instance<
  typeof JB2TrackHubConnection
> {}

export default JB2TrackHubConnection
````

See [](/docs/developer_guides/configuration_schema) for the slot types.

## State model

The model composes `BaseConnectionModelFactory` and implements `connect()`,
which runs when the connection is added:

<!-- include: plugins/data-management/src/JB2TrackHubConnection/model.ts -->

```ts
import { ConfigurationReference } from '@jbrowse/core/configuration'
import { BaseConnectionModelFactory } from '@jbrowse/core/pluggableElementTypes/models'
import { isAlive, types } from '@jbrowse/mobx-state-tree'

import configSchema from './configSchema.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

/**
 * #stateModel JB2TrackHubConnection
 * Fetches another JBrowse 2 `config.json` on connect and adds its tracks to
 * the session.
 */
export default function JB2TrackHubConnection(pluginManager: PluginManager) {
  return types
    .compose(
      'JB2TrackHubConnection',
      BaseConnectionModelFactory(pluginManager),
      types.model({
        /**
         * #property
         */
        configuration: ConfigurationReference(configSchema),
        /**
         * #property
         */
        type: types.literal('JB2TrackHubConnection'),
      }),
    )
    .actions(self => ({
      /**
       * #action
       */
      async connect() {
        const { doConnect } = await import('./doConnect.ts')
        if (isAlive(self)) {
          await doConnect(self)
        }
      },
    }))
}
```

The `import()` loads the fetching code only when someone connects. `connect`
handles no errors of its own: when it throws, the base model shows the user the
error and removes the connection. Test `isAlive` after each `await`, because the
connection can be removed meanwhile.

## Fetching the tracks

`doConnect` reads the connection's configuration and adds the tracks:

<!-- include: plugins/data-management/src/JB2TrackHubConnection/doConnect.ts -->

```ts
import { getConf } from '@jbrowse/core/configuration'
import { getEnv, getSession, isUriLocation } from '@jbrowse/core/util'
import { addRelativeUris } from '@jbrowse/core/util/addRelativeUris'
import { expandSearchIndexes } from '@jbrowse/core/util/expandLooseSearchIndex'
import { localFileRefusal, openLocation } from '@jbrowse/core/util/io'
import {
  expandLooseTrackConfig,
  generateProblemTrackConf,
  isSameAssemblyName,
  trackSearchIndexes,
} from '@jbrowse/core/util/tracks'
import { isAlive } from '@jbrowse/mobx-state-tree'

import { resolve } from './util.ts'

import type { JB2TrackHubConnectionConfigModel } from './configSchema.ts'
import type { ConnectionDoConnectArg } from '@jbrowse/core/pluggableElementTypes/models'

type HubAssembly = Record<string, unknown> & {
  name: string
  aliases?: string[]
}

type HubTrack = Record<string, unknown> & {
  trackId?: string
  name?: string
  category?: string[]
  assemblyNames?: string[]
}

type HubConfig = Record<string, unknown> & {
  assemblies?: HubAssembly[]
  tracks?: HubTrack[]
  aggregateTextSearchAdapters?: unknown[]
}

export async function doConnect(
  self: ConnectionDoConnectArg<JB2TrackHubConnectionConfigModel>,
) {
  const session = getSession(self)
  const { pluginManager } = getEnv(self)
  const configJsonLocation = getConf(self, 'configJsonLocation')
  const assemblyNames = getConf(self, 'assemblyNames')
  if (!isUriLocation(configJsonLocation)) {
    throw new Error(
      'a JBrowse 2 connection resolves its tracks against the config.json URL, so its configJsonLocation takes a { "uri" } location',
    )
  }

  const configJson: HubConfig = JSON.parse(
    await openLocation(configJsonLocation, pluginManager).readFile('utf8'),
  )
  if (isAlive(self)) {
    const configUri = resolve(
      configJsonLocation.uri,
      configJsonLocation.baseUri,
    )
    addRelativeUris(configJson, new URL(configUri))
    const refusalOf = (entry: unknown) =>
      localFileRefusal(entry, configJsonLocation)
    const leftOut: string[] = []
    const isAllowed = (label: string, entry: unknown) => {
      const isRefused = refusalOf(entry) !== undefined
      if (isRefused) {
        leftOut.push(label)
      }
      return !isRefused
    }
    const everyGenome = assemblyNames.length === 0
    const isListed = (name: string) =>
      assemblyNames.some(listed =>
        isSameAssemblyName(listed, name, session.assemblyManager),
      )
    const { assemblies = [] } = configJson
    const listedAssemblies = assemblies.filter(
      ({ name, aliases = [] }) =>
        everyGenome || [name, ...aliases].some(isListed),
    )
    for (const assembly of listedAssemblies) {
      if (
        !session.assemblyManager.has(assembly.name) &&
        isAllowed(`assembly ${assembly.name}`, assembly)
      ) {
        session.addSessionAssembly?.(assembly)
      }
    }

    const listedNames = new Set(
      listedAssemblies.flatMap(({ name, aliases = [] }) => [name, ...aliases]),
    )
    const isAdmitted = (names: unknown) =>
      everyGenome ||
      (Array.isArray(names) &&
        names.some((name: string) => listedNames.has(name) || isListed(name)))
    // what a track or index naming no genome is on, as in a config.json that
    // is loaded itself
    const onlyGenome = assemblies.length === 1 ? assemblies[0]!.name : undefined
    const genomesOf = ({ assemblyNames }: HubTrack) =>
      assemblyNames ?? (onlyGenome ? [onlyGenome] : [])
    const tracks = (configJson.tracks ?? [])
      .filter(track => isAdmitted(genomesOf(track)))
      .map(track => {
        const refusal = refusalOf(track)
        const { trackId, name = trackId ?? 'unnamed', category } = track
        return refusal
          ? {
              ...generateProblemTrackConf(
                name,
                category,
                'Unsupported',
                refusal,
              ),
              ...(trackId ? { trackId } : {}),
              assemblyNames: genomesOf(track),
            }
          : expandLooseTrackConfig(track, pluginManager, onlyGenome)
      })
    if (listedAssemblies.length === 0 && tracks.length === 0 && !everyGenome) {
      throw new Error(
        `none of this hub's genomes is named ${assemblyNames.join(', ')}, as assemblyNames asks`,
      )
    }
    self.addTrackConfs(tracks)
    session.setConnectionTextSearchAdapters?.(self.configuration.connectionId, [
      ...expandSearchIndexes(
        configJson.aggregateTextSearchAdapters,
        onlyGenome ? [onlyGenome] : undefined,
      ).filter(
        index =>
          isAdmitted(index.assemblyNames) &&
          isAllowed(
            `search index ${index.textSearchAdapterId ?? index.uri ?? index.type}`,
            index,
          ),
      ),
      // a refused track is a problem track by now, naming no index
      ...trackSearchIndexes(tracks),
    ])
    if (!self.silent) {
      session.notify('Successfully loaded', 'success')
    }
    if (leftOut.length) {
      session.notify(
        `${getConf(self, 'name')}: left out ${leftOut.join(', ')}. A config on the web can only name files served over http or https, not files on this computer`,
        'warning',
      )
    }
  }
}
```

- **`addTrackConf`, `addTrackConfs` and `setTrackConfs`** add one track, add a
  list, or replace the list. They take track configs as `config.json` writes
  them, and expand a track given as a `trackId` and a `uri`.
- **A track type this JBrowse has no plugin for** is left out. One warning names
  those types when `connect` finishes.
- **`self.silent`** is true when a saved session reconnects on load. Test it
  before a notification or opening a view, or they repeat on every page load.

## See also

- [](/docs/developer_guides/creating_addtrack_workflow)
- [](/docs/developer_guides/configuration_schema)
- [](/docs/developer_guides/mst_patterns)
- [](/docs/developer_guides/pluggable_elements)
