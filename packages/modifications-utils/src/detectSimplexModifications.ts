import type { ModificationType } from './types.ts'

type ModificationTypeList = readonly ModificationType[]

const COMPLEMENT: Record<string, string> = { A: 'T', C: 'G', G: 'C', T: 'A' }

/**
 * Which modification types were basecalled on only ONE strand ("simplex") vs
 * both ("duplex"). The MM tag reports each mod against a strand, e.g. `C+m` (5mC
 * on the read's strand) or `G-m` (5mC on the opposite strand, reading as a G).
 * No '-' group anywhere on a '+' type's base → simplex; one of any type → duplex.
 * It is the base that was examined: two types of one cytosine taking different
 * denominators stack past the depth.
 *
 * Callers use this to pick the modification-coverage denominator (see
 * calculateModificationCounts): duplex counts every read with the base, simplex
 * only reads on the examined strand, else the modified fraction is understated.
 *
 * Run over the WHOLE dataset, not one read: simplex-ness is a protocol property,
 * shared by all reads, and a single read can lack the '-' call just by covering
 * no eligible base — a per-read check would misclassify duplex data as simplex.
 *
 * IGV's AlignmentDataManager builds the set globally too, though per type, and
 * BaseModificationCoverageRenderer uses it for the detectable count.
 */
export function detectSimplexModifications(
  modifications: ModificationTypeList,
): ReadonlySet<string> {
  // bases examined through their complement anywhere → those are duplex
  const duplexBases = new Set<string>()
  for (const { strand, base } of modifications) {
    if (strand === '-') {
      duplexBases.add(COMPLEMENT[base] ?? base)
    }
  }
  const simplex = new Set<string>()
  for (const { strand, type, base } of modifications) {
    if (strand === '+' && !duplexBases.has(base)) {
      simplex.add(type)
    }
  }
  return simplex
}
