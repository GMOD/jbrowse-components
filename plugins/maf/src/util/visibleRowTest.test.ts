import { visibleRowTest } from './visibleRowTest.ts'

import type { MafRowNarrowing } from './visibleRowTest.ts'

const SAMPLES = [
  { name: 'hg38', label: 'Human', clade: 'Primates' },
  { name: 'mm39', label: 'Mouse', clade: 'Glires' },
  { name: 'danRer10', label: 'Zebrafish' },
]

const ROWS = ['hg38', 'hg38~2', 'mm39', 'danRer10', 'unlisted']

function shown(narrowing?: Partial<MafRowNarrowing>) {
  return ROWS.filter(
    visibleRowTest(
      SAMPLES,
      narrowing && { kept: [], hidden: [], filter: [], ...narrowing },
    ),
  )
}

test('nothing narrowing shows every row', () => {
  expect(shown()).toEqual(ROWS)
  expect(shown({})).toEqual(ROWS)
})

test('a kept or hidden sample takes its copies with it, and a copy itself alone', () => {
  expect(shown({ kept: ['hg38'] })).toEqual(['hg38', 'hg38~2'])
  expect(shown({ kept: ['hg38~2'] })).toEqual(['hg38~2'])
  expect(shown({ hidden: ['hg38'] })).toEqual(['mm39', 'danRer10', 'unlisted'])
  expect(shown({ hidden: ['hg38~2'] })).toEqual([
    'hg38',
    'mm39',
    'danRer10',
    'unlisted',
  ])
})

test('a kept name no row has shows none', () => {
  expect(shown({ kept: ['rn6'] })).toEqual([])
})

test('a filter reads the attributes of the sample, for its copies too', () => {
  expect(shown({ filter: [{ field: 'clade', equal: 'Primates' }] })).toEqual([
    'hg38',
    'hg38~2',
  ])
})

test('a species with no value, listed or not, passes noneOf and valid: false alone', () => {
  expect(shown({ filter: [{ field: 'clade', noneOf: ['Primates'] }] })).toEqual(
    ['mm39', 'danRer10', 'unlisted'],
  )
  expect(shown({ filter: [{ field: 'clade', valid: false }] })).toEqual([
    'danRer10',
    'unlisted',
  ])
})

test('the three apply together', () => {
  expect(
    shown({
      kept: ['hg38', 'mm39'],
      hidden: ['hg38~2'],
      filter: [{ field: 'clade', oneOf: ['Primates'] }],
    }),
  ).toEqual(['hg38'])
})
