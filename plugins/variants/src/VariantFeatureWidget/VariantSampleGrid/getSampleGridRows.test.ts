import {
  carriesAllele,
  filterSampleRows,
  getAlleleFrequencies,
  getSampleGridRows,
} from './getSampleGridRows.ts'

const samples = {
  HG001: { GT: ['0/1'] },
  HG002: { GT: ['1/1'] },
  HG003: { GT: ['./.'] },
}

test('passes through raw GT and resolves genotype by default', () => {
  const rows = getSampleGridRows(samples, 'A', ['T'])
  expect(rows.map(r => [r.sample, r.GT, r.genotype])).toEqual([
    ['HG001', '0/1', 'ref(A)/T'],
    ['HG002', '1/1', 'T/T'],
    ['HG003', './.', './.'],
  ])
})

test('useCounts converts GT and genotype to allele dosage', () => {
  const rows = getSampleGridRows(samples, 'A', ['T'], true)
  expect(rows.map(r => [r.GT, r.genotype])).toEqual([
    ['0:1;1:1', 'ref(A):1;T:1'],
    ['1:2', 'T:2'],
    ['.:2', '.:2'],
  ])
})

test('a sample without a GT call yields empty string GT/genotype, not undefined', () => {
  const rows = getSampleGridRows({ HG001: { DP: [30] } }, 'A', ['T'])
  expect(rows.map(r => [r.sample, r.GT, r.genotype, r.DP])).toEqual([
    ['HG001', '', '', '30'],
  ])
})

test('filter applies a case-insensitive regex per column', () => {
  const rows = getSampleGridRows(samples, 'A', ['T'])
  const { rows: filtered } = filterSampleRows(rows, { sample: 'hg00[12]' })
  expect(filtered.map(r => r.sample)).toEqual(['HG001', 'HG002'])
})

test('an invalid regex surfaces an error but keeps the rows', () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  const rows = getSampleGridRows(samples, 'A', ['T'])
  const { rows: filtered, error } = filterSampleRows(rows, { sample: '[' })
  expect(error).toBeInstanceOf(SyntaxError)
  expect(consoleError).toHaveBeenCalledWith(error)
  expect(filtered).toBe(rows)
  consoleError.mockRestore()
})

test('allele frequencies count called alleles, excluding missing', () => {
  // HG001 0/1, HG002 1/1, HG003 ./. -> ref x1, T x3, missing excluded
  expect(getAlleleFrequencies(samples, 'A', ['T'])).toEqual([
    { id: '1', allele: 'T', count: 3, frequency: '75.0%' },
    { id: '0', allele: 'ref(A)', count: 1, frequency: '25.0%' },
  ])
})

test('two ALTs of one length are counted apart', () => {
  const ALT = [`A${'CAG'.repeat(5)}`, `A${'CAA'.repeat(5)}`]
  const calls = {
    a: { GT: ['1/1'] },
    b: { GT: ['1/2'] },
    c: { GT: ['0/2'] },
    d: { GT: ['0/0'] },
  }
  expect(
    getAlleleFrequencies(calls, 'A', ALT).map(r => [r.allele, r.count]),
  ).toEqual([
    ['ref(A)', 3],
    ['A -> 16bp (ALT 1)', 3],
    ['A -> 16bp (ALT 2)', 2],
  ])
  expect(getSampleGridRows(calls, 'A', ALT)[1]!.genotype).toBe(
    'A -> 16bp (ALT 1)/A -> 16bp (ALT 2)',
  )
  expect(getSampleGridRows(calls, 'A', ALT, true)[1]!.genotype).toBe(
    'A -> 16bp (ALT 1):1;A -> 16bp (ALT 2):1',
  )
})

test('allele frequencies are empty when no sample has a GT call', () => {
  expect(getAlleleFrequencies({ HG001: { DP: [30] } }, 'A', ['T'])).toEqual([])
  expect(getAlleleFrequencies({}, 'A', ['T'])).toEqual([])
})

test('carriesAllele reads the GT index, phased or not', () => {
  expect(carriesAllele({ GT: ['0|1'] }, 1)).toBe(true)
  expect(carriesAllele({ GT: ['0/2'] }, 1)).toBe(false)
  expect(carriesAllele({ GT: ['0/1'] }, 0)).toBe(true)
  expect(carriesAllele({ GT: ['./.'] }, 1)).toBe(false)
  expect(carriesAllele(undefined, 1)).toBe(false)
})
