import {
  unplacedScaffolds,
  withUnplacedScaffolds,
} from './unplacedScaffolds.ts'

const seq = (refName: string, end: number, extra = {}) => ({
  refName,
  start: 0,
  end,
  ...extra,
})
const chromosomes = [seq('chr1', 1000), seq('chr2', 800)]
// longer than chr2, as a loose scaffold can be: length says nothing
const all = [seq('chr1', 1000), seq('un1', 900), seq('chr2', 800)]
const row = (shown: typeof all, assemblyName = 'a') => ({
  assemblyName,
  shown,
  chromosomes,
  all,
})

test('counts each assembly once, and only one that states chromosomes', () => {
  const silent = { assemblyName: 'b', shown: all, chromosomes: all, all }
  expect(unplacedScaffolds([row(all), silent, row(all)])).toEqual({
    count: 1,
    bp: 900,
    shown: true,
    canToggle: true,
  })
  expect(unplacedScaffolds([silent])).toBeUndefined()
})

test('hiding and showing keep the order and flips of the chromosomes', () => {
  const flipped = [seq('chr2', 800, { reversed: true }), seq('chr1', 1000)]
  expect(withUnplacedScaffolds(row([...flipped, all[1]!]), false)).toEqual(
    flipped,
  )
  expect(withUnplacedScaffolds(row(flipped), true)).toEqual([
    ...flipped,
    all[1],
  ])
})

test('a row showing less than the whole genome is left alone, and says so', () => {
  const locus = [seq('chr1', 1000)]
  const slices = [seq('chr1', 1000), seq('chr2', 300)]
  const scaffold = [seq('un1', 900)]
  for (const shown of [locus, slices, scaffold]) {
    expect(withUnplacedScaffolds(row(shown), true)).toBeUndefined()
    expect(withUnplacedScaffolds(row(shown), false)).toBeUndefined()
    expect(unplacedScaffolds([row(shown)])).toMatchObject({
      shown: false,
      canToggle: false,
    })
  }
})

test('some scaffolds shown is not all of them, so the next click adds the rest', () => {
  const un2 = seq('un2', 50)
  const partial = {
    ...row([...chromosomes, un2]),
    all: [...all, un2],
  }
  expect(unplacedScaffolds([partial])).toMatchObject({
    shown: false,
    canToggle: true,
  })
  expect(withUnplacedScaffolds(partial, true)).toEqual([
    ...chromosomes,
    un2,
    all[1],
  ])
})

test('scaffolds beside part of the genome can still be taken away', () => {
  const narrowed = row([seq('chr1', 1000), seq('un1', 900)])
  expect(unplacedScaffolds([narrowed])).toMatchObject({
    shown: true,
    canToggle: true,
  })
  expect(withUnplacedScaffolds(narrowed, false)).toEqual([seq('chr1', 1000)])
})

test('one row on a scaffold does not stop another from showing its own', () => {
  expect(
    unplacedScaffolds([row([seq('un1', 900)]), row(chromosomes)]),
  ).toMatchObject({ shown: false, canToggle: true })
})
