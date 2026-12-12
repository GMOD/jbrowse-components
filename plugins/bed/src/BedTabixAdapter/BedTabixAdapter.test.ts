import { makeAbortError } from '@jbrowse/core/util/aborting'
import { CachedFilehandle } from '@jbrowse/core/util/io'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import BedTabixAdapter from './BedTabixAdapter.ts'
import MyConfigSchema from './configSchema.ts'

function makeAdapter(f: string, extra?: Record<string, unknown>) {
  return new BedTabixAdapter(
    MyConfigSchema.create({
      bedGzLocation: {
        localPath: require.resolve(f),
        locationType: 'LocalPathLocation',
      },
      index: {
        location: {
          localPath: require.resolve(`${f}.tbi`),
          locationType: 'LocalPathLocation',
        },
      },
      ...extra,
    }),
  )
}

test('adapter can fetch features from volvox-bed12.bed.gz', async () => {
  const adapter = makeAdapter('./test_data/volvox-bed12.bed.gz')
  const features = adapter.getFeatures({
    refName: 'ctgA',
    start: 0,
    end: 20000,
    assemblyName: 'volvox',
  })
  expect(await adapter.hasDataForRefName('ctgA')).toBe(true)
  expect(await adapter.hasDataForRefName('ctgB')).toBe(false)

  const featuresArray = await firstValueFrom(features.pipe(toArray()))
  const featuresJsonArray = featuresArray.map(f => f.toJSON())
  expect(featuresJsonArray.slice(0, 10)).toMatchSnapshot()
})

test('adapter can fetch features from volvox.sort.bed.gz simple bed3', async () => {
  const adapter = makeAdapter('./test_data/volvox.sort.bed.gz')
  const features = adapter.getFeatures({
    refName: 'contigA',
    start: 0,
    end: 20000,
    assemblyName: 'volvox',
  })
  expect(await adapter.hasDataForRefName('contigA')).toBe(true)
  expect(await adapter.hasDataForRefName('ctgB')).toBe(false)

  const featuresArray = await firstValueFrom(features.pipe(toArray()))
  const featuresJsonArray = featuresArray.map(f => f.toJSON())
  expect(featuresJsonArray.slice(0, 10)).toMatchSnapshot()
})

test('adapter can fetch features bed with autosql', async () => {
  const adapter = makeAdapter('./test_data/volvox-autosql.bed.gz', {
    autoSql: `table gdcCancer
"somatic variants converted from MAF files obtained through the NCI GDC"
    (
    string chrom;      "Chromosome (or contig, scaffold, etc.)"
    uint   chromStart; "Start position in chromosome"
    uint   chromEnd;   "End position in chromosome"
    string name;       "Name of item"
    uint   score;      "Score from 0-1000"
    char[1] strand;    "+ or -"
    uint thickStart;   "Start of where display should be thick (start codon)"
    uint thickEnd;     "End of where display should be thick (stop codon)"
    uint reserved;     "Used as itemRgb as of 2004-11-22"
    int blockCount;    "Number of blocks"
    int[blockCount] blockSizes; "Comma separated list of block sizes"
    int[blockCount] chromStarts; "Start positions relative to chromStart"
    string sampleCount;    "Number of samples with this variant"
    string freq;                    "Variant frequency"
    lstring Hugo_Symbol;            "Hugo symbol"
    lstring Entrez_Gene_Id;         "Entrez Gene Id"
    lstring Variant_Classification; "Class of variant"
    lstring Variant_Type;           "Type of variant"
    lstring Reference_Allele;       "Reference allele"
    lstring Tumor_Seq_Allele1;      "Tumor allele 1"
    lstring Tumor_Seq_Allele2;      "Tumor allele 2"
    lstring dbSNP_RS;               "dbSNP RS number"
    lstring dbSNP_Val_Status;       "dbSNP validation status"
    lstring days_to_death;          "Number of days till death"
    lstring cigarettes_per_day;     "Number of cigarettes per day"
    lstring weight;                 "Weight"
    lstring alcohol_history;        "Any alcohol consumption?"
    lstring alcohol_intensity;      "Frequency of alcohol consumption"
    lstring bmi;                    "Body mass index"
    lstring years_smoked;           "Number of years smoked"
    lstring height;                 "Height"
    lstring gender;                 "Gender"
    lstring project_id;             "TCGA Project id"
    lstring ethnicity;              "Ethnicity"
    lstring Tumor_Sample_Barcode;   "Tumor sample barcode"
    lstring Matched_Norm_Sample_Barcode;  "Matcheds normal sample barcode"
    lstring case_id;                "Case ID number"
)`,
  })
  const features = adapter.getFeatures({
    refName: 'ctgA',
    start: 0,
    end: 20000,
    assemblyName: 'volvox',
  })
  expect(await adapter.hasDataForRefName('ctgA')).toBe(true)
  expect(await adapter.hasDataForRefName('ctgB')).toBe(false)

  const featuresArray = await firstValueFrom(features.pipe(toArray()))
  const featuresJsonArray = featuresArray.map(f => f.toJSON())
  expect(featuresJsonArray.slice(0, 10)).toMatchSnapshot()
})

test('adapter can fetch bed with header', async () => {
  const adapter = makeAdapter('./test_data/volvox.sort.with.header.bed.gz')
  const features = adapter.getFeatures({
    refName: 'contigA',
    start: 0,
    end: 20000,
    assemblyName: 'volvox',
  })
  expect(await adapter.hasDataForRefName('contigA')).toBe(true)
  expect(await adapter.hasDataForRefName('ctgB')).toBe(false)

  const featuresArray = await firstValueFrom(features.pipe(toArray()))
  const featuresJsonArray = featuresArray.map(f => f.toJSON())
  expect(featuresJsonArray.slice(0, 10)).toMatchSnapshot()
})

// Pan-UKB publishes plain TSVs whose header row carries no `#`, so `tabix -S 1`
// is the only way to index one without rewriting the provider's file. That is
// what makes reading a skip-counted header non-optional rather than a
// convenience: the shape is chosen by whoever published the data, and a reader
// that only understands commented headers cannot resolve `scoreColumn` here at
// all. Recommending `#` for files we generate ourselves does not reach these.
test('adapter reads 1-based skip-line header (Pan-UKB style)', async () => {
  const adapter = makeAdapter('./test_data/panukb_style.tsv.bgz', {
    scoreColumn: 'score_col',
  })
  const features = adapter.getFeatures({
    refName: '1',
    start: 0,
    end: 10_000,
    assemblyName: 'hg38',
  })

  const featuresArray = await firstValueFrom(features.pipe(toArray()))
  expect(featuresArray).toHaveLength(2)

  const [f0, f1] = featuresArray as [
    (typeof featuresArray)[0],
    (typeof featuresArray)[0],
  ]
  // 1-based pos 1000 → 0-based start 999, end 1000
  expect(f0.get('start')).toBe(999)
  expect(f0.get('end')).toBe(1000)
  expect(f0.get('score')).toBe(5.5)
  expect(f1.get('start')).toBe(1999)
  expect(f1.get('score')).toBe(3.2)
})

// LocusZoom-style GWAS files are chrom/pos columnar indexed with the VCF
// preset, so the tabix index has no end column (end column 0). Such features
// are a single position: end = start + 1.
test('adapter reads point features from an index with no end column', async () => {
  const adapter = makeAdapter('./test_data/gwas_point_noend.tsv.bgz', {
    scoreColumn: 'neg_log_pvalue',
  })
  const features = adapter.getFeatures({
    refName: '1',
    start: 0,
    end: 10_000,
    assemblyName: 'hg19',
  })

  const featuresArray = await firstValueFrom(features.pipe(toArray()))
  expect(featuresArray).toHaveLength(2)
  const [f0] = featuresArray as [(typeof featuresArray)[0]]
  // 1-based pos 1000 → 0-based start 999, point end 1000 (not NaN)
  expect(f0.get('start')).toBe(999)
  expect(f0.get('end')).toBe(1000)
  expect(f0.get('score')).toBe(5.5)
  expect(f0.get('rsid')).toBe('rsA')
})

// UCSC's RepeatMasker table names its coordinate columns genoName, genoStart
// and genoEnd, which locate the feature and are no attributes of it.
test("a UCSC header's coordinate columns locate the feature and are not its attributes", async () => {
  const adapter = makeAdapter('./test_data/rmsk-ucsc-header.bed.gz')
  const features = await firstValueFrom(
    adapter
      .getFeatures({
        refName: 'ctgA',
        start: 0,
        end: 10_000,
        assemblyName: 'volvox',
      })
      .pipe(toArray()),
  )
  expect(features.map(f => [f.get('start'), f.get('repClass')])).toEqual([
    [1000, 'SINE'],
    [2000, 'LINE'],
    [3100, 'Simple_repeat'],
  ])
  const keys = Object.keys(features[0]!.toJSON())
  expect(keys.filter(key => key.startsWith('geno'))).toEqual([])
})

test('adapter can use gwas header', async () => {
  const adapter = makeAdapter('./test_data/gwas.bed.gz')
  const features = adapter.getFeatures({
    refName: '1',
    start: 0,
    end: 100_000,
    assemblyName: 'hg19',
  })

  const featuresArray = await firstValueFrom(features.pipe(toArray()))
  const featuresJsonArray = featuresArray.map(f => f.toJSON())
  expect(featuresJsonArray.slice(0, 10)).toMatchSnapshot()
})

function hangReadsOf(suffix: string) {
  const signals: (AbortSignal | undefined)[] = []
  const { readFile } = CachedFilehandle.prototype
  jest
    .spyOn(CachedFilehandle.prototype, 'readFile')
    .mockImplementation(function (this: CachedFilehandle, opts) {
      if (!this.source?.endsWith(suffix)) {
        return readFile.call(this, opts)
      }
      const signal = typeof opts === 'object' ? opts.signal : undefined
      signals.push(signal)
      return new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => {
          reject(makeAbortError())
        })
      })
    })
  return signals
}

async function until(done: () => boolean) {
  for (let i = 0; i < 100 && !done(); i++) {
    await new Promise(resolve => setTimeout(resolve, 5))
  }
}

describe('an abandoned setup', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('aborts its index read', async () => {
    const reads = hangReadsOf('.tbi')
    const adapter = makeAdapter('./test_data/volvox-bed12.bed.gz')
    const caller = new AbortController()
    const pending = adapter.getMetadata({ signal: caller.signal })
    await until(() => reads.length > 0)
    caller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    await until(() => reads.every(signal => signal?.aborted))
    expect(reads).not.toHaveLength(0)
    expect(reads.every(signal => signal?.aborted)).toBe(true)
  })
})

test('a samples table lists its rows under no field, each with its other columns', async () => {
  const adapter = makeAdapter('./test_data/volvox.sort.with.header.bed.gz', {
    samplesTsvLocation: {
      localPath: require.resolve('./test_data/samples.tsv'),
      locationType: 'LocalPathLocation',
    },
  })
  expect(await adapter.listRowSources()).toEqual({
    sources: [
      { name: 'Peking', attributes: { type: 'Peking', copies: '3' } },
      {
        name: 'Jack',
        label: 'Jack (10)',
        attributes: { type: 'PI 88788', copies: '11' },
      },
      { name: 'Wm82', attributes: { type: 'single copy', copies: '1' } },
    ],
  })
})

test('no samples table lists no rows', async () => {
  const adapter = makeAdapter('./test_data/volvox.sort.with.header.bed.gz')
  expect(await adapter.listRowSources()).toEqual({ sources: [] })
})
