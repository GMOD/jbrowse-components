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

/**
 * How a PAF-shaped file says which assembly each side of a row belongs to,
 * decided once per file from its sequence names.
 *
 * - `name`: some configured assembly's PanSN prefix P is held, meaning a
 *   sequence name starts with `P#`. Each side then belongs to the assembly its
 *   prefix names, so the file may align any number of genomes in any order.
 * - `column`: no prefix is held, so the file is a two-genome alignment read as
 *   `[query, target]`.
 *
 * A bare `#`-less name never holds a prefix: `panSNPrefixes` files such a name
 * as its own prefix, and a pairwise file whose contig is named like an
 * assembly would otherwise read by name. A config naming no assembly reads by
 * name, since column mode has no side to face.
 *
 * A file holding none of three or more assemblies, or none of a config that
 * maps assemblies to PanSN prefixes, was meant to read by name, so it throws
 * rather than silently reading columns. A file holding some but not all reads
 * by name, and each query naming a missing assembly throws on its own, so one
 * stale entry breaks only its own bands.
 */
export function genomeMode(
  conf: PairwiseAssemblyConfigModel,
  seqNames: Iterable<string>,
) {
  const names = [...seqNames]
  const held = new Set(
    names.filter(name => name.includes('#')).flatMap(panSNPrefixes),
  )
  const assemblies = getAssemblyNamesFromConf(conf).filter(name => name !== '')
  const prefixOf = (name: string) => resolvePanSNPrefix(conf, name)
  const anyHeld = assemblies.some(name => held.has(prefixOf(name)))
  const mapping: unknown = readConfObject(conf, 'assemblyNameToPanSN')
  const mapped = isRecord(mapping) && Object.keys(mapping).length > 0
  const [first] = assemblies
  if (first !== undefined && !anyHeld && (assemblies.length >= 3 || mapped)) {
    throw noPanSNMatchError({
      assemblyName: first,
      prefix: prefixOf(first),
      inventory: panSNInventory(names),
    })
  }
  return first === undefined || anyHeld ? 'name' : 'column'
}

export type GenomeMode = ReturnType<typeof genomeMode>
