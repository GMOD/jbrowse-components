import SerializableFilterChain from '@jbrowse/core/pluggableElementTypes/renderers/util/serializableFilterChain'
import createJexlInstance from '@jbrowse/core/util/jexl'

import { calculateAlleleCounts } from './alleleCounts.ts'
import {
  calculateMinorAlleleFrequency,
  calculateMissingnessFrequency,
  compileSiteFilter,
  filterVariant,
  summarizeAlleleCounts,
} from './minorAlleleFrequencyUtils.ts'

import type { Feature } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

function keptVariants({
  features,
  siteFilter,
  filterChain,
}: {
  features: Feature[]
  siteFilter: FieldPredicate[]
  filterChain?: SerializableFilterChain
}) {
  const passesSite = compileSiteFilter(siteFilter)
  return features.flatMap(f => filterVariant(f, passesSite, filterChain) ?? [])
}

// Mock feature for testing
function createMockFeature(
  id: string,
  start: number,
  end: number,
  genotypes: Record<string, string>,
): Feature {
  return {
    id: () => id,
    get: (key: string) => {
      if (key === 'start') {
        return start
      }
      if (key === 'end') {
        return end
      }
      if (key === 'genotypes') {
        return genotypes
      }
      return undefined
    },
  } as unknown as Feature
}

describe('calculateAlleleCounts', () => {
  it('counts alleles correctly for homozygous ref samples', () => {
    const genotypes = {
      sample1: '0/0',
      sample2: '0/0',
      sample3: '0/0',
    }
    const result = calculateAlleleCounts(genotypes)
    expect(result).toEqual({ '0': 6 })
  })

  it('counts alleles correctly for heterozygous samples', () => {
    const genotypes = {
      sample1: '0/1',
      sample2: '0/1',
      sample3: '0/1',
    }
    const result = calculateAlleleCounts(genotypes)
    expect(result).toEqual({ '0': 3, '1': 3 })
  })

  it('counts alleles correctly for homozygous alt samples', () => {
    const genotypes = {
      sample1: '1/1',
      sample2: '1/1',
      sample3: '1/1',
    }
    const result = calculateAlleleCounts(genotypes)
    expect(result).toEqual({ '1': 6 })
  })

  it('counts alleles correctly for mixed genotypes', () => {
    const genotypes = {
      sample1: '0/0',
      sample2: '0/1',
      sample3: '1/1',
    }
    const result = calculateAlleleCounts(genotypes)
    expect(result).toEqual({ '0': 3, '1': 3 })
  })

  it('handles phased genotypes with pipe separator', () => {
    const genotypes = {
      sample1: '0|0',
      sample2: '0|1',
      sample3: '1|1',
    }
    const result = calculateAlleleCounts(genotypes)
    expect(result).toEqual({ '0': 3, '1': 3 })
  })

  it('handles missing genotypes', () => {
    const genotypes = {
      sample1: './.',
      sample2: '0/1',
      sample3: '1/1',
    }
    const result = calculateAlleleCounts(genotypes)
    expect(result).toEqual({ '.': 2, '0': 1, '1': 3 })
  })

  it('handles multiallelic sites', () => {
    const genotypes = {
      sample1: '0/1',
      sample2: '0/2',
      sample3: '1/2',
    }
    const result = calculateAlleleCounts(genotypes)
    expect(result).toEqual({ '0': 2, '1': 2, '2': 2 })
  })

  // @gmod/vcf reports '' for a sample whose FORMAT fields stop before the GT
  // column. It used to land in the counts as an allele named '', which entered
  // the MAF denominator as a called allele and — once the empties outnumbered
  // the real alt — led `altOrder`, so every genuine alt cell painted
  // as "other alt allele".
  it('counts an empty genotype as a no-call, not an allele', () => {
    const result = calculateAlleleCounts({
      sample1: '0/0',
      sample2: '0/1',
      sample3: '',
      sample4: '',
    })
    expect(result).toEqual({ '.': 2, '0': 3, '1': 1 })
    expect(summarizeAlleleCounts(result).altOrder[0]).toBe('1')
    expect(summarizeAlleleCounts(result).calledAlleleCount).toBe(4)
  })
})

describe('calculateMinorAlleleFrequency', () => {
  it('returns 0 for monomorphic site (all ref)', () => {
    const alleleCounts = { '0': 10 }
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    expect(maf).toBe(0)
  })

  it('returns 0 for monomorphic site (all alt)', () => {
    const alleleCounts = { '1': 10 }
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    expect(maf).toBe(0)
  })

  it('calculates MAF correctly for biallelic site with different frequencies', () => {
    // 8 ref alleles, 2 alt alleles -> MAF = 2/10 = 0.2
    const alleleCounts = { '0': 8, '1': 2 }
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    expect(maf).toBe(0.2)
  })

  it('calculates MAF correctly when alt is more frequent', () => {
    // 2 ref alleles, 8 alt alleles -> MAF = 2/10 = 0.2
    const alleleCounts = { '0': 2, '1': 8 }
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    expect(maf).toBe(0.2)
  })

  it('calculates MAF correctly for equal allele frequencies', () => {
    // 5 ref alleles, 5 alt alleles -> MAF = 5/10 = 0.5
    const alleleCounts = { '0': 5, '1': 5 }
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    expect(maf).toBe(0.5)
  })

  it('calculates MAF correctly for multiallelic site', () => {
    // 10 ref, 5 alt1, 3 alt2 -> total 18, second most common is 5 -> MAF = 5/18
    const alleleCounts = { '0': 10, '1': 5, '2': 3 }
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    expect(maf).toBeCloseTo(5 / 18)
  })

  it('excludes no-call alleles from the denominator', () => {
    // No-call (.) is not an allele: MAF is over called alleles only.
    const alleleCounts = { '0': 6, '1': 2, '.': 2 }
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    // Called total = 8, firstMax = 6, secondMax = 2, MAF = 2/8 = 0.25
    expect(maf).toBe(0.25)
  })

  it('does not report missingness as the minor allele frequency', () => {
    // No-calls (30) outnumber the true minor allele (1 -> 20). If '.' were
    // treated as an allele, secondMax would be the no-calls (0.30). It must be
    // the real minor allele over called alleles: 20 / (50 + 20) = 0.2857.
    const alleleCounts = { '0': 50, '1': 20, '.': 30 }
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    expect(maf).toBeCloseTo(20 / 70)
  })

  it('returns 0 for empty allele counts', () => {
    const alleleCounts = {}
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    expect(maf).toBe(0)
  })
})

describe('MAF filter integration', () => {
  it('correctly filters variants with MAF below threshold', () => {
    // Variant with MAF = 0.1 should be filtered out with threshold 0.2
    const genotypes = {
      sample1: '0/0',
      sample2: '0/0',
      sample3: '0/0',
      sample4: '0/0',
      sample5: '0/1', // Only one het = 1 alt allele out of 10 total
    }
    const alleleCounts = calculateAlleleCounts(genotypes)
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    expect(maf).toBe(0.1)
    expect(maf >= 0.2).toBe(false) // Should be filtered out
  })

  it('correctly keeps variants with MAF at or above threshold', () => {
    // Variant with MAF = 0.4 should pass with threshold 0.2
    // sample1: 0/0 = 2 ref, sample2: 0/0 = 2 ref, sample3: 0/1 = 1 ref + 1 alt
    // sample4: 0/1 = 1 ref + 1 alt, sample5: 1/1 = 2 alt
    // Total: 6 ref, 4 alt -> MAF = 4/10 = 0.4
    const genotypes = {
      sample1: '0/0',
      sample2: '0/0',
      sample3: '0/1',
      sample4: '0/1',
      sample5: '1/1',
    }
    const alleleCounts = calculateAlleleCounts(genotypes)
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    expect(maf).toBe(0.4)
    expect(maf >= 0.2).toBe(true) // Should pass
  })
})

describe('calculateMinorAlleleFrequency edge cases', () => {
  it('handles triallelic site with two alleles tied for second', () => {
    // 10 ref, 3 alt1, 3 alt2 -> secondMax should be 3
    const alleleCounts = { '0': 10, '1': 3, '2': 3 }
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    expect(maf).toBeCloseTo(3 / 16)
  })

  it('handles site with three equal frequency alleles', () => {
    // All three alleles at equal frequency
    const alleleCounts = { '0': 4, '1': 4, '2': 4 }
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    // firstMax=4, secondMax=4, MAF = 4/12 = 1/3
    expect(maf).toBeCloseTo(1 / 3)
  })

  it('handles very rare variant (singleton)', () => {
    // 99 ref, 1 alt -> MAF = 1/100 = 0.01
    const alleleCounts = { '0': 99, '1': 1 }
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    expect(maf).toBe(0.01)
  })

  it('handles haploid genotypes', () => {
    const genotypes = {
      sample1: '0',
      sample2: '0',
      sample3: '1',
      sample4: '1',
    }
    const alleleCounts = calculateAlleleCounts(genotypes)
    expect(alleleCounts).toEqual({ '0': 2, '1': 2 })
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    expect(maf).toBe(0.5)
  })

  it('handles polyploid genotypes', () => {
    const genotypes = {
      sample1: '0/0/0/0', // tetraploid
      sample2: '0/0/0/1',
      sample3: '0/0/1/1',
    }
    const alleleCounts = calculateAlleleCounts(genotypes)
    // 4 + 3 + 2 = 9 ref, 0 + 1 + 2 = 3 alt
    expect(alleleCounts).toEqual({ '0': 9, '1': 3 })
    const maf = calculateMinorAlleleFrequency(alleleCounts)
    expect(maf).toBe(0.25)
  })

  it('handles half-calls correctly', () => {
    const genotypes = {
      sample1: '0/.',
      sample2: './1',
      sample3: '0/1',
    }
    const alleleCounts = calculateAlleleCounts(genotypes)
    expect(alleleCounts).toEqual({ '0': 2, '.': 2, '1': 2 })
  })
})

describe('filterVariant with compileSiteFilter', () => {
  it('filters out variants below MAF threshold', () => {
    const features = [
      // MAF = 0.1 (should be filtered with threshold 0.2)
      createMockFeature('snp1', 100, 101, {
        s1: '0/0',
        s2: '0/0',
        s3: '0/0',
        s4: '0/0',
        s5: '0/1',
      }),
      // MAF = 0.4 (should pass)
      createMockFeature('snp2', 200, 201, {
        s1: '0/0',
        s2: '0/1',
        s3: '0/1',
        s4: '1/1',
        s5: '1/1',
      }),
    ]

    const result = keptVariants({
      features,
      siteFilter: [{ field: 'minorAlleleFrequency', gte: 0.2 }],
    })

    expect(result).toHaveLength(1)
    expect(result[0]!.feature.id()).toBe('snp2')
  })

  it('applies a jexl filter chain (e.g. length filtering via jexl)', () => {
    const features = [
      // Length 1 — passes the jexl length filter below
      createMockFeature('snp1', 100, 101, { s1: '0/1', s2: '0/1' }),
      // Length 50 — filtered out by the jexl length filter
      createMockFeature('indel1', 200, 250, { s1: '0/1', s2: '0/1' }),
    ]

    const result = keptVariants({
      features,
      siteFilter: [],
      filterChain: new SerializableFilterChain({
        filters: ["jexl:get(feature,'end')-get(feature,'start')<10"],
        jexl: createJexlInstance(),
      }),
    })

    expect(result).toHaveLength(1)
    expect(result[0]!.feature.id()).toBe('snp1')
  })

  it('leads altOrder with the most frequent alt', () => {
    const features = [
      createMockFeature('snp1', 100, 101, {
        s1: '0/1',
        s2: '0/1',
        s3: '1/1',
        s4: '1/1',
        s5: '1/1',
      }),
    ]

    const result = keptVariants({
      features,
      siteFilter: [],
    })

    expect(result).toHaveLength(1)
    expect(result[0]!.altOrder[0]).toBe('1')
  })

  it('handles multiallelic and returns most frequent alt', () => {
    const features = [
      createMockFeature('snp1', 100, 101, {
        s1: '0/1',
        s2: '0/2',
        s3: '2/2',
        s4: '2/2',
        s5: '1/2',
      }),
    ]

    const result = keptVariants({
      features,
      siteFilter: [],
    })

    expect(result).toHaveLength(1)
    // Allele 2 appears 5 times (most frequent alt), allele 1 appears 2 times
    expect(result[0]!.altOrder[0]).toBe('2')
  })

  it('filters monomorphic sites (MAF = 0)', () => {
    const features = [
      createMockFeature('snp1', 100, 101, {
        s1: '0/0',
        s2: '0/0',
        s3: '0/0',
        s4: '0/0',
        s5: '0/0',
      }),
    ]

    const result = keptVariants({
      features,
      siteFilter: [{ field: 'minorAlleleFrequency', gte: 0.01 }],
    })

    expect(result).toHaveLength(0)
  })

  it('keeps monomorphic sites when the MAF filter is off, ref and alt alike', () => {
    // Both are MAF 0 with nothing to threshold on. Keeping the all-alt site and
    // dropping the all-ref one would be an asymmetry, not a filter decision.
    const features = [
      createMockFeature('allRef', 100, 101, { s1: '0/0', s2: '0/0' }),
      createMockFeature('allAlt', 200, 201, { s1: '1/1', s2: '1/1' }),
    ]

    const result = keptVariants({
      features,
      siteFilter: [],
    })

    expect(result.map(r => r.feature.id())).toEqual(['allRef', 'allAlt'])
    // An all-ref site has no alt allele to name, and nothing that reads
    // altOrder has an alt cell to compare it against
    expect(result[0]!.altOrder[0]).toBe('1')
  })

  it('drops a site with no called allele in any sample', () => {
    const features = [
      createMockFeature('noCalls', 100, 101, { s1: './.', s2: './.' }),
      // sites-only VCF row: no genotypes field at all
      createMockFeature('sitesOnly', 200, 201, {}),
    ]

    expect(keptVariants({ features, siteFilter: [] })).toHaveLength(0)
  })

  it('keeps variant at exact MAF threshold', () => {
    // MAF exactly 0.2
    // Actually need MAF = 0.2: 2 alt out of 10
    const features2 = [
      createMockFeature('snp1', 100, 101, {
        s1: '0/0',
        s2: '0/0',
        s3: '0/0',
        s4: '0/1',
        s5: '0/1', // 2 alt out of 10 total = 0.2
      }),
    ]

    const result = keptVariants({
      features: features2,
      siteFilter: [{ field: 'minorAlleleFrequency', gte: 0.2 }],
    })

    expect(result).toHaveLength(1)
  })

  it('handles empty feature list', () => {
    const result = keptVariants({
      features: [],
      siteFilter: [{ field: 'minorAlleleFrequency', gte: 0.01 }],
    })

    expect(result).toHaveLength(0)
  })

  it('filters out variants above the missingness ceiling', () => {
    const features = [
      // 3/5 samples no-call => missingness 0.6
      createMockFeature('sparse', 100, 101, {
        s1: './.',
        s2: './.',
        s3: './.',
        s4: '0/1',
        s5: '1/1',
      }),
      // no missing calls => missingness 0
      createMockFeature('dense', 200, 201, {
        s1: '0/0',
        s2: '0/1',
        s3: '0/1',
        s4: '1/1',
        s5: '1/1',
      }),
    ]

    const result = keptVariants({
      features,
      siteFilter: [{ field: 'missingness', lte: 0.5 }],
    })

    expect(result).toHaveLength(1)
    expect(result[0]!.feature.id()).toBe('dense')
  })

  it('keeps every variant when the missingness ceiling is 1 (default)', () => {
    const features = [
      createMockFeature('sparse', 100, 101, {
        s1: './.',
        s2: './.',
        s3: './.',
        s4: '0/1',
        s5: '1/1',
      }),
    ]

    expect(
      keptVariants({
        features,
        siteFilter: [],
      }),
    ).toHaveLength(1)
    // undefined behaves the same as the no-filter ceiling
    expect(
      keptVariants({
        features,
        siteFilter: [],
      }),
    ).toHaveLength(1)
  })

  it('keeps a variant at the exact missingness ceiling', () => {
    const features = [
      // 2/5 samples no-call => missingness exactly 0.4
      createMockFeature('snp1', 100, 101, {
        s1: './.',
        s2: './.',
        s3: '0/1',
        s4: '0/1',
        s5: '1/1',
      }),
    ]

    expect(
      keptVariants({
        features,
        siteFilter: [{ field: 'missingness', lte: 0.4 }],
      }),
    ).toHaveLength(1)
  })
})

describe('summarizeAlleleCounts', () => {
  it('reports MAF, missingness and the primary alt off one pass', () => {
    // 0:5, 1:3, 2:1 called (9), 3 no-call (12 alleles total)
    expect(summarizeAlleleCounts({ '0': 5, '1': 3, '2': 1, '.': 3 })).toEqual({
      minorAlleleFrequency: 3 / 9,
      missingness: 3 / 12,
      altOrder: ['1', '2'],
      calledAlleleCount: 9,
    })
  })

  it('names the most frequent alt even when ref is not the major allele', () => {
    const { altOrder, minorAlleleFrequency } = summarizeAlleleCounts({
      '0': 1,
      '1': 2,
      '2': 7,
    })
    expect(altOrder).toEqual(['2', '1'])
    // second-most-common called allele is 1's 2 of 10
    expect(minorAlleleFrequency).toBe(0.2)
  })

  it('orders the carried alts by count, ties in file order and the spanning deletion last', () => {
    expect(
      summarizeAlleleCounts(
        { '0': 4, '1': 2, '2': 9, '3': 5, '4': 5, '10': 5, '5': 1 },
        ['A', '*', 'C', 'G', 'T', 'AA', 'AC', 'AG', 'AT', 'CA'],
      ).altOrder,
    ).toEqual(['3', '4', '10', '1', '5', '2'])
  })

  it('never leads with the spanning deletion, even as the one alt carried', () => {
    expect(
      summarizeAlleleCounts({ '0': 4, '2': 9 }, ['A', '*']).altOrder,
    ).toEqual(['1', '2'])
    expect(
      summarizeAlleleCounts({ '0': 4, '1': 9 }, ['*', 'A']).altOrder,
    ).toEqual(['2', '1'])
    expect(summarizeAlleleCounts({ '0': 4, '1': 9 }, ['*']).altOrder).toEqual([
      '2',
      '1',
    ])
  })

  it('shares one order between the sites carrying only the first alt', () => {
    expect(summarizeAlleleCounts({ '0': 4, '1': 9 }).altOrder).toBe(
      summarizeAlleleCounts({ '0': 7 }).altOrder,
    )
    expect(summarizeAlleleCounts({ '0': 4, '2': 9 }).altOrder).toEqual(['2'])
  })

  it('reports zero counts for an empty site', () => {
    expect(summarizeAlleleCounts({})).toEqual({
      minorAlleleFrequency: 0,
      missingness: 0,
      altOrder: ['1'],
      calledAlleleCount: 0,
    })
  })
})

describe('calculateMissingnessFrequency', () => {
  it('returns 0 when nothing is missing', () => {
    expect(calculateMissingnessFrequency({ '0': 6, '1': 4 })).toBe(0)
  })

  it('returns the no-call fraction of all alleles', () => {
    // 2 no-call alleles out of 10 total
    expect(calculateMissingnessFrequency({ '.': 2, '0': 4, '1': 4 })).toBe(0.2)
  })

  it('returns 1 when every allele is missing', () => {
    expect(calculateMissingnessFrequency({ '.': 8 })).toBe(1)
  })

  it('returns 0 for empty allele counts', () => {
    expect(calculateMissingnessFrequency({})).toBe(0)
  })
})
