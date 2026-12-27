import {
  expandAssemblyShorthand,
  expandSidecarShorthand,
  refNameAliasAdapterType,
} from '@jbrowse/core/assemblyManager/expandAssemblyConfigShorthand'
import {
  getGeneticCodesFromFile,
  lookupGeneticCodeId,
} from '@jbrowse/core/assemblyManager/geneticCodes'
import {
  buildRefNameMaps,
  splitRefNamesOf,
  canonicalRefNameIn,
  refNameIndexOf,
  refNamePositionIn,
} from '@jbrowse/core/assemblyManager/refNameMaps'
import {
  isRefNameAliasAdapter,
  isRegionsAdapter,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import { tablesAdapter } from '@jbrowse/core/data_adapters/getFeatureAdapter'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { TablesRegion } from '@jbrowse/core/data_adapters/tables'
import type { FileLocation } from '@jbrowse/core/util/types'

/**
 * An assembly as a JBrowse config's `assemblies` entry writes it, shorthand
 * included: `{ name, uri, refNameAliases: { uri } }` as well as the full
 * `sequence` and `refNameAliases` adapters.
 */
export type AssemblyConfig = Record<string, unknown>

export interface ResolvedAssembly {
  sequenceAdapter?: Record<string, unknown>
  regions: { refName: string; start: number; end: number }[]
  canonical: (name: string) => string
  /** where a contig name sits in the assembly's order, as the browser's assembly answers it */
  refNamePosition: (name: string) => number | undefined
  /** the NCBI genetic code of a contig, as the browser's assembly answers it */
  geneticCodeId: (name: string) => number
}

export async function sequenceRegions(
  pluginManager: PluginManager,
  sequenceAdapter: Record<string, unknown> | undefined,
) {
  const adapter = sequenceAdapter
    ? await tablesAdapter(pluginManager, sequenceAdapter, undefined)
    : undefined
  return adapter && isRegionsAdapter(adapter)
    ? (await adapter.getRegions({})).map(({ circular, ...region }) => region)
    : []
}

function aliasAdapterOf(sidecar: unknown) {
  if (sidecar === undefined || sidecar === null) {
    return undefined
  }
  const snap =
    typeof sidecar === 'string'
      ? { uri: sidecar }
      : (sidecar as Record<string, unknown>)
  return expandSidecarShorthand(snap, refNameAliasAdapterType).adapter as
    | Record<string, unknown>
    | undefined
}

async function resolveAssembly(
  pluginManager: PluginManager,
  config: AssemblyConfig,
): Promise<ResolvedAssembly> {
  const expanded = expandAssemblyShorthand(config, pluginManager) as {
    sequence?: { adapter?: Record<string, unknown> }
    refNameAliases?: unknown
    geneticCodes?: Record<string, number>
    geneticCodesLocation?: FileLocation
  }
  const sequenceAdapter = expanded.sequence?.adapter
  const aliasAdapter = aliasAdapterOf(expanded.refNameAliases)
  const [regions, aliases, geneticCodesFromFile] = await Promise.all([
    sequenceRegions(pluginManager, sequenceAdapter),
    aliasAdapter
      ? tablesAdapter(pluginManager, aliasAdapter, undefined).then(a =>
          isRefNameAliasAdapter(a) ? a.getRefNameAliases({}) : [],
        )
      : [],
    getGeneticCodesFromFile({
      location: expanded.geneticCodesLocation,
      pluginManager,
    }),
  ])
  const { refNameAliases, lowerCaseRefNameAliases } = buildRefNameMaps(
    regions,
    aliases,
  )
  const canonical = (name: string) =>
    canonicalRefNameIn(refNameAliases, lowerCaseRefNameAliases, name) || name
  const index = refNameIndexOf(regions.map(r => canonical(r.refName)))
  return {
    sequenceAdapter,
    regions,
    canonical,
    refNamePosition: name => refNamePositionIn(index, canonical, name),
    geneticCodeId: name =>
      lookupGeneticCodeId(name, canonical, [
        expanded.geneticCodes ?? {},
        geneticCodesFromFile,
      ]),
  }
}

/** How many resolved assemblies the engine keeps, the most recently read. */
export const RESOLVED_ASSEMBLIES = 16

const resolved = new Map<string, Promise<ResolvedAssembly>>()

export function resolvedAssemblies() {
  return resolved.size
}

export function forgetAssemblies() {
  resolved.clear()
}

/**
 * Resolves assemblies as the browser's assembly does: the sequence adapter
 * config, the contigs it lists, and every name the alias file gives a contig
 * mapped to its canonical name (`buildRefNameMaps`). Every engine shares the
 * {@link RESOLVED_ASSEMBLIES} most recently read.
 */
export function assemblyResolver(pluginManager: PluginManager) {
  const resolveForgettingFailure = (key: string, config: AssemblyConfig) => {
    const assembly = resolveAssembly(pluginManager, config)
    assembly.catch(() => {
      if (resolved.get(key) === assembly) {
        resolved.delete(key)
      }
    })
    return assembly
  }
  return (config: AssemblyConfig) => {
    const key = JSON.stringify(config)
    const assembly = resolved.get(key) ?? resolveForgettingFailure(key, config)
    resolved.delete(key)
    resolved.set(key, assembly)
    for (const oldest of resolved.keys()) {
      if (resolved.size <= RESOLVED_ASSEMBLIES) {
        break
      }
      resolved.delete(oldest)
    }
    return assembly
  }
}

/**
 * Each name as the file behind `adapterConfig` spells its contig: the name
 * itself where the file lists it, else the file's alias of it, as
 * `loadRefNameMap` maps an adapter's names onto the assembly's.
 */
async function spellingIn(
  pluginManager: PluginManager,
  adapterConfig: Record<string, unknown>,
  sequenceAdapter: Record<string, unknown> | undefined,
  { canonical }: ResolvedAssembly,
) {
  const adapter = await tablesAdapter(
    pluginManager,
    adapterConfig,
    sequenceAdapter,
  )
  const names = 'getRefNames' in adapter ? await adapter.getRefNames() : []
  const listed = new Set(names)
  const byCanonical = new Map(names.map(n => [canonical(n), n]))
  const split = splitRefNamesOf(names, canonical, c => byCanonical.get(c)!)
  return {
    spell: (name: string) =>
      listed.has(name) ? name : (byCanonical.get(canonical(name)) ?? name),
    splitOf: (name: string) => split.get(canonical(name)),
  }
}

export interface AssemblyArgs {
  adapterConfig?: Record<string, unknown>
  sequenceAdapter?: Record<string, unknown>
  regions: TablesRegion[]
}

/**
 * The args with each region's contig renamed as `renameRegionsIfNeeded` renames
 * a request's, its `assemblyName` left as the caller wrote it: `refName` into
 * the file's spelling and `originalRefName` into the reference's, unless the
 * caller gave it, and the assembly's sequence adapter where the args name none.
 * Args naming no file rename only into the reference's spelling.
 */
export async function renameRegions<A extends AssemblyArgs>(
  pluginManager: PluginManager,
  args: A,
  assembly: ResolvedAssembly,
): Promise<A> {
  const sequenceAdapter = args.sequenceAdapter ?? assembly.sequenceAdapter
  const asIs = { spell: (name: string) => name, splitOf: () => undefined }
  const [inFile, inReference] = await Promise.all([
    args.adapterConfig
      ? spellingIn(pluginManager, args.adapterConfig, sequenceAdapter, assembly)
      : asIs,
    sequenceAdapter
      ? spellingIn(pluginManager, sequenceAdapter, undefined, assembly)
      : asIs,
  ])
  const rename = (r: TablesRegion) => {
    const fileRefNames = inFile.splitOf(r.refName)
    return {
      ...r,
      refName: inFile.spell(r.refName),
      originalRefName: r.originalRefName ?? inReference.spell(r.refName),
      ...(fileRefNames ? { fileRefNames } : {}),
    }
  }
  return {
    ...args,
    ...(sequenceAdapter ? { sequenceAdapter } : {}),
    regions: args.regions.map(rename),
  }
}
