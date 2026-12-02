import { keptRows, narrowRows } from './narrowRows.ts'

test('keptRows returns the input array itself when unfiltered', () => {
  const rows = [{ name: 'mom' }, { name: 'dad' }, { name: 'kid' }]
  expect(keptRows(rows, undefined)).toBe(rows)
  expect(keptRows(rows, [])).toBe(rows)
})

test('keptRows keeps row order, not filter order', () => {
  const rows = [{ name: 'mom' }, { name: 'dad' }, { name: 'kid' }]
  expect(keptRows(rows, ['kid', 'mom'])).toEqual([
    { name: 'mom' },
    { name: 'kid' },
  ])
})

test('keptRows ignores filter names no row has', () => {
  const rows = [{ name: 'mom' }, { name: 'dad' }]
  expect(keptRows(rows, ['dad', 'ghost'])).toEqual([{ name: 'dad' }])
})

const grouped = [
  { name: 'a', group: 'x' },
  { name: 'b', group: 'y' },
  { name: 'c', group: '' },
  { name: 'd', group: 'x' },
]
const names = (rows: { name: string }[]) => rows.map(r => r.name)

test('narrowRows returns the input array itself while nothing narrows', () => {
  expect(narrowRows(grouped, { kept: [], hidden: [], filter: [] })).toBe(
    grouped,
  )
})

test('a row shows when the filter admits it, kept keeps it and hidden does not name it', () => {
  expect(
    names(
      narrowRows(grouped, {
        kept: ['a', 'b', 'c'],
        hidden: ['a'],
        filter: [{ field: 'group', noneOf: ['y'] }],
      }),
    ),
  ).toEqual(['c'])
})

test('a kept name the filter hides comes back when the filter clears, with no rewrite of kept', () => {
  const narrowing = { kept: ['a', 'b'], hidden: [] }
  expect(
    names(
      narrowRows(grouped, {
        ...narrowing,
        filter: [{ field: 'group', noneOf: ['x'] }],
      }),
    ),
  ).toEqual(['b'])
  expect(names(narrowRows(grouped, { ...narrowing, filter: [] }))).toEqual([
    'a',
    'b',
  ])
})

test('a value excluded by noneOf leaves the rows with no value showing, and valid: true drops them', () => {
  const shown = (filter: { field: string; noneOf: string[]; valid?: true }) =>
    names(narrowRows(grouped, { kept: [], hidden: [], filter: [filter] }))
  expect(shown({ field: 'group', noneOf: ['x'] })).toEqual(['b', 'c'])
  expect(shown({ field: 'group', noneOf: ['x'], valid: true })).toEqual(['b'])
})

describe('hidden through rowAlias', () => {
  const haplotypes = [
    { name: 'S HP1' },
    { name: 'S HP2' },
    { name: 'T HP1' },
    { name: 'T HP2' },
  ]
  const rowAlias = (name: string) => name.split(' ')[0]
  const shown = (hidden: string[]) =>
    names(narrowRows(haplotypes, { kept: [], hidden, filter: [], rowAlias }))

  test("a sample's name hides each of its haplotype rows", () => {
    expect(shown(['S'])).toEqual(['T HP1', 'T HP2'])
  })

  test("a haplotype's name hides that row alone", () => {
    expect(shown(['S HP1'])).toEqual(['S HP2', 'T HP1', 'T HP2'])
  })

  test('a sample row is hidden by its own name, never by one of its haplotypes', () => {
    const samples = [{ name: 'S' }, { name: 'T' }]
    const narrowed = (hidden: string[]) =>
      names(narrowRows(samples, { kept: [], hidden, filter: [], rowAlias }))
    expect(narrowed(['S HP1'])).toEqual(['S', 'T'])
    expect(narrowed(['S'])).toEqual(['T'])
  })
})
