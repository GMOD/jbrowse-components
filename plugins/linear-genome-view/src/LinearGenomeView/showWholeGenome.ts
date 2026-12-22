import { isAssembledMolecule } from '@jbrowse/core/assemblyManager/refNameMaps'
import { toLocale } from '@jbrowse/core/util'

import type { MenuItem } from '@jbrowse/core/ui'

interface WholeGenomeAssembly {
  regions?: readonly unknown[]
  wholeGenomeRegions: readonly { refName: string }[]
  sequenceRoles?: ReadonlyMap<string, { role?: string; molecule?: string }>
}

function moleculeKind(molecule: string) {
  const noun = molecule.toLowerCase()
  return noun === 'mitochondrion' ? 'mitochondria' : `${noun}s`
}

function wholeGenomeMolecules(assembly: WholeGenomeAssembly) {
  const sequences = assembly.wholeGenomeRegions.map(({ refName }) =>
    assembly.sequenceRoles?.get(refName),
  )
  const kinds = new Set(
    sequences
      .map(sequence => sequence?.molecule)
      .filter(molecule => molecule !== undefined),
  )
  return sequences.every(isAssembledMolecule) &&
    [...kinds].some(m => m !== 'Chromosome')
    ? [...kinds].map(moleculeKind).join(', ')
    : undefined
}

export function showWholeGenomeLabel(
  assembly: WholeGenomeAssembly | undefined,
) {
  const molecules = assembly ? wholeGenomeMolecules(assembly) : undefined
  return molecules ? `Show whole genome (${molecules})` : 'Show whole genome'
}

export function everyRegionMenuItems(
  assembly: WholeGenomeAssembly | undefined,
  showEveryRegion: () => void,
): MenuItem[] {
  const all = assembly?.regions?.length ?? 0
  return assembly && all > assembly.wholeGenomeRegions.length
    ? [
        {
          label: `Show all ${toLocale(all)} regions`,
          onClick: () => {
            showEveryRegion()
          },
        },
      ]
    : []
}
