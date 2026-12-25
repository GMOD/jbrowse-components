import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import Adapter from './VcfAdapter.ts'
import configSchema from './configSchema.ts'

test('adapter can fetch variants from volvox.vcf', async () => {
  const adapter = new Adapter(
    configSchema.create({
      vcfLocation: {
        localPath: require.resolve('./test_data/volvox.filtered.vcf'),
        locationType: 'LocalPathLocation',
      },
    }),
  )

  const feat = adapter.getFeatures({
    assemblyName: 'volvox',
    refName: 'ctgA',
    start: 0,
    end: 20000,
  })

  const names = await adapter.getRefNames()
  expect(names).toMatchSnapshot()

  const featArray = await firstValueFrom(feat.pipe(toArray()))
  expect(featArray.slice(0, 5)).toMatchSnapshot()
})

test('getExportData filters by [start,end] overlap, matching getFeatures', async () => {
  const adapter = new Adapter(
    configSchema.create({
      vcfLocation: {
        localPath: require.resolve('./test_data/overlap.vcf'),
        locationType: 'LocalPathLocation',
      },
    }),
  )

  // region falls entirely inside the del1 span (POS 1000, END 5000) but after
  // its POS; a POS-only filter would drop it, an overlap filter keeps it
  const region = {
    assemblyName: 'volvox',
    refName: 'ctgA',
    start: 2000,
    end: 3000,
  }
  const exported = await adapter.getExportData([region], 'vcf')
  const ids = exported!
    .split('\n')
    .filter(line => line && !line.startsWith('#'))
    .map(line => line.split('\t')[2])

  expect(ids).toEqual(['del1'])

  // getFeatures over the same region agrees: only the spanning deletion
  const feats = await firstValueFrom(
    adapter.getFeatures(region).pipe(toArray()),
  )
  expect(feats.map(f => f.get('name'))).toEqual(['del1'])
})

test('a record touching either edge of the region is not in it', async () => {
  const adapter = new Adapter(
    configSchema.create({
      vcfLocation: {
        localPath: require.resolve('./test_data/overlap.vcf'),
        locationType: 'LocalPathLocation',
      },
    }),
  )
  // snp1 is [99, 100) and del1 starts at 999
  const region = {
    assemblyName: 'volvox',
    refName: 'ctgA',
    start: 100,
    end: 999,
  }
  const feats = await firstValueFrom(
    adapter.getFeatures(region).pipe(toArray()),
  )
  expect(feats).toEqual([])
  const exported = await adapter.getExportData([region], 'vcf')
  expect(exported!.split('\n').filter(l => l && !l.startsWith('#'))).toEqual([])
})

test('reads an in-memory VCF from a data: URI (consensus "open as track" path)', async () => {
  const vcf = [
    '##fileformat=VCFv4.3',
    '##contig=<ID=ctgA>',
    '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO',
    'ctgA\t100\t.\tA\tG\t.\t.\tDP=10;AF=0.900',
  ].join('\n')
  const adapter = new Adapter(
    configSchema.create({
      vcfLocation: {
        locationType: 'UriLocation',
        uri: `data:text/plain;base64,${Buffer.from(vcf).toString('base64')}`,
      },
    }),
  )

  const feats = await firstValueFrom(
    adapter
      .getFeatures({
        assemblyName: 'volvox',
        refName: 'ctgA',
        start: 0,
        end: 200,
      })
      .pipe(toArray()),
  )
  expect(feats.length).toBe(1)
  expect(feats[0]!.get('start')).toBe(99)
  expect(feats[0]!.get('ALT')).toEqual(['G'])
})

// `samplesTsvLocation` pointing at a metadata file that names none of the VCF's
// samples used to empty the sample list quietly: `getSources` returned [], so
// `sourcesBase` was [] — truthy, so no loading state — and the display drew an
// empty band with no banner while both mismatch warnings went to the worker's
// console. It reaches the caller as an error now, and the sources fetch's
// autorun turns that into `notifyError`.
function adapterWithSamplesTsv(tsv: string) {
  return new Adapter(
    configSchema.create({
      vcfLocation: {
        localPath: require.resolve('./test_data/volvox.filtered.vcf'),
        locationType: 'LocalPathLocation',
      },
      samplesTsvLocation: {
        localPath: require.resolve(tsv),
        locationType: 'LocalPathLocation',
      },
    }),
  )
}

test('a samplesTsv naming no VCF sample fails the sources fetch', async () => {
  await expect(
    adapterWithSamplesTsv('./test_data/samples_prefixed.tsv').getSources([]),
  ).rejects.toThrow(/matches the VCF,/)
})

test('the error names the metadata file and shows the mismatch', async () => {
  await expect(
    adapterWithSamplesTsv('./test_data/samples_prefixed.tsv').getSources([]),
  ).rejects.toThrow(/samples_prefixed\.tsv.*"1000GP_sample_data/s)
})

// The base-class contract is unchanged — the warnings ride on the second method
// so that anything calling `getSources` still gets a plain array.
test('a matching samplesTsv still yields the metadata columns', async () => {
  const adapter = adapterWithSamplesTsv('./test_data/samples.tsv')

  expect(await adapter.getSources([])).toEqual([
    {
      name: 'sample_data/raw/volvox/volvox-sorted.bam',
      population: 'GBR',
    },
  ])
  expect((await adapter.getSourcesAndWarnings()).warnings).toEqual([])
})

// A `sampleName` column read as the row's own field sent the worker names the
// VCF lacks, and every row drew blank.
test("a samplesTsv column the display's rows already use is dropped and named", async () => {
  const { sources, warnings } = await adapterWithSamplesTsv(
    './test_data/samples_reserved.tsv',
  ).getSourcesAndWarnings()

  expect(sources).toEqual([
    { name: 'sample_data/raw/volvox/volvox-sorted.bam', population: 'GBR' },
  ])
  expect(warnings).toEqual([
    expect.stringContaining('"sampleName", "HP" columns are ignored'),
  ])
})

function dataUri(text: string) {
  return {
    locationType: 'UriLocation' as const,
    uri: `data:text/plain;base64,${Buffer.from(text).toString('base64')}`,
  }
}

function trioAdapter({
  samples,
  samplesTsv,
}: {
  samples: string[]
  samplesTsv?: string
}) {
  const vcf = [
    '##fileformat=VCFv4.3',
    '##contig=<ID=ctgA>',
    [
      '#CHROM',
      'POS',
      'ID',
      'REF',
      'ALT',
      'QUAL',
      'FILTER',
      'INFO',
      'FORMAT',
      ...samples,
    ].join('\t'),
  ].join('\n')
  return new Adapter(
    configSchema.create({
      vcfLocation: dataUri(vcf),
      pedigreeLocation: {
        localPath: require.resolve('./test_data/g1k_pedigree_excerpt.txt'),
        locationType: 'LocalPathLocation',
      },
      ...(samplesTsv ? { samplesTsvLocation: dataUri(samplesTsv) } : {}),
    }),
  )
}

test('a pedigree adds family, parents, sex and relationship to the VCF samples', async () => {
  const { sources, warnings } = await trioAdapter({
    samples: ['HG02024', 'HG02025', 'HG02026'],
  }).getSourcesAndWarnings()

  expect(sources).toEqual([
    {
      name: 'HG02024',
      family: 'VN049',
      father: 'HG02026',
      mother: 'HG02025',
      sex: 'female',
      relationship: 'daughter',
    },
    {
      name: 'HG02025',
      family: 'VN049',
      sex: 'female',
      relationship: 'mother',
    },
    {
      name: 'HG02026',
      family: 'VN049',
      sex: 'male',
      relationship: 'father',
    },
  ])
  expect(warnings).toEqual([])
})

test("the samples table's sex wins over the pedigree's, and its narrowing stays", async () => {
  const sources = await trioAdapter({
    samples: ['HG02024', 'HG02025', 'HG02026'],
    samplesTsv: 'name\tsex\tpopulation\nHG02024\tF\tKHV\nHG02026\tM\tKHV\n',
  }).getSources([])

  expect(sources).toEqual([
    {
      name: 'HG02024',
      family: 'VN049',
      father: 'HG02026',
      mother: 'HG02025',
      sex: 'F',
      population: 'KHV',
      relationship: 'daughter',
    },
    {
      name: 'HG02026',
      family: 'VN049',
      sex: 'M',
      population: 'KHV',
      relationship: 'father',
    },
  ])
})

test('a pedigree naming no VCF sample warns rather than failing the sources fetch', async () => {
  const { sources, warnings } = await trioAdapter({
    samples: ['sampleA', 'sampleB'],
  }).getSourcesAndWarnings()

  expect(sources).toEqual([{ name: 'sampleA' }, { name: 'sampleB' }])
  expect(warnings).toEqual([
    expect.stringContaining(
      'g1k_pedigree_excerpt.txt matches the VCF, so it adds nothing',
    ),
  ])
})

test('a record spanning two exported regions is exported once', async () => {
  const adapter = new Adapter(
    configSchema.create({
      vcfLocation: {
        localPath: require.resolve('./test_data/overlap.vcf'),
        locationType: 'LocalPathLocation',
      },
    }),
  )
  const region = { assemblyName: 'volvox', refName: 'ctgA' }
  const exported = await adapter.getExportData(
    [
      { ...region, start: 2000, end: 2500 },
      { ...region, start: 3000, end: 3500 },
    ],
    'vcf',
  )
  const ids = exported!
    .split('\n')
    .filter(line => line && !line.startsWith('#'))
    .map(line => line.split('\t')[2])
  expect(ids).toEqual(['del1'])
})

test('a BCF with no index is read whole, as its VCF is', async () => {
  const read = async (file: string) => {
    const adapter = new Adapter(
      configSchema.create({
        vcfLocation: {
          localPath: require.resolve(`../../../../test_data/volvox/${file}`),
          locationType: 'LocalPathLocation',
        },
      }),
    )
    const region = {
      assemblyName: 'volvox',
      refName: 'ctgA',
      start: 0,
      end: 50_001,
    }
    const features = await firstValueFrom(
      adapter.getFeatures(region).pipe(toArray()),
    )
    return {
      refNames: await adapter.getRefNames(),
      sources: await adapter.getSources([]),
      features: features.map(f => f.toJSON()),
      exported: (await adapter.getExportData([region], 'vcf'))
        ?.split('\n')
        .filter(line => !line.startsWith('##')),
    }
  }
  const fromBcf = await read('volvox.sv.bcf')
  expect(fromBcf.features.length).toBeGreaterThan(5)
  expect(fromBcf).toEqual(await read('volvox.sv.vcf.gz'))
})
