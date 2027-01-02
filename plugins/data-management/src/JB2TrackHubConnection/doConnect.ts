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
