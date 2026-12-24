import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import BedAdapter from './BedAdapter.ts'
import MyConfigSchema from './configSchema.ts'

test('adapter can fetch features from volvox-bed12.bed', async () => {
  const adapter = new BedAdapter(
    MyConfigSchema.create({
      bedLocation: {
        localPath: require.resolve('./test_data/volvox-bed12.bed'),
        locationType: 'LocalPathLocation',
      },
    }),
  )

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

test('adapter can fetch features from volvox.sort.bed simple bed3', async () => {
  const adapter = new BedAdapter(
    MyConfigSchema.create({
      bedLocation: {
        localPath: require.resolve('./test_data/volvox.sort.bed'),
        locationType: 'LocalPathLocation',
      },
    }),
  )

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
  const adapter = new BedAdapter(
    MyConfigSchema.create({
      bedLocation: {
        localPath: require.resolve('./test_data/volvox-autosql.bed'),
        locationType: 'LocalPathLocation',
      },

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
    }),
  )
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
  const adapter = new BedAdapter(
    MyConfigSchema.create({
      bedLocation: {
        localPath: require.resolve('./test_data/volvox.sort.with.header.bed'),
        locationType: 'LocalPathLocation',
      },
    }),
  )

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

test('adapter can use gwas header', async () => {
  const adapter = new BedAdapter(
    MyConfigSchema.create({
      bedLocation: {
        localPath: require.resolve('./test_data/gwas.bed'),
        locationType: 'LocalPathLocation',
      },
      refNameColumn: 0,
      startColumn: 1,
      endColumn: 1,
    }),
  )

  const features = await firstValueFrom(
    adapter
      .getFeatures({
        refName: '1',
        start: 721_000,
        end: 753_000,
        assemblyName: 'hg19',
      })
      .pipe(toArray()),
  )
  expect(
    features.map(f => [f.get('start'), f.get('end'), f.get('rsid')]),
  ).toEqual([
    [721_289, 721_290, 'rs12565286'],
    [752_565, 752_566, 'rs3094315'],
  ])
})

test('rows are grouped by the configured refNameColumn', async () => {
  const adapter = new BedAdapter(
    MyConfigSchema.create({
      bedLocation: {
        localPath: require.resolve('./test_data/refcolumn.bed'),
        locationType: 'LocalPathLocation',
      },
      refNameColumn: 1,
      startColumn: 2,
      endColumn: 3,
    }),
  )
  expect(await adapter.getRefNames()).toEqual(['chr1', 'chr2'])
  const features = await firstValueFrom(
    adapter
      .getFeatures({
        refName: 'chr1',
        start: 0,
        end: 1000,
        assemblyName: 'volvox',
      })
      .pipe(toArray()),
  )
  expect(
    features.map(f => [f.get('refName'), f.get('start'), f.get('end')]),
  ).toEqual([
    ['chr1', 100, 200],
    ['chr1', 500, 600],
  ])
})

test('a samples table gives each row it names its other columns', async () => {
  const adapter = new BedAdapter(
    MyConfigSchema.create({
      bedLocation: {
        localPath: require.resolve('./test_data/volvox.sort.with.header.bed'),
        locationType: 'LocalPathLocation',
      },
      samplesTsvLocation: {
        localPath: require.resolve('./test_data/samples.tsv'),
        locationType: 'LocalPathLocation',
      },
    }),
  )
  expect(await adapter.listRowSources()).toEqual({
    sources: [
      { name: 'Peking', attributes: { type: 'Peking', copies: '3' } },
      { name: 'Jack', attributes: { type: 'PI 88788', copies: '11' } },
    ],
  })
})

test("a narrowPeak file's columns are named and numeric", async () => {
  const adapter = new BedAdapter(
    MyConfigSchema.create({
      bedLocation: {
        localPath: require.resolve('./test_data/per1.narrowPeak'),
        locationType: 'LocalPathLocation',
      },
    }),
  )
  const features = await firstValueFrom(
    adapter
      .getFeatures({
        refName: 'chr17',
        start: 8154000,
        end: 8155000,
        assemblyName: 'hg38',
      })
      .pipe(toArray()),
  )
  expect(features.map(f => f.toJSON())).toEqual([
    {
      uniqueId: 'chr17-2',
      refName: 'chr17',
      start: 8154191,
      end: 8154877,
      strand: 0,
      name: 'dex_peak_5599',
      score: 2565,
      signalValue: 14.1803,
      pValue: 261.679,
      qValue: 256.598,
      peak: 266,
    },
  ])
})

test('a first row of column names with no # is the header', async () => {
  const adapter = new BedAdapter(
    MyConfigSchema.create({
      bedLocation: {
        localPath: require.resolve('./test_data/bare-header.bed'),
        locationType: 'LocalPathLocation',
      },
    }),
  )
  expect(await adapter.getRefNames()).toEqual(['chr1'])
  const features = await firstValueFrom(
    adapter
      .getFeatures({
        refName: 'chr1',
        start: 0,
        end: 1000,
        assemblyName: 'volvox',
      })
      .pipe(toArray()),
  )
  expect(features.map(f => [f.get('start'), f.get('sample')])).toEqual([
    [100, 'tumor'],
    [300, 'normal'],
  ])
})
