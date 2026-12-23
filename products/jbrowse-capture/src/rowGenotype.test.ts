/// <reference types="jest" />
import { assertValidAnnotations } from './annotationSpec.ts'
import { assertRowGenotype } from './rowGenotype.ts'

const anchor = { trackId: 'vcf', row: 'Shih Tzu', loc: 'chr15:41,500,184' }
const drawn = (...genotypes: string[]) =>
  genotypes.map((genotype, i) => ({ row: `S${i}`, record: 'rs1', genotype }))
const check =
  (genotype: string | string[] | undefined, drew?: string[]) => () => {
    assertRowGenotype({ ...anchor, genotype }, drew && drawn(...drew))
  }

test('a genotype matches whatever its phase and allele order', () => {
  expect(check('1|0', ['0/1'])).not.toThrow()
  expect(check('./.', ['no call'])).not.toThrow()
  expect(check(['0/0', './.'], ['0/0', 'no call'])).not.toThrow()
  expect(check(undefined, ['0/0'])).not.toThrow()
})

test('a callout on a cell with another genotype fails, saying what is drawn', () => {
  expect(check('1/1', ['0/0'])).toThrow(
    'the callout on row "Shih Tzu" of vcf at chr15:41,500,184 says 1/1, but the track draws 0/0 on S0 at rs1',
  )
})

test('every row of a band is held to it, and a long list is cut', () => {
  expect(check('0/0', ['0/0', '0/1'])).toThrow('draws 0/1 on S1 at rs1')
  expect(
    check(
      '1/1',
      Array.from({ length: 8 }, () => '0/0'),
    ),
  ).toThrow('and 3 more')
})

test('a track or locus with nothing to check fails rather than passing', () => {
  expect(check('1/1')).toThrow('no genotypes to check')
  expect(check('1/1', [])).toThrow('draws no variant there')
})

test('a genotype that could never be checked is refused before the page opens', () => {
  const valid = (extra: object) => () => {
    assertValidAnnotations([
      { type: 'circle', anchor: { ...anchor, ...extra } },
    ])
  }
  expect(valid({ genotype: '1/1' })).not.toThrow()
  expect(valid({ genotype: 'hom alt' })).toThrow('is not a genotype')
  expect(valid({ genotype: [] })).toThrow('is not a genotype')
  expect(valid({ genotype: '1/1', loc: undefined })).toThrow('needs both')
})
