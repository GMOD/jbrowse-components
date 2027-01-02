import { HubFile, SingleFileHub } from '@gmod/ucsc-hub'
import { getConf } from '@jbrowse/core/configuration'
import {
  getEnv,
  getSession,
  isLocalPathLocation,
  isUriLocation,
} from '@jbrowse/core/util'
import { openLocation } from '@jbrowse/core/util/io'
import {
  isSameAssemblyName,
  trackSearchIndexes,
} from '@jbrowse/core/util/tracks'
import { isAlive } from '@jbrowse/mobx-state-tree'

import { generateAssembly } from './generateAssembly.ts'
import { generateTracks } from './ucscTrackHub.ts'
import {
  fetchGenomesFile,
  fetchTrackDbFile,
  formatHubLoadSummary,
  hubBaseUrl,
  makeLocFromUri,
  parseWithIncludes,
} from './util.ts'

import type { UCSCTrackHubConnectionConfigModel } from './configSchema.ts'
import type { HubLocation, UnreadInclude } from './util.ts'
import type { RaStanza } from '@gmod/ucsc-hub'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { ConnectionDoConnectArg } from '@jbrowse/core/pluggableElementTypes/models'
import type { TextSearchAdapterConfig } from '@jbrowse/core/util/expandLooseSearchIndex'

type Self = ConnectionDoConnectArg<UCSCTrackHubConnectionConfigModel>

type Session = ReturnType<typeof getSession>

const TRACKDB_BATCH = 6

// whether the connection's `assemblyNames`, which may be empty for all, asks
// for a genome of the hub
function isListed(session: Session, assemblyNames: string[], genome: string) {
  return (
    assemblyNames.length === 0 ||
    assemblyNames.some(name =>
      isSameAssemblyName(name, genome, session.assemblyManager),
    )
  )
}

function noneListed(assemblyNames: string[]) {
  return new Error(
    `none of this hub's genomes is named ${assemblyNames.join(', ')}, as assemblyNames asks`,
  )
}

// fetch a single genome's trackDb (resolved against the genomes.txt location)
// and convert it into jbrowse track configs
async function loadGenomeTracks({
  genome,
  genomeName,
  genomesBaseUri,
  pluginManager,
}: {
  genome: RaStanza
  genomeName: string
  genomesBaseUri: string
  pluginManager: PluginManager
}) {
  const db = genome.data.trackDb
  if (!db) {
    throw new Error(`trackDb not found for ${genomeName}`)
  }
  const loc = makeLocFromUri(db, genomesBaseUri)
  const { trackDb, unreadIncludes } = await fetchTrackDbFile(loc, pluginManager)
  return {
    tracks: generateTracks({
      trackDb,
      trackDbLoc: loc,
      assemblyName: genomeName,
    }),
    unreadIncludes,
    trackErrors: trackDb.errors,
  }
}

async function readGenomeTracks(args: Parameters<typeof loadGenomeTracks>[0]) {
  try {
    return { loaded: await loadGenomeTracks(args), error: undefined }
  } catch (error) {
    return { loaded: undefined, error }
  }
}

function canAttach(session: Session, genome: RaStanza, genomeName: string) {
  return (
    session.assemblyManager.has(genomeName) ||
    !!(session.addSessionAssembly && genome.data.twoBitPath)
  )
}

function attach(
  session: Session,
  genome: RaStanza,
  genomeName: string,
  baseUri: string,
) {
  const { twoBitPath } = genome.data
  if (!session.assemblyManager.has(genomeName) && twoBitPath) {
    session.addSessionAssembly?.(generateAssembly(genome, twoBitPath, baseUri))
  }
}

// a genome whose trackDb could not be read still gets its assembly, unless that
// cannot be built either, which is then the genome's error
function attachOrError(
  session: Session,
  genome: RaStanza,
  genomeName: string,
  baseUri: string,
) {
  try {
    attach(session, genome, genomeName, baseUri)
    return undefined
  } catch (e) {
    return e
  }
}

async function connectSingleFileHub(
  self: Self,
  hubFileText: string,
  hubFileLocation: HubLocation,
) {
  const { pluginManager } = getEnv(self)
  const session = getSession(self)
  const { parsed, unreadIncludes } = await parseWithIncludes(
    hubFileText,
    hubFileLocation,
    pluginManager,
    text => new SingleFileHub(text),
  )
  if (!isAlive(self)) {
    return
  }
  const { genome, tracks: trackDb } = parsed
  const genomeName = genome.name!
  const assemblyNames = getConf(self, 'assemblyNames')
  if (!isListed(session, assemblyNames, genomeName)) {
    throw noneListed(assemblyNames)
  }
  if (!canAttach(session, genome, genomeName)) {
    // the hub's single genome isn't present and can't be added, so its tracks
    // would have nowhere to attach
    throw new Error(
      `Cannot load hub: assembly ${genomeName} is not present and ${
        genome.data.twoBitPath
          ? 'this session cannot add assemblies'
          : 'the hub supplies no sequence for it'
      }`,
    )
  }
  attach(session, genome, genomeName, hubBaseUrl(hubFileLocation))
  const tracks = generateTracks({
    trackDb,
    trackDbLoc: hubFileLocation,
    assemblyName: genomeName,
  })
  self.addTrackConfs(tracks)
  session.setConnectionTextSearchAdapters?.(
    self.configuration.connectionId,
    trackSearchIndexes(tracks),
  )
  const errors = [
    ...unreadIncludes.map(({ error }) => error),
    ...trackDb.errors,
  ]
  if (errors.length) {
    for (const error of errors) {
      console.error(error)
    }
    session.notify(
      formatHubLoadSummary(
        { [genomeName]: tracks.length },
        [],
        [],
        unreadIncludes.map(({ path }) => path),
        trackDb.errors,
      ),
      'warning',
    )
  }
  if (!self.silent) {
    // Launch through the extension point rather than session.addView so a
    // plugin that hooks LaunchView-LinearGenomeView sees hub-driven launches
    // too. Awaited because a plugin's handler may be async, and Strict
    // because the base model owns the failure policy (snackbar + break the
    // connection) and every other line here reports by throwing — the
    // swallowing variant would let a hub with an unresolvable assembly
    // report success and open nothing.
    await pluginManager.evaluateAsyncExtensionPointStrict(
      'LaunchView-LinearGenomeView',
      {
        session,
        assembly: genomeName,
        tracklist: true,
        loc: genome.data.defaultPos,
      },
    )
  }
}

async function connectMultiGenomeHub(
  self: Self,
  hubFileText: string,
  hubFileLocation: HubLocation,
) {
  const { pluginManager } = getEnv(self)
  const session = getSession(self)
  const genomeFile = new HubFile(hubFileText).data.genomesFile
  if (!genomeFile) {
    throw new Error('genomesFile not found on hub')
  }
  const assemblyNames = getConf(self, 'assemblyNames')
  const genomesLoc = makeLocFromUri(genomeFile, hubBaseUrl(hubFileLocation))
  const genomesFile = await fetchGenomesFile(genomesLoc, pluginManager)
  const genomesBaseUri = hubBaseUrl(genomesLoc)
  const trackCounts: Record<string, number> = {}
  const notLoadedAssemblies: string[] = []
  const unreadAssemblies: { genomeName: string; error: unknown }[] = []
  const unreadIncludes: UnreadInclude[] = []
  const trackErrors: Error[] = []
  const searchIndexes: TextSearchAdapterConfig[] = []
  const genomes = Object.entries(genomesFile.data).filter(([genomeName]) =>
    isListed(session, assemblyNames, genomeName),
  )
  if (assemblyNames.length > 0 && genomes.length === 0) {
    throw noneListed(assemblyNames)
  }
  // read a few at a time, and added in the hub's order
  for (let i = 0; i < genomes.length && isAlive(self); i += TRACKDB_BATCH) {
    const batch = await Promise.all(
      genomes.slice(i, i + TRACKDB_BATCH).map(async ([genomeName, genome]) => {
        const read = canAttach(session, genome, genomeName)
          ? await readGenomeTracks({
              genome,
              genomeName,
              genomesBaseUri,
              pluginManager,
            })
          : undefined
        return { genomeName, genome, read }
      }),
    )
    if (isAlive(self)) {
      for (const { genomeName, genome, read } of batch) {
        if (read) {
          const attachError = attachOrError(
            session,
            genome,
            genomeName,
            genomesBaseUri,
          )
          const { loaded } = read
          if (loaded && attachError === undefined) {
            self.addTrackConfs(loaded.tracks)
            trackCounts[genomeName] = loaded.tracks.length
            unreadIncludes.push(...loaded.unreadIncludes)
            trackErrors.push(...loaded.trackErrors)
            searchIndexes.push(...trackSearchIndexes(loaded.tracks))
          } else {
            unreadAssemblies.push({
              genomeName,
              error: attachError ?? read.error,
            })
          }
        } else {
          notLoadedAssemblies.push(genomeName)
        }
      }
    }
  }

  if (isAlive(self)) {
    const loadedAny = Object.keys(trackCounts).length > 0
    const [firstUnread] = unreadAssemblies
    if (firstUnread && !loadedAny) {
      throw firstUnread.error
    }
    session.setConnectionTextSearchAdapters?.(
      self.configuration.connectionId,
      searchIndexes,
    )
    const errors = [
      ...[...unreadAssemblies, ...unreadIncludes].map(({ error }) => error),
      ...trackErrors,
    ]
    for (const error of errors) {
      console.error(error)
    }
    const summary = formatHubLoadSummary(
      trackCounts,
      notLoadedAssemblies,
      unreadAssemblies.map(({ genomeName }) => genomeName),
      unreadIncludes.map(({ path }) => path),
      trackErrors,
    )
    if (summary && (errors.length || !self.silent)) {
      session.notify(
        summary,
        loadedAny && !errors.length ? 'success' : 'warning',
      )
    }
  }
}

export async function doConnect(self: Self) {
  const { pluginManager } = getEnv(self)
  const hubFileLocation = getConf(self, 'hubTxtLocation')
  if (
    !isUriLocation(hubFileLocation) &&
    !isLocalPathLocation(hubFileLocation)
  ) {
    throw new Error('UCSC track hubs must be loaded from a URL or local file')
  }
  const hubFileText = await openLocation(
    hubFileLocation,
    pluginManager,
  ).readFile('utf8')
  if (isAlive(self)) {
    await (/^\s*useOneFile\s+on\b/m.test(hubFileText)
      ? connectSingleFileHub(self, hubFileText, hubFileLocation)
      : connectMultiGenomeHub(self, hubFileText, hubFileLocation))
  }
}
