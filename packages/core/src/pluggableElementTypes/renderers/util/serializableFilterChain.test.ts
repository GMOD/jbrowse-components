import { runTransforms } from '../../../util/featureTransforms.ts'
import createJexlInstance from '../../../util/jexl.ts'
import SimpleFeature from '../../../util/simpleFeature.ts'
import SerializableFilterChain from './serializableFilterChain.ts'

import type { FieldPredicate } from '../../../util/fieldPredicate.ts'

test('one', () => {
  const c = new SerializableFilterChain({
    filters: ['jexl:feature.y == 2'],
    jexl: createJexlInstance(),
  })

  expect(c.passes({ y: 1 })).toBe(false)
  expect(c.passes({ y: 2 })).toBe(true)
  expect(c.toJSON()).toEqual({ filters: ['jexl:feature.y == 2'] })
})

test('an empty chain admits everything without touching the feature', () => {
  const c = new SerializableFilterChain({
    filters: ['', '   '],
    jexl: createJexlInstance(),
  })
  const feature = new SimpleFeature({
    uniqueId: 'test',
    refName: 't1',
    start: 1,
    end: 2,
  })
  const get = jest.spyOn(feature, 'get')

  expect(c.passes(feature)).toBe(true)
  expect(get).not.toHaveBeenCalled()
})

function feature(data: Record<string, unknown>) {
  return new SimpleFeature({
    uniqueId: 'f',
    refName: 't1',
    start: 0,
    end: 10,
    ...data,
  })
}

test('an expression entry holds on a truthy value, as a bare expression does', () => {
  const c = new SerializableFilterChain({
    filters: [{ field: "jexl:get(feature,'name')", equal: true }],
    jexl: createJexlInstance(),
  })
  expect(c.passes(feature({ name: 'BRCA1' }))).toBe(true)
  expect(c.passes(feature({}))).toBe(false)
})

test('a jexl: field is computed, then tested like a record field', () => {
  const c = new SerializableFilterChain({
    filters: [
      { field: 'jexl:feature.end - feature.start', gte: 5 },
      { field: 'score', lt: 3 },
    ],
    jexl: createJexlInstance(),
  })
  expect(c.passes(feature({ score: 1 }))).toBe(true)
  expect(c.passes(feature({ score: 4 }))).toBe(false)
  expect(c.passes(feature({ score: 1, end: 3 }))).toBe(false)
})

test('a dotted field walks into a structured field, unless one has the whole name', () => {
  const c = new SerializableFilterChain({
    filters: [{ field: 'INFO.SVTYPE', equal: 'BND' }],
    jexl: createJexlInstance(),
  })
  expect(c.passes(feature({ INFO: { SVTYPE: 'BND' } }))).toBe(true)
  expect(c.passes(feature({ INFO: { SVTYPE: 'DEL' } }))).toBe(false)
  expect(c.passes(feature({ 'INFO.SVTYPE': 'BND' }))).toBe(true)
  expect(
    c.passes(feature({ 'INFO.SVTYPE': 'BND', INFO: { SVTYPE: 'DEL' } })),
  ).toBe(true)
})

// A track drawn by marks filters in the worker's `filter` step; the
// breakpoint overlay fetches through this chain. Both must keep the same
// records: a dotted path walks into the record in both, and a list field
// (a VCF's FILTER, or AF with one value per ALT) is a set of members in both.
const listFeatures = () => [
  feature({
    uniqueId: 'a',
    INFO: { SVTYPE: 'BND' },
    FILTER: 'PASS',
    AF: [0.01, 0.9],
  }),
  feature({ uniqueId: 'b', INFO: { SVTYPE: 'DEL' }, FILTER: 'q10', AF: 0.2 }),
  feature({
    uniqueId: 'c',
    FILTER: ['LowQual', 'q10'],
    'a.b': 1,
    AF: [0.3, 0.6],
  }),
  feature({ uniqueId: 'd', a: { b: 1 }, FILTER: [], AF: [undefined] }),
]

function chainKeeps(predicates: FieldPredicate[]) {
  const jexl = createJexlInstance()
  const chain = new SerializableFilterChain({ filters: predicates, jexl })
  return listFeatures()
    .filter(f => chain.passes(f))
    .map(f => f.id())
}

function workerKeeps(predicates: FieldPredicate[]) {
  const table = runTransforms(
    listFeatures(),
    [{ type: 'filter', predicates }],
    createJexlInstance(),
  )
  return Array.from({ length: table.length }, (_, i) => table.row(i).id())
}

test.each<[string, FieldPredicate[], string[]]>([
  ['dotted path', [{ field: 'INFO.SVTYPE', equal: 'BND' }], ['a']],
  ['literal dotted name', [{ field: 'a.b', equal: 1 }], ['c', 'd']],
  ['list member', [{ field: 'FILTER', equal: 'q10' }], ['b', 'c']],
  ['list never joined', [{ field: 'FILTER', equal: 'LowQual,q10' }], []],
  [
    'list one of',
    [{ field: 'FILTER', oneOf: ['PASS', 'LowQual'] }],
    ['a', 'c'],
  ],
  ['list none of', [{ field: 'FILTER', noneOf: ['q10'] }], ['a', 'd']],
  ['missing', [{ field: 'FILTER', valid: false }], ['d']],
  ['present', [{ field: 'AF', valid: true }], ['a', 'b', 'c']],
  ['bounds in one entry', [{ field: 'AF', gte: 0.1, lte: 0.5 }], ['b', 'c']],
  [
    'bounds in two entries',
    [
      { field: 'AF', gte: 0.1 },
      { field: 'AF', lte: 0.5 },
    ],
    ['a', 'b', 'c'],
  ],
])('the chain keeps what the worker filter step keeps: %s', (_, p, kept) => {
  expect(chainKeeps(p)).toEqual(kept)
  expect(workerKeeps(p)).toEqual(kept)
})

// After a step the worker's rows are a derived table and a dotted predicate
// reads those rows, so a step that writes a name shadows the record's path
// through it. The chain reads raw features and no step runs in front of it, so
// the two answer alike wherever both run.
test('the worker reads a dotted field off the rows a step made', () => {
  const jexl = createJexlInstance()
  const features = [
    feature({ uniqueId: 'a', INFO: { SVTYPE: 'BND' } }),
    feature({ uniqueId: 'b', INFO: { SVTYPE: 'DEL' } }),
  ]
  const p = { field: 'INFO.SVTYPE', equal: 'BND' }
  const ids = (steps: Parameters<typeof runTransforms>[1]) => {
    const table = runTransforms(features, steps, jexl)
    return Array.from({ length: table.length }, (_, i) => table.row(i).id())
  }
  const chain = new SerializableFilterChain({ filters: [p], jexl })
  // with no step in front, the worker and the chain agree
  expect(ids([{ type: 'filter', predicates: [p] }])).toEqual(
    features.filter(f => chain.passes(f)).map(f => f.id()),
  )
  // a formula writing `INFO` shadows the record's `INFO.SVTYPE`, so nothing
  // passes: the rows the filter reads no longer carry that path
  expect(
    ids([
      { type: 'formula', expr: "jexl:'DEL'", as: 'INFO' },
      { type: 'filter', predicates: [p] },
    ]),
  ).toEqual([])
  // and a field the step wrote is read, which is the flatten and mate case
  expect(
    ids([
      { type: 'formula', expr: "jexl:'BND'", as: 'INFO.SVTYPE' },
      { type: 'filter', predicates: [p] },
    ]),
  ).toEqual(['a', 'b'])
  expect(
    ids([
      { type: 'formula', expr: 'jexl:feature.end - feature.start', as: 'len' },
      { type: 'filter', predicates: [{ field: 'len', gte: 10 }] },
    ]),
  ).toEqual(['a', 'b'])
})
