import path from 'node:path'

import { fileNameOf, matchFormat } from '@jbrowse/add-track-core'

import { supported } from '../../types/common.ts'
import {
  parseCommaSeparatedString,
  readConfigFile,
  resolveConfigPath,
} from '../../utils.ts'

import type { Config, Track } from '../../base.ts'

function validatePrefixSize(value?: string): number | undefined {
  if (!value) {
    return undefined
  }
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(
      `Invalid prefixSize: "${value}". Must be a positive number.`,
    )
  }
  return parsed
}

export function prepareIndexDriverFlags(flags: {
  attributes: string
  exclude?: string
  include?: string
  quiet?: boolean
  prefixSize?: string
}) {
  return {
    policy: {
      attributes: parseCommaSeparatedString(flags.attributes),
      exclude:
        flags.exclude === undefined
          ? undefined
          : parseCommaSeparatedString(flags.exclude),
      include: flags.include
        ? parseCommaSeparatedString(flags.include)
        : undefined,
    },
    quiet: flags.quiet ?? false,
    prefixSize: validatePrefixSize(flags.prefixSize),
  }
}

export async function loadConfigForIndexing(
  target: string | undefined,
  out: string | undefined,
) {
  const configPath = await resolveConfigPath(target, out)
  // readConfigFile, not a bare readFileSync: run from the wrong directory, this
  // is the error the user sees, and it should name the config.json it looked for
  const config = await readConfigFile<Config>(configPath)
  return { config, configPath, outLocation: path.dirname(configPath) }
}

// v4 also took one assembly under a singular `assembly`
function assembliesOf(config: Config) {
  return config.assemblies ?? (config.assembly ? [config.assembly] : [])
}

// an assembly's name for each name or alias it goes by, so a track naming an
// assembly by an alias still belongs to it
function assemblyNamesByAlias(config: Config) {
  const byName = new Map<string, string>()
  for (const { name, aliases = [] } of assembliesOf(config)) {
    for (const n of [name, ...aliases]) {
      byName.set(n, name)
    }
  }
  return byName
}

export function canonicalAssemblyName(config: Config) {
  const byName = assemblyNamesByAlias(config)
  return (name: string) => byName.get(name) ?? name
}

export function getAssemblyNames(
  config: Config,
  assemblies?: string,
): string[] {
  const byName = assemblyNamesByAlias(config)
  const asms = assemblies
    ? [
        ...new Set(
          parseCommaSeparatedString(assemblies).map(name => {
            const canonical = byName.get(name)
            if (canonical === undefined) {
              throw new Error(
                `Assembly "${name}" is not in the config (${[...new Set(byName.values())].join(', ') || 'it has no assemblies'})`,
              )
            }
            return canonical
          }),
        ),
      ]
    : [...new Set(byName.values())]

  if (!asms.length) {
    throw new Error('No assemblies found')
  }

  return asms
}

export function formatDryRun(
  trackConfigs: Pick<Track, 'trackId' | 'adapter'>[],
) {
  return trackConfigs.map(t => `${t.trackId}\t${t.adapter?.type}`).join('\n')
}

// a track the index can name an assembly for
export type PlacedTrack = Track & { assemblyNames: string[] }

// A `{ trackId, uri }` track with the adapter its extension names, as the app
// opens it
function withAdapter(track: Track): Track {
  const { adapter, uri } = track
  const spec =
    !adapter && uri !== undefined
      ? matchFormat(fileNameOf(uri))?.spec
      : undefined
  return spec && 'adapterType' in spec
    ? { ...track, adapter: { type: spec.adapterType, uri } }
    : track
}

// why a track was left out, or undefined if it is indexable
function skipReason(
  track: Track,
  assemblyName: string | undefined,
  excludeSet: Set<string>,
  canonical: (name: string) => string,
) {
  if (!track.assemblyNames) {
    return 'names no assembly'
  } else if (
    assemblyName &&
    !track.assemblyNames.some(n => canonical(n) === canonical(assemblyName))
  ) {
    return `not in assembly '${assemblyName}'`
  } else if (excludeSet.has(track.trackId)) {
    return 'excluded with --excludeTracks'
  } else if (track.metadata?.skipTextIndex) {
    return 'metadata.skipTextIndex is set'
  } else if (!supported(track.adapter?.type)) {
    return `adapter type ${track.adapter?.type} is not indexable`
  } else {
    return undefined
  }
}

export function getTrackConfigs(
  config: Config,
  trackIds?: string[],
  assemblyName?: string,
  excludeTrackIds?: string[],
): PlacedTrack[] {
  // a config with one assembly may leave a track's assemblyNames off, as the
  // app reads it
  const assemblies = assembliesOf(config)
  const only = assemblies.length === 1 ? [assemblies[0]!.name] : undefined
  const tracks = (config.tracks ?? [])
    .map(t => (t.assemblyNames || !only ? t : { ...t, assemblyNames: only }))
    .map(withAdapter)

  // when specific trackIds are requested every one must exist; otherwise
  // consider all tracks in the config
  const requested = trackIds?.length
    ? trackIds.map(trackId => {
        const track = tracks.find(t => t.trackId === trackId)
        if (track) {
          return track
        } else {
          throw new Error(
            `Track not found in config.json for trackId ${trackId}, please add track configuration before indexing.`,
          )
        }
      })
    : tracks

  const excludeSet = new Set(excludeTrackIds)
  const canonical = canonicalAssemblyName(config)
  return requested.filter((track): track is PlacedTrack => {
    const reason = skipReason(track, assemblyName, excludeSet, canonical)
    // only narrate skips for tracks the user named: sweeping a multi-assembly
    // config otherwise prints a line per track per assembly
    if (reason && trackIds?.length) {
      console.log(`Skipping ${track.trackId}: ${reason}`)
    }
    return !reason
  })
}
