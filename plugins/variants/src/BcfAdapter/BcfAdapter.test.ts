import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import { getSampleGridRows } from '../VariantFeatureWidget/VariantSampleGrid/getSampleGridRows.ts'
import { analyzeVariants } from '../VariantRPC/analyzeVariants.ts'
import VcfAdapter from '../VcfAdapter/VcfAdapter.ts'
import plainVcfConfigSchema from '../VcfAdapter/configSchema.ts'
import VcfTabixAdapter from '../VcfTabixAdapter/VcfTabixAdapter.ts'
import vcfConfigSchema from '../VcfTabixAdapter/configSchema.ts'
import { calculateAlleleCountsFast } from '../shared/alleleCounts.ts'
import {
  genotypeCodesOf,
  hasProcessGenotypes,
} from '../shared/hasProcessGenotypes.ts'
import BcfAdapter from './BcfAdapter.ts'
import configSchema, { normalizeSnapshot } from './configSchema.ts'

import type { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'

function local(file: string) {
  return {
    localPath: require.resolve(file),
    locationType: 'LocalPathLocation',
  }
}

// each BCF is `bcftools view -Ob` of the VCF beside it here
const cases = [
  {
    name: 'one sample',
    bcf: './test_data/volvox.filtered.bcf',
    vcf: '../VcfTabixAdapter/test_data/volvox.filtered.vcf.gz',
    refName: 'ctgA',
  },
  {
    name: '1094 samples',
    bcf: './test_data/volvox.test.bcf',
    vcf: '../../../../test_data/volvox/volvox.test.vcf.gz',
    refName: 'contigA',
  },
].map(({ name, bcf, vcf, refName }) => ({
  name,
  refName,
  bcf: () =>
    new BcfAdapter(
      configSchema.create({
        bcfLocation: local(bcf),
        csiLocation: local(`${bcf}.csi`),
      }),
    ),
  vcf: () =>
    new VcfTabixAdapter(
      vcfConfigSchema.create({
        vcfGzLocation: local(vcf),
        index: { indexType: 'TBI', location: local(`${vcf}.tbi`) },
      }),
    ),
}))

function featuresOf(
  adapter: BaseFeatureDataAdapter,
  refName: string,
  start = 0,
  end = 60_000,
) {
  return firstValueFrom(
    adapter
      .getFeatures({ assemblyName: 'volvox', refName, start, end })
      .pipe(toArray()),
  )
}

describe.each(cases)('$name', ({ bcf, vcf, refName }) => {
  test('features are the ones the VCF gives', async () => {
    const [fromBcf, fromVcf] = await Promise.all([
      featuresOf(bcf(), refName),
      featuresOf(vcf(), refName),
    ])
    expect(fromVcf.length).toBeGreaterThan(40)
    const plain = (f: (typeof fromBcf)[number]) =>
      JSON.stringify({ ...f.toJSON(), uniqueId: undefined })
    expect(fromBcf.map(plain)).toEqual(fromVcf.map(plain))
    expect(new Set(fromBcf.map(f => f.id())).size).toBe(fromBcf.length)
  })

  test('the genotype pass reads both alike', async () => {
    const analyze = async (adapter: BaseFeatureDataAdapter) => {
      const features = await featuresOf(adapter, refName)
      const { featureGenotypeCodes, genotypeDict, ...rest } = analyzeVariants({
        features,
        siteFilter: [{ field: 'minorAlleleFrequency', gt: 0.01 }],
      })
      return {
        ...rest,
        dropped: features.length - rest.filteredVariants.length,
        filteredVariants: rest.filteredVariants.map(v => v.altOrder),
        genotypes: [...featureGenotypeCodes.values()].map(codes =>
          Array.from(codes, code => genotypeDict[code]).join(' '),
        ),
      }
    }
    const [fromBcf, fromVcf] = await Promise.all([
      analyze(bcf()),
      analyze(vcf()),
    ])
    expect(fromVcf.genotypes.length).toBeGreaterThan(0)
    // the filter has something to do, so its count is compared too
    expect(fromVcf.dropped).toBeGreaterThan(0)
    expect(fromBcf).toEqual(fromVcf)
  })

  test('a site read by code counts what one read by text does', async () => {
    const counts = async (adapter: BaseFeatureDataAdapter, coded: boolean) =>
      (await featuresOf(adapter, refName)).map(f => {
        expect(genotypeCodesOf(f) !== undefined).toBe(coded)
        return hasProcessGenotypes(f) ? calculateAlleleCountsFast(f) : undefined
      })
    expect(await counts(bcf(), true)).toEqual(await counts(vcf(), false))
  })

  test('refNames, sources and contigs agree', async () => {
    const [a, b] = [bcf(), vcf()]
    expect(await a.getRefNames()).toEqual(await b.getRefNames())
    expect(await a.getSources([])).toEqual(await b.getSources([]))
    expect(await a.getContigs()).toEqual(await b.getContigs())
  })

  test('exports each record once, as VCF', async () => {
    const regions = [
      { refName, start: 0, end: 10_000 },
      { refName, start: 5000, end: 60_000 },
    ]
    const ids = (text?: string) =>
      text
        ?.split('\n')
        .filter(line => !line.startsWith('##'))
        .map(line => line.split('\t').slice(0, 5).join(' '))
    const text = await bcf().getExportData(regions, 'vcf')
    expect(text).toMatch(/^##fileformat=VCF/)
    expect(ids(text)).toEqual(ids(await vcf().getExportData(regions, 'vcf')))
    expect(await bcf().getExportData(regions, 'gff3')).toBeUndefined()
  })
})

// Two sites of the same calls, the first with the phase VCF 4.4 lets a GT write
// ahead of its first allele. bcftools leaves the marker out of a BCF only where
// it says what the other separators do.
describe.each([
  [
    'BCF',
    () =>
      new BcfAdapter(
        configSchema.create({
          bcfLocation: local('./test_data/first_phase.bcf'),
          csiLocation: local('./test_data/first_phase.bcf.csi'),
        }),
      ),
  ],
  [
    'VCF',
    () =>
      new VcfAdapter(
        plainVcfConfigSchema.create({
          vcfLocation: local('./test_data/first_phase.vcf'),
        }),
      ),
  ],
])('a VCF 4.4 first phase marker in a %s is no allele', (_, adapter) => {
  const sites = async () => {
    const features = await featuresOf(adapter(), 'chrX')
    expect(features.map(f => f.get('name'))).toEqual(['marked', 'plain'])
    return features
  }

  test('the genotypes, phase and ploidy are the unmarked ones', async () => {
    for (const site of await sites()) {
      const { featureGenotypeCodes, genotypeDict, samplePloidy } =
        analyzeVariants({ features: [site] })
      const drawn = Array.from(
        featureGenotypeCodes.get(site.id())!,
        code => genotypeDict[code - 1],
      )
      expect(drawn).toEqual(['1', '0', '0|1', '0/1', '0/2', '.'])
      expect(Object.values(site.get('genotypes') as object)).toEqual(drawn)
      expect(samplePloidy).toEqual({
        male1: 1,
        male2: 1,
        phased: 2,
        unphased: 2,
        partial: 2,
        uncalled: 1,
      })
    }
  })

  test('missingness counts the one no-call', async () => {
    expect((await sites()).map(f => f.get('missingness'))).toEqual([
      1 / 9,
      1 / 9,
    ])
  })

  test('the sample grid shows a haploid ALT as one allele', async () => {
    for (const site of await sites()) {
      const { samples } = site.toJSON() as unknown as {
        samples: Parameters<typeof getSampleGridRows>[0]
      }
      expect(samples).toEqual(site.get('samples'))
      expect(
        getSampleGridRows(samples, 'A', ['C', 'G'])
          .slice(0, 5)
          .map(row => row.genotype),
      ).toEqual(['C', 'ref(A)', 'ref(A)|C', 'ref(A)/C', 'ref(A)/G'])
    }
  })
})

test('a region with nothing in it, and a refName the file lacks', async () => {
  const adapter = cases[0]!.bcf()
  expect(await featuresOf(adapter, 'ctgC')).toEqual([])
  expect(await featuresOf(adapter, 'ctgA', 0, 10)).toEqual([])
})

test('uri shorthand finds the .csi', () => {
  expect(normalizeSnapshot({ uri: 'https://x.org/calls.bcf' })).toMatchObject({
    bcfLocation: { uri: 'https://x.org/calls.bcf' },
    csiLocation: { uri: 'https://x.org/calls.bcf.csi' },
  })
})
