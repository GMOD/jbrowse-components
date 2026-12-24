import type { Feature } from '@jbrowse/core/util'

/**
 * The feature an adapter cut `feature` from at the origin of a circular
 * sequence, its end past the sequence's `length`, or undefined for one that was
 * not cut. A codon can straddle the cut, and residues are numbered from the
 * whole feature's 5' end, so both pieces of a protein read it from here.
 */
export function uncutAtOrigin(feature: Feature) {
  return feature.get('uncutAtOrigin') as
    | { feature: Feature; length: number }
    | undefined
}
