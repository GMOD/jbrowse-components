import VcfParser from '@gmod/vcf'

import { computeVariantCells } from '../LinearVariantDisplay/components/computeVariantCells.ts'
import VcfFeature from '../VcfFeature/index.ts'
import { NO_CALL_COLOR } from '../shared/constants.ts'
import { buildSampleIndex, decodeGenotype } from '../shared/genotypeCodec.ts'
import { buildCanonicalRows } from '../shared/getSources.ts'
import { getCachedABGR } from '../shared/variantWebglUtils.ts'
import {
  analyzeVariants,
  buildHeaderRemap,
  packGenotypeKey,
} from './analyzeVariants.ts'

import type { FilteredVariant } from '../shared/minorAlleleFrequencyUtils.ts'
import type { Feature } from '@jbrowse/core/util'

// A feature that reports genotypes the way VcfFeature does: `sampleIdx` is the
// position in ITS OWN header sample list, which is the contract
// `processGenotypes` documents and the thing `analyzeVariants` has to line its
// canonical order up against. `sampleNames` is passed by reference so features
// sharing a header share the array identity, as one parser's features do.
function makeFeature(
  id: string,
  headerSampleNames: string[],
  genotypes: string[],
): FilteredVariant {
  const feature = {
    id: () => id,
    get: (k: string) =>
      k === 'sampleNames'
        ? headerSampleNames
        : k === 'ALT'
          ? ['A']
          : k === 'REF'
            ? 'G'
            : undefined,
    processGenotypes: (
      cb: (str: string, start: number, end: number, sampleIdx: number) => void,
    ) => {
      // one line, ranges into it — the shape the real callback reports
      const line = genotypes.join('\t')
      let pos = 0
      for (const [idx, gt] of genotypes.entries()) {
        cb(line, pos, pos + gt.length, idx)
        pos += gt.length + 1
      }
    },
    toJSON: () => ({}),
  } as unknown as Feature
  return { feature, altOrder: ['1'] }
}

// Read a feature's codes back the way the client does: by sample NAME, through
// the canonical order the payload shipped.
function analyzeFiltered(variants: FilteredVariant[], _cache?: unknown) {
  return analyzeVariants({ features: variants.map(v => v.feature) })
}

function decodedFor(
  result: ReturnType<typeof analyzeVariants>,
  featureId: string,
) {
  const sampleIndex = buildSampleIndex(result.sampleNames)
  const codes = result.featureGenotypeCodes.get(featureId)!
  const out: Record<string, string> = {}
  for (const name of result.sampleNames) {
    const gt = decodeGenotype(result.genotypeDict, sampleIndex, codes, name)
    if (gt !== undefined) {
      out[name] = gt
    }
  }
  return out
}

describe('analyzeVariants genotype codes', () => {
  it('lines codes up with sample names for one shared header', () => {
    const header = ['S1', 'S2', 'S3']
    const result = analyzeFiltered(
      [
        makeFeature('f1', header, ['0|0', '0|1', '1|1']),
        makeFeature('f2', header, ['1|1', '0|0', '0|1']),
      ],
      new Map(),
    )
    expect(decodedFor(result, 'f1')).toEqual({
      S1: '0|0',
      S2: '0|1',
      S3: '1|1',
    })
    expect(decodedFor(result, 'f2')).toEqual({
      S1: '1|1',
      S2: '0|0',
      S3: '0|1',
    })
  })

  it("cuts every site's codes from one buffer, a dropped site's row reused", () => {
    const header = ['S1', 'S2', 'S3']
    const features = [
      makeFeature('f1', header, ['0|0', '0|1', '1|1']),
      makeFeature('dropped', header, ['0|0', '0|0', '0|0']),
      makeFeature('f2', header, ['1|1', '0|0', '0|1']),
    ].map(v => v.feature)
    const result = analyzeVariants({
      features,
      siteFilter: [{ field: 'minorAlleleFrequency', gt: 0 }],
    })
    const f1 = result.featureGenotypeCodes.get('f1')!
    const f2 = result.featureGenotypeCodes.get('f2')!
    expect(result.featureGenotypeCodes.size).toBe(2)
    expect(f2.buffer).toBe(f1.buffer)
    expect([f1.byteOffset, f2.byteOffset]).toEqual([0, 12])
    expect(decodedFor(result, 'f2')).toEqual({
      S1: '1|1',
      S2: '0|0',
      S3: '0|1',
    })
  })

  // The case `collectSampleNames` exists for and has to get right. A
  // SplitVcfTabixAdapter opens one file, and so one header, per refName — which
  // is why the canonical order is a union across headers rather than the first
  // feature's list. But `sampleIdx` counts against the feature's OWN header, so
  // the union is only directly indexable while every header agrees with it
  // position for position. Here the second header inserts a sample the first
  // didn't have, so union position != header position for everything after it,
  // and reading `sampleNames[sampleIdx]` names the wrong sample.
  it('attributes genotypes correctly when a later header adds a sample', () => {
    const headerA = ['S1', 'S3']
    const headerB = ['S1', 'S2', 'S3']
    const result = analyzeFiltered(
      [
        makeFeature('fa', headerA, ['0|0', '1|1']),
        makeFeature('fb', headerB, ['0|0', '0|1', '1|1']),
      ],
      new Map(),
    )
    expect(decodedFor(result, 'fa')).toEqual({ S1: '0|0', S3: '1|1' })
    expect(decodedFor(result, 'fb')).toEqual({
      S1: '0|0',
      S2: '0|1',
      S3: '1|1',
    })
  })

  it('attributes genotypes correctly when two headers order samples differently', () => {
    const result = analyzeFiltered(
      [
        makeFeature('fa', ['S1', 'S2'], ['0|0', '1|1']),
        makeFeature('fb', ['S2', 'S1'], ['0|1', '1|1']),
      ],
      new Map(),
    )
    expect(decodedFor(result, 'fa')).toEqual({ S1: '0|0', S2: '1|1' })
    expect(decodedFor(result, 'fb')).toEqual({ S1: '1|1', S2: '0|1' })
  })

  // a BCF record hands its genotypes over as codes in its own header's order
  it('places coded genotypes by sample where two headers disagree', () => {
    const fa = makeFeature('fa', ['S1', 'S2', 'S3'], ['0|0', '1|1', '1'])
    const fb = makeFeature('fb', ['S3', 'S1'], [])
    Object.assign(fb.feature, {
      genotypeCodes: () => ({
        codes: Uint32Array.of(1, 0),
        genotypes: ['0|1|1', './.'],
      }),
    })
    const result = analyzeFiltered([fa, fb])
    expect(decodedFor(result, 'fb')).toEqual({ S1: '0|1|1', S3: './.' })
    expect(result.samplePloidy).toEqual({ S1: 3, S2: 2, S3: 1 })
  })

  // Ploidy is per sample, so a header mismatch that swapped the columns would
  // also file the wrong ploidy against the wrong sample.
  it('records ploidy against the sample that actually carries it', () => {
    const result = analyzeFiltered(
      [
        makeFeature('fa', ['S1', 'S3'], ['0|0', '1']),
        makeFeature('fb', ['S1', 'S2', 'S3'], ['0|0', '0|1|1', '1']),
      ],
      new Map(),
    )
    expect(result.samplePloidy.S1).toBe(2)
    expect(result.samplePloidy.S2).toBe(3)
    expect(result.samplePloidy.S3).toBe(1)
  })

  // The site memo recognizes a short genotype by a packed int and a long one by
  // a range compare. A site mixing the two is where a wrong answer would show
  // up — the two kinds must not answer for each other, and a triploid site is
  // routine (1000G chrX non-PAR).
  it('interns correctly at a site mixing packable and unpackable genotypes', () => {
    const result = analyzeFiltered(
      [
        makeFeature(
          'f1',
          ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'],
          ['0|0', '0|1|1', '0|0', '0|1|1', '1|1|1', '0|1'],
        ),
      ],
      new Map(),
    )
    expect(decodedFor(result, 'f1')).toEqual({
      S1: '0|0',
      S2: '0|1|1',
      S3: '0|0',
      S4: '0|1|1',
      S5: '1|1|1',
      S6: '0|1',
    })
    expect(result.samplePloidy.S2).toBe(3)
    expect(result.samplePloidy.S6).toBe(2)
  })

  // Two-digit allele indices are what a decomposed multiallelic site spells,
  // and they push a diploid genotype past four characters.
  it('interns two-digit allele indices, which do not pack', () => {
    const result = analyzeFiltered(
      [
        makeFeature(
          'f1',
          ['S1', 'S2', 'S3', 'S4'],
          ['12|37', '37|12', '12|37', '1|2'],
        ),
      ],
      new Map(),
    )
    expect(decodedFor(result, 'f1')).toEqual({
      S1: '12|37',
      S2: '37|12',
      S3: '12|37',
      S4: '1|2',
    })
    // '12|37' and '37|12' share no packed key and are genuinely distinct
    expect(result.genotypeDict).toEqual(['12|37', '37|12', '1|2'])
  })
})

describe('packGenotypeKey', () => {
  const key = (s: string) => packGenotypeKey(s, 0, s.length)

  it('gives every genotype of four characters or fewer a distinct key', () => {
    const spellings = [
      '0',
      '1',
      '.',
      '0|0',
      '0/0',
      '0|1',
      '1|0',
      '0/1',
      '1/0',
      '1|1',
      './.',
      '.|.',
      '0|.',
      '.|0',
      '9|9',
      '0|10'.slice(0, 4),
      '1|23'.slice(0, 4),
    ]
    const keys = spellings.map(key)
    expect(keys.every(k => k !== 0)).toBe(true)
    expect(new Set(keys).size).toBe(new Set(spellings).size)
  })

  it('declines anything longer than four characters', () => {
    expect(key('0|1|1')).toBe(0)
    expect(key('12|37')).toBe(0)
    expect(key('0/0/0/0')).toBe(0)
  })

  it('declines an empty range', () => {
    expect(key('')).toBe(0)
    expect(packGenotypeKey('0|0', 1, 1)).toBe(0)
  })

  // A code unit above 0xFF would spill out of its byte and could collide with
  // another genotype's key, so it has to decline rather than truncate.
  it('declines a non-ASCII character rather than truncating it', () => {
    expect(key('0|Ā')).toBe(0)
    expect(key('ÿ')).toBe(0)
  })

  // Keys index an Int32Array, so the top bit must stay clear.
  it('keeps keys non-negative for the widest ASCII genotype', () => {
    expect(key('\x7F\x7F\x7F\x7F')).toBeGreaterThan(0)
  })

  it('reads only the given range', () => {
    const line = 'x0|0y'
    expect(packGenotypeKey(line, 1, 4)).toBe(key('0|0'))
  })
})

// The fast path is load-bearing in a function whose whole point is its cost:
// the remap adds one typed-array read per genotype, and genotypes run to 10^8
// on a real panel, so the single-header case has to skip it entirely.
describe('buildHeaderRemap', () => {
  const columnByName = new Map([
    ['S1', 0],
    ['S2', 1],
    ['S3', 2],
  ])

  it('is undefined when the header already agrees with the canonical order', () => {
    expect(buildHeaderRemap(['S1', 'S2', 'S3'], columnByName)).toBeUndefined()
    // a header that is a prefix of the union also agrees position for position
    expect(buildHeaderRemap(['S1', 'S2'], columnByName)).toBeUndefined()
  })

  it('is undefined when there is no header list at all', () => {
    expect(buildHeaderRemap(undefined, columnByName)).toBeUndefined()
  })

  it('maps header position to canonical position when they differ', () => {
    expect(buildHeaderRemap(['S2', 'S1'], columnByName)).toEqual(
      Int32Array.from([1, 0]),
    )
    // the omitted-sample shape: header S1,S3 against a union that has S2 between
    expect(buildHeaderRemap(['S1', 'S3'], columnByName)).toEqual(
      Int32Array.from([0, 2]),
    )
  })

  it('marks a header sample missing from the canonical order as -1', () => {
    expect(buildHeaderRemap(['S1', 'nope'], columnByName)).toEqual(
      Int32Array.from([0, -1]),
    )
  })
})

function vcfFeatures(samples: string[], lines: string[]) {
  const parser = new VcfParser({
    header: [
      '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT',
      ...samples,
    ].join('\t'),
  })
  return lines.map(
    (line, i) =>
      new VcfFeature({ parser, variant: parser.parseLine(line), id: `f${i}` }),
  )
}

// haplotype rows from the ploidy the analysis reports, as the worker builds them
function phasedCells(samples: string[], lines: string[]) {
  const analyzed = analyzeVariants({ features: vcfFeatures(samples, lines) })
  const sources = buildCanonicalRows({
    samplePloidy: analyzed.samplePloidy,
    sampleFilter: undefined,
    rowsField: 'haplotype',
  })
  const cells = computeVariantCells({
    ...analyzed,
    sources,
    rowsField: 'haplotype',
    showReference: false,
  })
  const colorAt = (featureIndex: number, row: number) =>
    cells.cellColors[
      cells.cellFeatureIndices.findIndex(
        (feature, i) =>
          i < cells.numCells &&
          feature === featureIndex &&
          cells.cellRowIndices[i] === row,
      )
    ]
  return { rowNames: sources.map(s => s.name), colorAt }
}

// A no-call's separators are formatting: `./.` is how many callers spell a
// haploid sample's missing call too, so it sets the ploidy only of a sample
// with nothing called in the window.
describe('analyzeVariants ploidy', () => {
  const header = ['NONE', 'MALE', 'DOT', 'FEMALE']
  const ploidyOf = (...sites: string[][]) =>
    analyzeFiltered(
      sites.map((genotypes, i) => makeFeature(`f${i}`, header, genotypes)),
    ).samplePloidy

  // at the second site MALE's `./.` and FEMALE's `.` are memo hits
  it('takes a called genotype over a no-call, at a memo hit too', () => {
    expect(
      ploidyOf(['./.', '1', '.', '0|1'], ['./.', './.', '.', '.']),
    ).toEqual({ NONE: 2, MALE: 1, DOT: 1, FEMALE: 2 })
  })

  it('agrees on the genotypes-Record path', () => {
    expect(
      analyzeFiltered([
        makeRecordFeature('f1', { MALE: '1', NONE: './.' }),
        makeRecordFeature('f2', { MALE: './.', NONE: './.' }),
      ]).samplePloidy,
    ).toEqual({ MALE: 1, NONE: 2 })
  })

  it('gives a haploid sample its one row, and a no-call there', () => {
    const { rowNames, colorAt } = phasedCells(
      ['MALE', 'FEMALE'],
      [
        'ctgX\t100\trs1\tA\tG\t.\t.\t.\tGT\t1\t0|1',
        'ctgX\t200\trs2\tC\tT\t.\t.\t.\tGT\t./.\t1|1',
      ],
    )
    expect(rowNames).toEqual(['MALE HP1', 'FEMALE HP1', 'FEMALE HP2'])
    expect(colorAt(1, 0)).toBe(getCachedABGR(NO_CALL_COLOR))
  })
})

// `*` marks a haplotype an overlapping deletion removed: GATK counts it in AC,
// so it stays in the frequencies, but it is never the site's own variant
describe('the spanning deletion allele', () => {
  const lines = [
    'ctgX\t100\tv1\tA\tG,*\t.\t.\t.\tGT\t0|2\t0|2\t2|2\t0|1\t1',
    'ctgX\t100\tv2\tC\tT\t.\t.\t.\tGT\t0|0\t0|0\t0|0\t0|1\t1',
  ]
  const samples = ['S1', 'S2', 'S3', 'S4', 'MALE']

  it('is never the most frequent alt', () => {
    const features = vcfFeatures(samples, lines)
    const [v1] = analyzeVariants({ features }).filteredVariants
    expect(v1!.altOrder[0]).toBe('1')
    expect(features[0]!.alleleSummary()).toMatchObject({
      altOrder: ['1', '2'],
      // three `0` of nine called alleles, four of them `*`
      minorAlleleFrequency: 3 / 9,
    })
  })

  it('leaves the real alt its primary color', () => {
    const { rowNames, colorAt } = phasedCells(samples, lines)
    const s4Alt = rowNames.indexOf('S4 HP2')
    const maleAlt = rowNames.indexOf('MALE HP1')
    expect(colorAt(0, s4Alt)).toBe(colorAt(1, s4Alt))
    expect(colorAt(0, maleAlt)).toBe(colorAt(1, maleAlt))
    expect(colorAt(0, rowNames.indexOf('S1 HP2'))).not.toBe(colorAt(1, s4Alt))
  })
})

// A feature with no `processGenotypes`, i.e. the genotypes-Record fallback any
// non-@gmod/vcf adapter takes. The flags have to come out the same on both
// paths — a fetch can mix them.
function makeRecordFeature(
  id: string,
  genotypes: Record<string, string>,
): FilteredVariant {
  const feature = {
    id: () => id,
    get: (k: string) =>
      k === 'genotypes' ? genotypes : k === 'ALT' ? ['A'] : undefined,
    toJSON: () => ({}),
  } as unknown as Feature
  return { feature, altOrder: ['1'] }
}

// `hasPhasedOrHaploid` is what gates the "Phased" rendering-mode entry, and it
// has to answer for the genotypes the painter treats as phased data —
// `isPhasedOrHaploid` in shared/getPhasedColor.ts, which is "carries no `/`",
// not "carries a `|`": a pangenome callset is haploid per assembly path and `vg
// deconstruct` writes bare `0`/`1`/`23`, so a whole file that phased mode
// renders correctly contains no `|` at all.
describe('analyzeVariants phasing flags', () => {
  const flags = (header: string[], genotypes: string[]) =>
    analyzeFiltered([makeFeature('f1', header, genotypes)], new Map())

  it('reports a callset with no `|` anywhere as phased-or-haploid', () => {
    const result = flags(['S1', 'S2'], ['1', '23'])
    expect(result.hasPhasedOrHaploid).toBe(true)
  })

  it('reports an unphased diploid callset as neither', () => {
    const result = flags(['S1', 'S2'], ['0/1', '1/1'])
    expect(result.hasPhasedOrHaploid).toBe(false)
  })

  it('takes an uncalled genotype as evidence of neither', () => {
    // A bare '.' is how plenty of files spell a missing diploid call, so
    // counting it as haploid evidence would offer phased mode on any unphased
    // callset with a hole in it.
    const result = flags(['S1', 'S2'], ['./.', '.'])
    expect(result.hasPhasedOrHaploid).toBe(false)
  })

  it('reports a mixed-ploidy phased file as phased-or-haploid', () => {
    // 1000G chrX non-PAR: haploid males beside phased diploid females
    const result = flags(['FEMALE', 'MALE'], ['0|1', '1'])
    expect(result.hasPhasedOrHaploid).toBe(true)
  })

  it('agrees on the genotypes-Record path', () => {
    expect(
      analyzeFiltered([makeRecordFeature('f1', { S1: '1' })], new Map())
        .hasPhasedOrHaploid,
    ).toBe(true)
    expect(
      analyzeFiltered([makeRecordFeature('f1', { S1: '0/1' })], new Map())
        .hasPhasedOrHaploid,
    ).toBe(false)
  })
})
