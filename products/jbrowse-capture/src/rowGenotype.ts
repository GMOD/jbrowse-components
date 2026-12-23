import type { AnnotationAnchor } from './annotationOverlay.ts'

/** A genotype a row draws at one record, as the variant display classes it. */
export interface RowGenotype {
  row: string
  record: string
  genotype: string
}

export const isGenotype = (g: unknown) =>
  typeof g === 'string' && /^(\d+|\.)([/|](\d+|\.))*$/.test(g)

// the class `rowGenotypesAt` answers in: alleles in order, unphased
function genotypeClass(genotype: string) {
  return /\d/.test(genotype)
    ? genotype
        .split(/[/|]/)
        .sort((a, b) => (a === '.' ? -1 : b === '.' ? 1 : +a - +b))
        .join('/')
    : 'no call'
}

const MAX_LISTED = 5

/**
 * Throw where the anchor states a `genotype` that a row it names does not draw
 * at its locus. `drawn` is undefined on a track with no genotypes to read.
 */
export function assertRowGenotype(
  { row, loc, trackId, genotype }: AnnotationAnchor,
  drawn: RowGenotype[] | undefined,
) {
  if (genotype !== undefined) {
    const expected = [genotype].flat()
    const classes = new Set(expected.map(genotypeClass))
    const where = `the callout on row "${row}" of ${trackId} at ${loc} says ${expected.join(' or ')}`
    if (!drawn) {
      throw new Error(`${where}, but the track has no genotypes to check`)
    }
    if (drawn.length === 0) {
      throw new Error(`${where}, but the track draws no variant there`)
    }
    const wrong = drawn.filter(d => !classes.has(d.genotype))
    if (wrong.length > 0) {
      const listed = wrong
        .slice(0, MAX_LISTED)
        .map(d => `${d.genotype} on ${d.row} at ${d.record}`)
      const rest = wrong.length - listed.length
      throw new Error(
        `${where}, but the track draws ${listed.join(', ')}${rest > 0 ? ` and ${rest} more` : ''}`,
      )
    }
  }
}
