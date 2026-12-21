import { toLocale } from '@jbrowse/core/util'

import { extractFeatureTagValue } from './extractFeatureTagValue.ts'

import type { Feature } from '@jbrowse/core/util'

/**
 * The phase sets (`PS`) of a haplotype lane's reads, each with its reference,
 * undefined for a lane of any other facet. A phaser numbers haplotypes within a
 * phase set, so a lane of `HP` 1 over two of them can hold both haplotypes.
 */
export function lanePhaseSets(
  facetField: string | undefined,
  features: readonly Feature[],
  refName: string,
) {
  if (facetField !== 'tags.HP') {
    return undefined
  }
  const sets = new Set(features.map(f => extractFeatureTagValue(f, 'PS')))
  sets.delete('')
  return [...sets].map(ps => `${refName}:${ps}`)
}

/** A lane's label, saying where its reads span several phase sets. */
export function phaseSetLabel(label: string, phaseSets: ReadonlySet<string>) {
  return phaseSets.size > 1
    ? `${label} (${toLocale(phaseSets.size)} phase sets)`
    : label
}
