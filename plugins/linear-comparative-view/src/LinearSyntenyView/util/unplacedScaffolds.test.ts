import {
  unplacedScaffolds,
  withUnplacedScaffolds,
} from './unplacedScaffolds.ts'

const seq = (refName: string, end: number, reversed?: boolean) => ({
  refName,
  start: 0,
  end,
  ...(reversed === undefined ? {} : { reversed }),
})
const chromosomes = [seq('chr1', 1000), seq('chr2', 800)]
// longer than chr2, as a loose scaffold can be: length says nothing
const all = [seq('chr1', 1000), seq('un1', 900), seq('chr2', 800)]
const row = (shown: typeof all) => ({ shown, chromosomes, all })

test('counts what no chromosome holds, over every row that says', () => {
  const silent = { shown: all, chromosomes: all, all }
  expect(unplacedScaffolds([row(chromosomes), silent, row(all)])).toEqual({
    count: 2,
    bp: 1800,
    shown: true,
  })
  expect(unplacedScaffolds([row(chromosomes)])?.shown).toBe(false)
  expect(unplacedScaffolds([silent])).toBeUndefined()
})

test('hiding keeps the order and flips of what stays', () => {
  const shown = [seq('chr2', 800, true), seq('un1', 900), seq('chr1', 1000)]
  expect(withUnplacedScaffolds(row(shown), false)).toEqual([
    seq('chr2', 800, true),
    seq('chr1', 1000),
  ])
})

test('showing puts the scaffolds after a re-ordered row’s chromosomes', () => {
  const shown = [seq('chr2', 800, true), seq('chr1', 1000, false)]
  expect(withUnplacedScaffolds(row(shown), true)?.map(r => r.refName)).toEqual([
    'chr2',
    'chr1',
    'un1',
  ])
})

test('leaves a row at one locus, and one showing only a scaffold, alone', () => {
  expect(withUnplacedScaffolds(row([seq('chr1', 500)]), true)).toBeUndefined()
  expect(withUnplacedScaffolds(row([seq('un1', 900)]), false)).toBeUndefined()
})
