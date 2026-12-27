import fs from 'node:fs'
import path from 'node:path'

import {
  fileNameOf,
  refNameAliasAdapterTypeOf,
  sequenceFormatOf,
} from '@jbrowse/add-track-core'
import { siblingSidecar } from '@jbrowse/launch-args'

import { isRecord } from '../../isRecord.ts'
import { isURL } from '../../types/common.ts'
import {
  STDIN_ARG,
  debug,
  parseCommaSeparatedString,
  readInlineOrFileJson,
  readJsonFile,
} from '../../utils.ts'
import { mapLocationForFiles } from '../add-track-utils/track-config.ts'
import { parseJsonFlag, validateLoad } from '../add-track-utils/validators.ts'

import type { Assembly, Config, Sequence } from '../../base.ts'
import type { FaiToGenerate } from './generateFai.ts'

export const sequenceTypes = [
  'indexedFasta',
  'bgzipFasta',
  'twoBit',
  'chromSizes',
  'genbank',
  'custom',
] as const

export type SequenceType = (typeof sequenceTypes)[number]

export interface AssemblyFlags {
  type?: SequenceType
  name?: string
  alias?: string[]
  displayName?: string
  faiLocation?: string
  gziLocation?: string
  refNameAliases?: string
  refNameAliasesType?: string
  refNameColors?: string
  load?: string
  force?: boolean
  config?: string
}

function isValidJSON(string: string) {
  try {
    JSON.parse(string)
    return true
  } catch (error) {
    return false
  }
}

// a custom adapter can also be given as inline JSON, which has no extension
function guessSequenceType(sequence: string) {
  const adapterType = sequenceFormatOf(fileNameOf(sequence))?.adapterType
  const type = isValidJSON(sequence)
    ? 'custom'
    : adapterType
      ? sequenceTypes.find(
          t => t !== 'custom' && seqSpecs[t].adapterType === adapterType,
        )
      : // eslint-disable-next-line no-restricted-syntax -- an assembly config, not a data file
        /\.json$/i.test(sequence)
        ? 'custom'
        : undefined
  if (!type) {
    throw new Error(
      'Could not determine sequence type automatically, add --type to specify it',
    )
  }
  return type
}

// a sidecar file sits next to the sequence at `${sequence}${suffix}`, unless
// the matching --faiLocation/--gziLocation flag overrides its path
interface SeqSidecar {
  field: 'faiLocation' | 'gziLocation'
  suffix: string
}

// declarative layout for each non-custom sequence type: the adapter type + its
// primary location field and any sidecar index files. Keeping the adapter and
// its files in one spec means they cannot drift.
interface SeqSpec {
  adapterType: string
  locField: string
  sidecars: SeqSidecar[]
}

const seqSpecs: Record<Exclude<SequenceType, 'custom'>, SeqSpec> = {
  indexedFasta: {
    adapterType: 'IndexedFastaAdapter',
    locField: 'fastaLocation',
    sidecars: [{ field: 'faiLocation', suffix: '.fai' }],
  },
  bgzipFasta: {
    adapterType: 'BgzipFastaAdapter',
    locField: 'fastaLocation',
    sidecars: [
      { field: 'faiLocation', suffix: '.fai' },
      { field: 'gziLocation', suffix: '.gzi' },
    ],
  },
  twoBit: {
    adapterType: 'TwoBitAdapter',
    locField: 'twoBitLocation',
    sidecars: [],
  },
  chromSizes: {
    adapterType: 'ChromSizesAdapter',
    locField: 'chromSizesLocation',
    sidecars: [],
  },
  genbank: {
    adapterType: 'GenbankSequenceAdapter',
    locField: 'genbankLocation',
    sidecars: [],
  },
}

async function customSequenceAdapter(argsSequence: string, name?: string) {
  const adapter = await readInlineOrFileJson<Sequence['adapter']>(argsSequence)
  debug(`Custom adapter: ${JSON.stringify(adapter)}`)
  if (!name) {
    // neither inline JSON nor stdin carries a filename to name the assembly
    // after, and "-" is not a name
    if (isValidJSON(argsSequence) || argsSequence === STDIN_ARG) {
      throw new Error(
        'Must provide --name when using custom inline JSON sequence',
      )
    }
    name = path.basename(argsSequence, '.json')
  }
  if (!adapter.type) {
    throw new Error(
      `No "type" specified in sequence adapter "${JSON.stringify(adapter)}"`,
    )
  }
  return { adapter, name }
}

export async function getAssembly({
  runFlags,
  argsSequence,
  destDir,
}: {
  runFlags: AssemblyFlags
  argsSequence: string
  destDir: string
}): Promise<{
  assembly: Assembly
  filesToLoad: string[]
  faiToGenerate?: FaiToGenerate
}> {
  const type = runFlags.type ?? guessSequenceType(argsSequence)
  debug(
    runFlags.type ? `Type is: ${type}` : `No type specified, guessed: ${type}`,
  )

  const uri = (p: string) =>
    ({
      uri: mapLocationForFiles({
        p,
        load: runFlags.load,
        configDir: destDir,
        dataFile: argsSequence,
      }),
      locationType: 'UriLocation',
    }) as const

  if (type === 'custom') {
    const { adapter, name } = await customSequenceAdapter(
      argsSequence,
      runFlags.name,
    )
    return {
      assembly: { name, sequence: makeSequence(name, adapter) },
      filesToLoad: [],
    }
  }

  const spec = seqSpecs[type]
  const sidecars = spec.sidecars.map(s => ({
    field: s.field,
    path: runFlags[s.field] ?? siblingSidecar(argsSequence, s.suffix),
  }))
  validateLoad({
    load: runFlags.load,
    sources: [argsSequence],
    sidecars: [
      ...sidecars.map(s => s.path),
      runFlags.refNameAliasesType === 'custom'
        ? undefined
        : runFlags.refNameAliases,
    ],
  })
  const faiToGenerate =
    type === 'indexedFasta' &&
    runFlags.faiLocation === undefined &&
    runFlags.load !== undefined &&
    runFlags.load !== 'inPlace' &&
    fs.existsSync(argsSequence) &&
    !fs.existsSync(`${argsSequence}.fai`)
      ? {
          fasta: argsSequence,
          fai: path.join(destDir, `${path.basename(argsSequence)}.fai`),
        }
      : undefined
  const name =
    runFlags.name ||
    (sequenceFormatOf(fileNameOf(argsSequence))?.stem ??
      fileNameOf(argsSequence))
  const adapter = {
    type: spec.adapterType,
    [spec.locField]: uri(argsSequence),
    ...Object.fromEntries(sidecars.map(s => [s.field, uri(s.path)])),
  }
  return {
    assembly: { name, sequence: makeSequence(name, adapter) },
    filesToLoad: faiToGenerate
      ? [argsSequence]
      : [argsSequence, ...sidecars.map(s => s.path)],
    faiToGenerate,
  }
}

function makeSequence(name: string, adapter: Sequence['adapter']): Sequence {
  return {
    type: 'ReferenceSequenceTrack',
    trackId: `${name}-ReferenceSequenceTrack`,
    adapter,
  }
}

async function resolveRefNameAliasAdapter(
  refNameAliases: string,
  runFlags: AssemblyFlags,
  configDir: string,
) {
  if (runFlags.refNameAliasesType === 'custom') {
    const config = await readInlineOrFileJson<{ type: string }>(refNameAliases)
    if (!config.type) {
      throw new Error(
        `No "type" specified in refNameAliases adapter "${JSON.stringify(config)}"`,
      )
    }
    debug(`Adding custom refNameAliases config: ${JSON.stringify(config)}`)
    return config
  }
  const location = mapLocationForFiles({
    p: refNameAliases,
    load: runFlags.load,
    configDir,
  })
  debug(`refName aliases file location: ${location}`)
  return {
    type: refNameAliasAdapterTypeOf(fileNameOf(refNameAliases)),
    location: { uri: location, locationType: 'UriLocation' },
  }
}

// --config is merged shallowly, except for `sequence`: the generated
// ReferenceSequenceTrack already holds the adapter built from the sequence
// file, so a `sequence` hunk layers onto it (e.g. formatAbout) rather than
// replacing it and dropping the adapter
function applyExtraConfig(assembly: Assembly, config?: string): Assembly {
  if (config === undefined) {
    return assembly
  }
  const { sequence, name, ...rest } = parseJsonFlag(config, '--config')
  if (sequence !== undefined && !isRecord(sequence)) {
    throw new Error('--config "sequence" must be an object')
  }
  if (name !== undefined) {
    throw new Error('use --name rather than "name" in --config')
  }
  return {
    ...assembly,
    ...rest,
    name: assembly.name,
    sequence: { ...assembly.sequence, ...sequence },
  }
}

export async function enhanceAssembly(
  assembly: Assembly,
  runFlags: AssemblyFlags,
  configDir: string,
): Promise<{ assembly: Assembly; filesToLoad: string[] }> {
  const { refNameAliases, refNameAliasesType } = runFlags

  // a non-custom refNameAliases points at a local aliases file; under a --load
  // mode its location is rewritten to a bare basename, so the file itself must
  // be loaded into the config dir alongside the sequence. Custom aliases are
  // embedded inline (no file), and URLs are referenced in place.
  const filesToLoad =
    refNameAliases && refNameAliasesType !== 'custom' && !isURL(refNameAliases)
      ? [refNameAliases]
      : []

  // typed flags layer over --config, so the most specific flag a user reaches
  // for wins
  return {
    assembly: {
      ...applyExtraConfig(assembly, runFlags.config),
      ...(runFlags.alias?.length && { aliases: runFlags.alias }),
      ...(runFlags.refNameColors && {
        refNameColors: parseCommaSeparatedString(runFlags.refNameColors),
      }),
      ...(runFlags.displayName && { displayName: runFlags.displayName }),
      ...(refNameAliases && {
        refNameAliases: {
          adapter: await resolveRefNameAliasAdapter(
            refNameAliases,
            runFlags,
            configDir,
          ),
        },
      }),
    },
    filesToLoad,
  }
}

export function createDefaultConfig(): Config {
  return {
    assemblies: [],
    configuration: {},
    connections: [],
    defaultSession: {
      name: 'New Session',
    },
    tracks: [],
  }
}

export async function loadOrCreateConfig(target: string): Promise<Config> {
  const defaultConfig = createDefaultConfig()

  if (fs.existsSync(target)) {
    debug(`Found existing config file ${target}`)
    return {
      ...defaultConfig,
      ...(await readJsonFile(target)),
    }
  } else {
    debug(`Creating config file ${target}`)
    return { ...defaultConfig }
  }
}
