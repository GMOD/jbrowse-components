import { readFileSync } from 'node:fs'

import { assertPython3, fixture, runPython } from './pythonHelperScript.ts'

const ROW = {
  Hugo_Symbol: 'AAA',
  Chromosome: 'chr1',
  Start_Position: '100',
  Reference_Allele: 'C',
  Tumor_Seq_Allele2: 'T',
  Tumor_Sample_Barcode: 'TCGA-A2-A0T2-01A-11D-A12B-09',
  Variant_Classification: 'Splice_Site',
  CONTEXT: 'AAAAACAAAAA',
  Consequence: 'splice_acceptor_variant',
  IMPACT: 'HIGH',
  Gene: 'ENSG0',
}

function info(row: Partial<typeof ROW>) {
  const full = { ...ROW, ...row }
  const at = fixture({
    'a.maf': [
      '#version gdc-1.0.0',
      Object.keys(full).join('\t'),
      Object.values(full).join('\t'),
      '',
    ].join('\n'),
  })
  const result = runPython('maf_to_vcf.py', [at('.'), at('out.vcf')])
  if (result.status !== 0) {
    throw new Error(result.stderr)
  }
  const line = readFileSync(at('out.vcf'), 'utf8').trim().split('\n').at(-1)
  return line?.split('\t')[7] ?? ''
}

beforeAll(() => {
  assertPython3()
})

test('consequence terms are joined as VEP joins them, so CSQ keeps its columns', () => {
  const field = info({
    Consequence: 'splice_acceptor_variant;intron_variant',
  })
  expect(field.split(';').at(-1)).toMatch(
    /^CSQ=T\|splice_acceptor_variant&intron_variant\|HIGH\|AAA\|/,
  )
})

test('one consequence term is written as the MAF has it', () => {
  expect(info({})).toContain('CSQ=T|splice_acceptor_variant|HIGH|AAA|ENSG0|')
})
