import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { expandAssemblySequence } from '@jbrowse/core/assemblyManager/assemblyConfigSchema'
import { addRelativeUris } from '@jbrowse/core/util/addRelativeUris'
import {
  STDIN_ARG,
  assemblyNamed,
  buildComparative,
  comparativeRole,
  fileTrack,
  genomeAssembly,
  hasComparativeArgs,
  hostedComparative,
  jsonFile,
  jsonInput,
  modifierValue,
  uniqueId,
} from '@jbrowse/launch-args'

import { makeMultiWiggleTrackConfig } from './makeConfigs.ts'

import type {
  Assembly,
  Config,
  ConfigFile,
  OpenTrack,
  Opts,
  SpecConfig,
  TextSearchAdapter,
  Track,
} from './types.ts'
import type { ComparativeRow, Entry, HostedConfig } from '@jbrowse/launch-args'

const FASTA_HINT = ', use --fasta if you mean to pass a FASTA file'

// a flag's JSON, from stdin, a file or the value itself, with the directory
// the paths inside it resolve against
function read(flag: string, value: string, hint = '', source = jsonInput) {
  const { text, file } = source(`--${flag}`, value)
  const name = file ?? (value === STDIN_ARG ? 'stdin' : `--${flag}`)
  return {
    data: parseJson(text, name, hint),
    name,
    baseDir: file ? path.dirname(path.resolve(file)) : process.cwd(),
  }
}

function parseJson(text: string, name: string, hint: string): unknown {
  try {
    return JSON.parse(text)
  } catch (e) {
    throw new Error(`Failed to parse ${name} as JSON${hint}`, { cause: e })
  }
}

// A comma-separated URL list, or a `.json` array of URLs or subadapter objects
function readMultiWiggleSources(file: string): unknown[] {
  if (file !== STDIN_ARG && !file.toLowerCase().endsWith('.json')) {
    return file
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
  }
  const { data, name, baseDir } = read('multiwig', file, '', jsonFile)
  if (!Array.isArray(data)) {
    throw new Error(
      `${name}: expected a JSON array of BigWig URLs or subadapter objects`,
    )
  }
  resolveLocalPaths(data, baseDir)
  return data
}

function resolveLocalPaths(value: unknown, baseDir: string) {
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    for (const key of Object.keys(obj)) {
      const val = obj[key]
      if (key === 'localPath' && typeof val === 'string') {
        obj.localPath = path.resolve(baseDir, val)
      } else {
        resolveLocalPaths(val, baseDir)
      }
    }
  }
}

function readTrackArray(file: string): Track[] {
  const { data, name, baseDir } = read('trackConfigs', file, FASTA_HINT)
  if (!Array.isArray(data)) {
    throw new Error(`${name}: expected a JSON array of tracks`)
  }
  const tracks = data as Track[]
  for (const track of tracks) {
    resolveLocalPaths(track, baseDir)
  }
  return tracks
}

// two files with one basename would otherwise share a trackId
function uniqueTrackId(used: Set<string>, base: string) {
  const id = uniqueId(used, base)
  if (id !== base) {
    console.warn(
      `Warning: more than one track is named "${base}"; opening this one as "${id}". Pass name:<label> to tell them apart.`,
    )
  }
  return id
}

function readConfigFile(file: string) {
  const { data, baseDir } = read('config', file, FASTA_HINT)
  const config = data as ConfigFile
  resolveLocalPaths(config, baseDir)
  addRelativeUris(config, pathToFileURL(`${baseDir}${path.sep}`))
  return config
}

// A raw session or an exported `{ session }`. A session from the LGV-only host
// holds its one view as `view`.
function oneViewSession(raw: Record<string, unknown>) {
  const session = (raw.session ?? raw) as Record<string, unknown>
  const { view, ...rest } = session
  const views: unknown[] = Array.isArray(session.views)
    ? session.views
    : view
      ? [view]
      : []
  if (views.length > 1) {
    console.warn(
      `Warning: the session has ${views.length} views; only the first is exported`,
    )
  }
  return views.length > 0 ? { ...rest, views: views.slice(0, 1) } : session
}

interface ResolvedAssemblies {
  assemblies: Assembly[]
  assembly: Assembly
  comparativeRows?: ComparativeRow[]
  aggregateTextSearchAdapters?: TextSearchAdapter[]
  syntenyTracks: Track[]
}

function configAssemblies(
  file: ConfigFile,
  asm: string | undefined,
): ResolvedAssemblies | undefined {
  const assemblies = (file.assemblies ?? []).map(expandAssemblySequence)
  const assembly =
    asm && assemblies.length > 0
      ? assemblyNamed(assemblies, asm)
      : assemblies[0]
  return assembly
    ? {
        assemblies,
        assembly,
        aggregateTextSearchAdapters: file.aggregateTextSearchAdapters,
        syntenyTracks: [],
      }
    : undefined
}

function comparativeAssemblies(
  argv: Entry[],
  hostedConfigs: ReadonlyMap<string, HostedConfig<Assembly>>,
): ResolvedAssemblies {
  const comparative = buildComparative(argv)
  const hosted = hostedComparative(
    comparative.rows,
    comparative.syntenyTracks,
    hostedConfigs,
  )
  const assemblies = [
    ...comparative.assemblies,
    ...hosted.assemblies.map(expandAssemblySequence),
  ]
  return {
    assemblies,
    assembly:
      assemblies.find(a => a.name === comparative.rows[0]?.assembly) ??
      assemblies[0]!,
    comparativeRows: comparative.rows,
    aggregateTextSearchAdapters: hosted.textSearchAdapters,
    syntenyTracks: [...comparative.syntenyTracks, ...hosted.tracks],
  }
}

function genomeFileAssemblies([flag, values]: Entry): ResolvedAssemblies {
  const { assembly, unused } = genomeAssembly(flag, values, 'refseq')
  if (unused.length) {
    throw new Error(
      `${values[0]} takes aliases: and cytobands:, not ${unused.join(' ')}`,
    )
  }
  return { assemblies: [assembly], assembly, syntenyTracks: [] }
}

function withTracks(base: Track[], added: Track[]) {
  const tracks = [...base]
  for (const track of added) {
    const existing = tracks.findIndex(t => t.trackId === track.trackId)
    if (existing === -1) {
      tracks.push(track)
    } else {
      tracks[existing] = track
    }
  }
  return tracks
}

/**
 * `configObject` is a fetched config standing in for the --config file. It is
 * not changed, so a batch hands the same one to every record.
 */
export function readData(
  {
    assembly: asm,
    config,
    session,
    fasta,
    defaultSession,
    trackConfigs,
    trackList = [],
    argv = [],
  }: Opts,
  configObject?: ConfigFile,
  hostedConfigs: ReadonlyMap<string, HostedConfig<Assembly>> = new Map(),
  { sessionAssemblies = [], sessionTracks = [] }: SpecConfig = {},
): Config {
  const comparative = hasComparativeArgs(argv)
  const isGenome = (entry: Entry) =>
    entry[0] !== 'genome' && comparativeRole(entry) === 'genome'
  const genome: Entry | undefined =
    argv.find(isGenome) ??
    (fasta ? ['fasta', [fasta]] : undefined) ??
    trackList.find(isGenome)

  const base = configObject ?? (config ? readConfigFile(config) : {})
  const file = {
    ...base,
    assemblies: [...(base.assemblies ?? []), ...sessionAssemblies],
    tracks: withTracks(base.tracks ?? [], sessionTracks),
  }
  const fromConfig = configAssemblies(file, asm)
  // the config's assemblies would win, dropping the genome file and every
  // comparison file bound to it
  if (fromConfig && genome) {
    throw new Error(
      `${genome[1][0]} is a genome, and the config (--config or --genome) names its own; pass one or the other, and --assembly <name> to choose among the config's`,
    )
  } else if (fromConfig && comparative) {
    throw new Error(
      "a comparative view stacks genome files and --genome names, and --config names its own genomes; pass those, or a --spec naming the config's comparison tracks",
    )
  }
  const resolved =
    fromConfig ??
    (comparative
      ? comparativeAssemblies(argv, hostedConfigs)
      : genome
        ? genomeFileAssemblies(genome)
        : undefined)
  if (!resolved) {
    throw new Error(
      'no assembly specified: pass a genome file (an indexed FASTA from samtools faidx, a 2bit, or a .chrom.sizes), --fasta, --genome, or --config',
    )
  }
  const { assembly, syntenyTracks, ...assemblies } = resolved

  const tracks = withTracks(
    file.tracks,
    trackConfigs ? readTrackArray(trackConfigs) : [],
  )
  const usedTrackIds = new Set(tracks.map(t => t.trackId))
  for (const track of syntenyTracks) {
    tracks.push({
      ...track,
      trackId: uniqueTrackId(usedTrackIds, track.trackId),
    })
  }

  const openTracks: OpenTrack[] = []
  for (const [type, opts] of trackList) {
    const [file, ...rest] = opts
    const consumed = comparative
      ? !!comparativeRole([type, opts])
      : isGenome([type, opts]) && file === genome?.[1][0]
    if (!consumed) {
      if (!file) {
        throw new Error(`--${type} requires a file argument`)
      }
      const built =
        type === 'multiwig'
          ? makeMultiWiggleTrackConfig(
              readMultiWiggleSources(file),
              file,
              assembly,
              modifierValue(rest, 'name'),
            )
          : fileTrack(type, opts, assembly.name)
      const trackId = uniqueTrackId(usedTrackIds, built.trackId)
      tracks.push({ ...built, trackId })
      openTracks.push({ trackId, opts: rest })
    }
  }

  return {
    ...assemblies,
    assembly,
    tracks,
    openTracks,
    // it can name assemblies other than the one opened
    defaultSession: session
      ? oneViewSession(
          read('session', session, FASTA_HINT).data as Record<string, unknown>,
        )
      : defaultSession && file.defaultSession
        ? oneViewSession(file.defaultSession)
        : undefined,
    configuration: file.configuration,
  }
}
