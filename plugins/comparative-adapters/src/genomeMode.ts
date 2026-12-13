import { readConfObject } from '@jbrowse/core/configuration'
import { isRecord } from '@jbrowse/core/util/fieldCensus'

import { panSNPrefixes } from './pansn.ts'
import {
  getAssemblyNamesFromConf,
  noPanSNMatchError,
  panSNInventory,
  resolvePanSNPrefix,
} from './util.ts'

import type { PairwiseAssemblyConfigModel } from './pairwiseAssemblyFields.ts'

function configuredAssemblies(conf: PairwiseAssemblyConfigModel) {
  const mapping: unknown = readConfObject(conf, 'assemblyNameToPanSN')
  return {
    assemblies: getAssemblyNamesFromConf(conf).filter(name => name !== ''),
    mapped: isRecord(mapping) && Object.keys(mapping).length > 0,
  }
}

/**
 * Whether the config alone says the file reads by column: one or two
 * assemblies and no PanSN mapping, as v4's PAFAdapter read every file. The
 * file need not be opened to know it.
 */
export function readsByColumn(conf: PairwiseAssemblyConfigModel) {
  const { assemblies, mapped } = configuredAssemblies(conf)
  return assemblies.length > 0 && assemblies.length < 3 && !mapped
}

/**
 * How a PAF-shaped file says which assembly each side of a row belongs to.
 *
 * - `column`: one or two assemblies and no `assemblyNameToPanSN`, read as
 *   `[query, target]` whatever the sequence names say.
 * - `name`: three or more assemblies, a mapping, or none listed. Each side
 *   belongs to the assembly its PanSN prefix names, and the file must hold
 *   some configured prefix P (a name starting `P#`), or it throws rather than
 *   draw nothing. A stale entry beside held ones throws only on its own query.
 */
export function genomeMode(
  conf: PairwiseAssemblyConfigModel,
  seqNames: Iterable<string>,
) {
  const { assemblies } = configuredAssemblies(conf)
  const [first] = assemblies
  if (first === undefined || readsByColumn(conf)) {
    return first === undefined ? 'name' : 'column'
  } else {
    const names = [...seqNames]
    const held = new Set(
      names.filter(name => name.includes('#')).flatMap(panSNPrefixes),
    )
    const prefixOf = (name: string) => resolvePanSNPrefix(conf, name)
    if (!assemblies.some(name => held.has(prefixOf(name)))) {
      throw noPanSNMatchError({
        assemblyName: first,
        prefix: prefixOf(first),
        inventory: panSNInventory(names),
      })
    }
    return 'name'
  }
}

export type GenomeMode = ReturnType<typeof genomeMode>
