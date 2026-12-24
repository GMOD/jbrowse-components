import { isContigSource } from '@jbrowse/core/data_adapters/BaseAdapter'
import {
  tablesAdapter,
  tablesFeatureAdapter,
} from '@jbrowse/core/data_adapters/getFeatureAdapter'
import {
  DEFAULT_BYTE_LIMIT,
  overByteLimitError,
} from '@jbrowse/core/data_adapters/tables'
import { overByteBudget, totalRegionBytes } from '@jbrowse/core/rpc/byteBudget'

import { sequenceRegions } from './assembly.ts'

import type { ResolvedAssembly } from './assembly.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { Contig } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { TablesRegion } from '@jbrowse/core/data_adapters/tables'

/**
 * The end a whole contig reads to where nothing states its length: the most
 * an int32 holds, which each reader clamps to what its index addresses.
 */
export const WHOLE_CONTIG_END = 2 ** 31 - 1

/**
 * Adapters whose contig names come from a tabix index, which lists only the
 * contigs holding records, or from the parsed records themselves.
 */
const NAMES_FROM_RECORDS = new Set([
  'BcfAdapter',
  'BedAdapter',
  'BedTabixAdapter',
  'BedGraphAdapter',
  'BedGraphTabixAdapter',
  'BedpeAdapter',
  'Gff3Adapter',
  'Gff3TabixAdapter',
  'GtfAdapter',
  'GtfTabixAdapter',
  'FromConfigAdapter',
  'VcfAdapter',
  'VcfTabixAdapter',
])

/** The contigs a file lists, with the length its header states where it does. */
export async function fileContigsOf(
  pluginManager: PluginManager,
  adapterConfig: Record<string, unknown>,
  sequenceAdapter: Record<string, unknown> | undefined,
  assemblyName?: string,
): Promise<Contig[]> {
  const dataAdapter = await tablesAdapter(
    pluginManager,
    adapterConfig,
    sequenceAdapter,
  )
  if (isContigSource(dataAdapter)) {
    return dataAdapter.getContigs({ assemblyName })
  }
  const refNames =
    'getRefNames' in dataAdapter
      ? await dataAdapter.getRefNames({ assemblyName })
      : []
  const listed = NAMES_FROM_RECORDS.has(String(adapterConfig.type))
  return refNames.map(refName => ({ refName, hasData: listed ? true : null }))
}

/**
 * The contig names a file has, on `assemblyName`'s side for a comparative
 * file. An adapter listing only contigs with records adds the sequence's,
 * since a sequence contig the file holds no record on is empty there, not
 * missing.
 */
export async function contigNamesOf(
  pluginManager: PluginManager,
  adapterConfig: Record<string, unknown>,
  sequenceAdapter: Record<string, unknown> | undefined,
  assemblyName?: string,
) {
  const names = (
    await fileContigsOf(
      pluginManager,
      adapterConfig,
      sequenceAdapter,
      assemblyName,
    )
  ).map(c => c.refName)
  if (!sequenceAdapter || !NAMES_FROM_RECORDS.has(String(adapterConfig.type))) {
    return names
  }
  const regions = await sequenceRegions(pluginManager, sequenceAdapter)
  return [...new Set([...names, ...regions.map(r => r.refName)])]
}

/**
 * Each contig a file lists, from 0 to its length: the assembly's where it
 * has the contig, else the file's own where it states one, else
 * `WHOLE_CONTIG_END`. `hasData` is whether the file holds records there,
 * null where its index cannot tell, and `canonical` the assembly's name for
 * the contig.
 */
export async function fileRegions(
  pluginManager: PluginManager,
  adapterConfig: Record<string, unknown>,
  assembly?: ResolvedAssembly,
) {
  const contigs = await fileContigsOf(
    pluginManager,
    adapterConfig,
    assembly?.sequenceAdapter,
  )
  const canonical = assembly?.canonical ?? ((name: string) => name)
  const assemblyLength = new Map(
    assembly?.regions.map(r => [canonical(r.refName), r.end]),
  )
  const length = contigs.map(
    c => assemblyLength.get(canonical(c.refName)) ?? c.length,
  )
  return {
    refName: contigs.map(c => c.refName),
    canonical: contigs.map(c => canonical(c.refName)),
    start: contigs.map(() => 0),
    end: length.map(l => l ?? WHOLE_CONTIG_END),
    lengthKnown: length.map(l => l !== undefined),
    hasData: contigs.map(c => c.hasData ?? null),
  }
}

export interface RecordEndsArgs {
  adapterConfig: Record<string, unknown>
  sequenceAdapter?: Record<string, unknown>
  regions: TablesRegion[]
  byteLimit?: number
}

/**
 * The end of the furthest record in each region, null where one holds none.
 * Reads a region at a time and decodes no sample. An adapter that streams its
 * lines, as a tabix VCF's does, holds no record either.
 */
export async function recordEnds(
  pluginManager: PluginManager,
  {
    adapterConfig,
    sequenceAdapter,
    regions,
    byteLimit = DEFAULT_BYTE_LIMIT,
  }: RecordEndsArgs,
) {
  const adapter = await tablesFeatureAdapter(
    pluginManager,
    adapterConfig,
    sequenceAdapter,
  )
  const named = regions.map(r => ({ assemblyName: '', ...r }))
  const bytes = await totalRegionBytes(adapter, named)
  if (overByteBudget(bytes, byteLimit)) {
    throw overByteLimitError(regions, bytes, byteLimit, 'features')
  }
  const end: (number | null)[] = []
  for (const region of named) {
    let furthest: number | null = null
    await adapter.getFeatures(region).forEach(feature => {
      furthest = Math.max(furthest ?? 0, feature.get('end'))
    })
    end.push(furthest)
  }
  return { end }
}
