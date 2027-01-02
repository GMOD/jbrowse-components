import { parseBedBuffer } from './BedImport.ts'

const enc = (s: string) => new TextEncoder().encode(s)

const columnNames = (bed: string) =>
  parseBedBuffer(enc(bed)).columns.map(c => c.name)
const firstRow = (bed: string) => parseBedBuffer(enc(bed)).rowSet.rows[0]!

// Regression: the header used to decide the column list outright, so every data
// column past its last name disappeared — from the column list and from every
// row, with nothing on screen to say a column had been dropped
test('a header that names fewer extra columns than the data has', () => {
  const bed = [
    '#chr\tstart\tend\tname\tscore\tstrand\tgene_name',
    'chr1\t100\t250\tf1\t0\t+\tBRCA1\textra1\textra2',
  ].join('\n')
  expect(columnNames(bed).slice(6)).toEqual(['gene_name', 'field_1', 'field_2'])
  expect(firstRow(bed).cellData).toMatchObject({
    gene_name: 'BRCA1',
    field_1: 'extra1',
    field_2: 'extra2',
  })
})

// the same bug in its likeliest spelling: the "header" is whatever `#` line
// comes last before the data, and a provenance comment carrying a tab is
// indistinguishable from a real column header
test('a leading comment that merely happens to contain a tab', () => {
  const bed = [
    '#produced by\tsome tool',
    'chr1\t100\t250\tf1\t0\t+\tBRCA1',
  ].join('\n')
  expect(columnNames(bed).slice(6)).toEqual(['field_0'])
  expect(firstRow(bed).cellData).toMatchObject({ field_0: 'BRCA1' })
})

// a header that names more than the first data row has still wins: BED files
// can be ragged, and a later row may populate what the first one omits
test('a header that names more extra columns than the first row has', () => {
  const bed = [
    '#chr\tstart\tend\tname\tscore\tstrand\ta\tb',
    'chr1\t100\t250\tf1\t0\t+\tone',
  ].join('\n')
  expect(columnNames(bed).slice(6)).toEqual(['a', 'b'])
})

// Regression: `browser` and `track` are whole-word directives in the UCSC spec,
// but were matched as bare prefixes, so a contig named for one was dropped
test('a contig whose name merely starts with a directive keyword', () => {
  const bed = ['track1\t100\t250\tf1\t0\t+', 'chr1\t300\t450\tf2\t0\t-'].join(
    '\n',
  )
  expect(
    parseBedBuffer(enc(bed)).rowSet.rows.map(r => r.cellData.refName),
  ).toEqual(['track1', 'chr1'])
})

test('an empty last cell in the first row keeps its column', () => {
  const bed = [
    'chr1\t100\t250\tf1\t0\t+\t',
    'chr1\t300\t450\tf2\t0\t-\tdriver',
  ].join('\r\n')
  const { columns, rowSet } = parseBedBuffer(enc(bed))
  expect(columns.at(-1)).toEqual({ name: 'field_0' })
  expect(rowSet.rows.map(r => r.cellData)).toMatchObject([
    { strand: '+', field_0: undefined },
    { strand: '-', field_0: 'driver' },
  ])
})

test('a file of only a header keeps the core columns', () => {
  expect(columnNames('#chrom\tstart\tend\n')).toHaveLength(6)
})

test('data lines ending in a tab keep the names their header gives', () => {
  const bed = [
    '#chrom\tstart\tend\tgene',
    'chr1\t100\t250\tBRCA1\t',
    'chr1\t300\t450\tTP53\t',
  ].join('\n')
  expect(columnNames(bed)).toEqual(['refName', 'start', 'end', 'gene'])
})

test('real directive lines are still dropped', () => {
  const bed = [
    'browser position chr1:100-500',
    'track name="Sample" description="x"',
    'chr1\t100\t250\tf1\t0\t+',
  ].join('\n')
  expect(parseBedBuffer(enc(bed)).rowSet.rows).toHaveLength(1)
})

test('a first row of column names with no # is the header, not a row', () => {
  const bed = [
    'chrom\tstart\tend\tname\tscore\tstrand\tsample',
    'chr1\t100\t250\tf1\t0\t+\ttumor',
  ].join('\n')
  expect(columnNames(bed).slice(6)).toEqual(['sample'])
  expect(
    parseBedBuffer(enc(bed)).rowSet.rows.map(r => r.cellData),
  ).toMatchObject([{ refName: 'chr1', start: 100, sample: 'tumor' }])
})

test("columns 4 to 6 take the header's names, and the feature keeps BED's", () => {
  const bed = [
    '#chrom\tstart\tend\tgene\tpvalue\tstrand\ttissue',
    'chr1\t100\t250\tBRCA1\t0.5\t-\tbreast',
  ].join('\n')
  expect(columnNames(bed)).toEqual([
    'refName',
    'start',
    'end',
    'gene',
    'pvalue',
    'strand',
    'tissue',
  ])
  const { cellData, feature } = firstRow(bed)
  expect(cellData).toEqual({
    refName: 'chr1',
    start: 100,
    end: 250,
    gene: 'BRCA1',
    pvalue: '0.5',
    strand: '-',
    tissue: 'breast',
  })
  expect(feature).toMatchObject({ name: 'BRCA1', score: 0.5, strand: -1 })
})

test('a fourth column headed score keeps its name', () => {
  const bed = '#chrom\tstart\tend\tscore\nchr1\t100\t250\t7\n'
  expect(columnNames(bed)).toEqual(['refName', 'start', 'end', 'score'])
  expect(firstRow(bed).cellData).toMatchObject({ score: '7' })
})

test('a header naming two columns alike leaves columns 4 to 6 as BED names them', () => {
  const bed = ['#chrom\tstart\tend\tid\tid', 'chr1\t100\t250\tf1\t7'].join('\n')
  expect(columnNames(bed).slice(3)).toEqual(['name', 'score'])
})

test('a later column also headed start or end does not move the row', () => {
  // an overlap table: a peak, then the gene it hits
  const bed = [
    '#chrom\tstart\tend\tname\tscore\tstrand\tgene\tstart\tend',
    'chr1\t100\t200\tpeak1\t5\t+\tBRCA1\t9000\t9900',
  ].join('\n')
  expect(columnNames(bed).slice(6)).toEqual(['gene', 'start_1', 'end_2'])
  const { cellData, feature } = firstRow(bed)
  expect(cellData).toMatchObject({ start: 100, end: 200, start_1: '9000' })
  expect(feature).toMatchObject({ start: 100, end: 200 })
})

test('a BED column headed as a BEDPE mate column shows its values', () => {
  const bed = [
    '#chrom\tstart\tend\tname\tscore\tstrand\tmateRefName\tmateStart',
    'chr1\t100\t200\tsv1\t5\t+\tchr2\t9000',
  ].join('\n')
  const { cellData } = firstRow(bed)
  expect(
    columnNames(bed)
      .slice(6)
      .map(name => (cellData as Record<string, unknown>)[name]),
  ).toEqual(['chr2', '9000'])
})

test('a peak file with no header is named by its file name', () => {
  const row = 'chr1\t100\t250\tp1\t0\t.\t5.2\t3.1\t2.5\t60'
  const names = (bed: string, file: string) =>
    parseBedBuffer(enc(bed), file).columns.map(c => c.name)
  expect(names(row, 'a.narrowPeak.gz').slice(6)).toEqual([
    'signalValue',
    'pValue',
    'qValue',
    'peak',
  ])
  expect(
    names(row.slice(0, row.lastIndexOf('\t')), 'a.broadPeak.bgz').slice(6),
  ).toEqual(['signalValue', 'pValue', 'qValue'])
  expect(names(`# from MACS\n${row}`, 'a.narrowPeak')).toContain('qValue')
  expect(names(`#c\ts\te\tn\ts\ts\tfold\n${row}`, 'a.narrowPeak')[6]).toBe(
    'fold',
  )
  expect(names(row, 'a.bed')[6]).toBe('field_0')
})
