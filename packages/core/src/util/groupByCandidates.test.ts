import {
  mergeGroupByCandidates,
  summarizeGroupByCandidates,
} from './groupByCandidates.ts'
import { MAX_GROUPS } from './groupKeys.ts'
import SimpleFeature from './simpleFeature.ts'

let nextId = 0

function feat(attrs: Record<string, unknown>) {
  return new SimpleFeature({
    uniqueId: `f${nextId++}`,
    refName: 'ctgA',
    start: 0,
    end: 10,
    strand: 1,
    ...attrs,
  })
}

test('lists each attribute with its values in section order, skipping the structural fields', () => {
  const summary = summarizeGroupByCandidates([
    feat({ type: 'gene', biotype: 'protein_coding' }),
    feat({ type: 'gene', biotype: 'lncRNA' }),
    feat({ type: 'gene', biotype: 'protein_coding' }),
  ])
  expect(summary).toEqual([
    {
      field: 'biotype',
      values: ['lncRNA', 'protein_coding'],
      missing: false,
      overflow: false,
    },
    { field: 'type', values: ['gene'], missing: false, overflow: false },
  ])
})

test('a feature lacking the attribute, or carrying it empty, marks it missing', () => {
  const [biotype] = summarizeGroupByCandidates([
    feat({ biotype: 'protein_coding' }),
    feat({}),
    feat({ biotype: null }),
  ])
  expect(biotype).toEqual({
    field: 'biotype',
    values: ['protein_coding'],
    missing: true,
    overflow: false,
  })
})

test('a multi-valued attribute joins, as the facet stamps it', () => {
  const [ontology] = summarizeGroupByCandidates([
    feat({ ontology: ['GO:1', 'GO:2'] }),
  ])
  expect(ontology!.values).toEqual(['GO:1,GO:2'])
})

test('past MAX_GROUPS distinct values the field overflows and its values are dropped', () => {
  const [name] = summarizeGroupByCandidates(
    Array.from({ length: MAX_GROUPS + 1 }, (_, i) => feat({ name: `g${i}` })),
  )
  expect(name).toEqual({
    field: 'name',
    values: [],
    missing: false,
    overflow: true,
  })
})

test('exactly MAX_GROUPS values plus a missing section is over the cap too', () => {
  const [name] = summarizeGroupByCandidates([
    ...Array.from({ length: MAX_GROUPS }, (_, i) => feat({ name: `g${i}` })),
    feat({}),
  ])
  expect(name!.overflow).toBe(true)
  expect(name!.missing).toBe(true)
})

test("a structured field offers its members by the path the facet reads, never the record's own text", () => {
  expect(
    summarizeGroupByCandidates([
      feat({ INFO: { SVTYPE: ['DEL'] } }),
      feat({ INFO: { SVTYPE: ['INS'] } }),
    ]),
  ).toEqual([
    {
      field: 'INFO.SVTYPE',
      values: ['DEL', 'INS'],
      missing: false,
      overflow: false,
    },
  ])
})

describe('merging scans', () => {
  const merge = (...scans: ReturnType<typeof feat>[][]) =>
    mergeGroupByCandidates(scans.map(summarizeGroupByCandidates))

  test("a field takes both scans' values, and is missing where one lists it nowhere", () => {
    expect(
      merge(
        [feat({ biotype: 'lncRNA', type: 'gene' })],
        [feat({ biotype: 'coding' })],
      ),
    ).toEqual([
      {
        field: 'biotype',
        values: ['coding', 'lncRNA'],
        missing: false,
        overflow: false,
      },
      { field: 'type', values: ['gene'], missing: true, overflow: false },
    ])
  })

  test('a scan that found no features leaves nothing missing', () => {
    const one = [feat({ biotype: 'lncRNA' })]
    expect(merge(one, [])).toEqual(summarizeGroupByCandidates(one))
  })

  const values = (n: number, from = 0) =>
    Array.from({ length: n }, (_, i) => feat({ id2: `v${from + i}` }))

  test('a field missing in one scan, or past the cap in one, is so in both', () => {
    const [missing] = merge(
      [feat({ id2: 'a' }), feat({ type: 'b' })],
      values(1),
    )
    expect(missing).toMatchObject({ field: 'id2', missing: true })
    expect(merge(values(MAX_GROUPS + 1), values(1, 1000))).toEqual([
      { field: 'id2', values: [], missing: false, overflow: true },
    ])
  })

  test('scans under the cap apart can pass it together, the no-value section counted', () => {
    expect(merge(values(MAX_GROUPS - 1), values(2, 1000))).toEqual([
      { field: 'id2', values: [], missing: false, overflow: true },
    ])
    const [id2] = merge(values(MAX_GROUPS), [feat({ type: 'b' })])
    expect(id2).toEqual({
      field: 'id2',
      values: [],
      missing: true,
      overflow: true,
    })
  })
})
