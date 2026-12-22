import {
  REF_NAME_FIELDS,
  withRefNameSpellings,
} from '../shared/alignmentsFilter.ts'

import type { WorkerFacet } from '../shared/types.ts'
import type { AssemblyRefNames } from '../shared/util.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { RenameRegionsArgs } from '@jbrowse/core/pluggableElementTypes/RpcMethodType'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

interface SpellingAssembly {
  getCanonicalRefName2: (refName: string) => string
  getRefNameMapForAdapter: (
    adapterConf: Record<string, unknown>,
    options: BaseOptions,
  ) => Promise<Record<string, string>>
}

export interface SpellingAssemblies {
  requireAssembly: (assemblyName: string) => Promise<SpellingAssembly>
}

interface RefNameArgs {
  filter?: readonly FieldPredicate[]
  facet?: WorkerFacet
  colorField?: string
}

function keysByRefName({ facet, colorField }: RefNameArgs) {
  return [facet?.field, colorField].some(
    field => field !== undefined && REF_NAME_FIELDS.has(field),
  )
}

/** Whether the filter, the facet or the color reads a reference name. */
function readsRefNames(args: RefNameArgs) {
  return (
    keysByRefName(args) ||
    !!args.filter?.some(p => REF_NAME_FIELDS.has(p.field))
  )
}

/**
 * A read fetch's args between the assembly's reference names and the file's,
 * since the worker has no aliases. The names the filter lists gain the file's
 * spelling, and a facet or color by reference takes `refNames` along, so a
 * section, its color and `facet.sort` name a reference as the ruler does.
 * `fileNames` is the file's name for each canonical one.
 */
export function respellRefNames<T extends RefNameArgs>(
  args: T,
  canonical: (refName: string) => string,
  fileNames: Record<string, string>,
): T & { refNames?: AssemblyRefNames } {
  const filter = withRefNameSpellings(
    args.filter ?? [],
    refName => fileNames[canonical(refName)] ?? refName,
  )
  if (!keysByRefName(args)) {
    return { ...args, filter }
  }
  const refNames = new Map<string, string>()
  for (const [refName, fileName] of Object.entries(fileNames)) {
    if (refName !== fileName) {
      refNames.set(fileName, refName)
    }
  }
  return { ...args, filter, refNames }
}

/** `respellRefNames` for an RPC, resolved where its regions are renamed. */
export async function respellRefNamesForAdapter<
  T extends RenameRegionsArgs & RefNameArgs,
>(
  assemblies: SpellingAssemblies | undefined,
  args: T,
): Promise<T & { refNames?: AssemblyRefNames }> {
  const assemblyName = args.regions?.[0]?.assemblyName
  if (!assemblies || !assemblyName || !readsRefNames(args)) {
    return args
  }
  const assembly = await assemblies.requireAssembly(assemblyName)
  return respellRefNames(
    args,
    refName => assembly.getCanonicalRefName2(refName),
    await assembly.getRefNameMapForAdapter(args.adapterConfig, args),
  )
}
