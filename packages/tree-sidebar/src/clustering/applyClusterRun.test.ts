import { amendStep } from '@jbrowse/core/util/TimeTraveller'

import { applyClusterRun, clusteredCladeLayout } from './applyClusterRun.ts'

jest.mock('@jbrowse/core/util/TimeTraveller', () => ({
  amendStep: jest.fn((_node: unknown, write: () => void) => {
    write()
  }),
}))

const row = (name: string) => ({ name })

test('lands the layout from the row lists the run started with', async () => {
  const a = row('a')
  const b = row('b')
  const c = row('c')
  const model = {
    arrangedRows: [a, b, c],
    rowSort: [] as string[],
    rowAlias: undefined,
    setRowOrder: jest.fn(),
  }
  await applyClusterRun({
    model,
    rows: [a, b],
    provenance: { regions: [], settings: [] },
    matrix: async () => {
      model.arrangedRows = [a, b]
      return { order: [1, 0], tree: '(b,a);' }
    },
  })
  expect(model.setRowOrder).toHaveBeenCalledWith([b, a, c], {
    tree: '(b,a);',
    provenance: { regions: [], settings: [] },
  })
})

// undo takes back a run from the dialog, and one the session declared with the
// step that declared it
test.each([
  [true, 1],
  [undefined, 0],
])(
  'a run declared %s joins the step before it %i times',
  async (declared, n) => {
    jest.mocked(amendStep).mockClear()
    const rows = [row('a'), row('b')]
    const model = {
      arrangedRows: rows,
      rowSort: [],
      rowAlias: undefined,
      setRowOrder: jest.fn(),
    }
    await applyClusterRun({
      model,
      rows,
      declared,
      provenance: { regions: [], settings: [] },
      matrix: async () => ({ order: [1, 0] }),
    })
    expect(model.setRowOrder).toHaveBeenCalledTimes(1)
    expect(amendStep).toHaveBeenCalledTimes(n)
  },
)

// A run on a domain-seeded track composes with the seed instead of overwriting
// it: the dendrogram turns towards the declared order and the layout follows
// its leaves, so both the tree and the seed survive the run.
test('rotates the run towards the config domain', async () => {
  const a = row('a')
  const b = row('b')
  const c = row('c')
  const model = {
    arrangedRows: [a, b, c],
    rowSort: ['c'],
    rowAlias: undefined,
    setRowOrder: jest.fn(),
  }
  await applyClusterRun({
    model,
    rows: [a, b, c],
    provenance: { regions: [], settings: [] },
    matrix: async () => ({
      order: [0, 1, 2],
      tree: '((a:1,b:1):1,c:2);',
    }),
  })
  const [rows, run] = model.setRowOrder.mock.calls[0]!
  expect(rows).toEqual([c, a, b])
  expect(run.tree).toBe('(c:2,(a:1,b:1):1);')
})

// a sort in sample names matched no haplotype leaf, so the run lost it
test('rotates a run over haplotype rows towards a sort written in samples', async () => {
  const rows = ['S0 HP1', 'S0 HP2', 'S1 HP1', 'S1 HP2'].map(row)
  const model = {
    arrangedRows: rows,
    rowSort: ['S1', 'S0'],
    rowAlias: (name: string) => name.split(' ')[0],
    setRowOrder: jest.fn(),
  }
  await applyClusterRun({
    model,
    rows,
    provenance: { regions: [], settings: [] },
    matrix: async () => ({
      order: [0, 1, 2, 3],
      tree: '((S0 HP1:1,S0 HP2:1):1,(S1 HP1:1,S1 HP2:1):1);',
    }),
  })
  expect(
    model.setRowOrder.mock.calls[0]![0].map((r: { name: string }) => r.name),
  ).toEqual(['S1 HP1', 'S1 HP2', 'S0 HP1', 'S0 HP2'])
})

test('clusteredCladeLayout reorders the rows it indexes', () => {
  const base = [
    { name: 'A', color: 'red' },
    { name: 'B', color: 'green' },
    { name: 'C', color: 'blue' },
  ]
  const result = clusteredCladeLayout({
    rows: base,
    arrangedRows: base,
    order: [2, 0, 1],
  })
  expect(result.map(r => r.name)).toEqual(['C', 'A', 'B'])
  expect(result[0]).toBe(base[2])
})

// The four displays' one commit path. A run under a focus clusters the clade, so
// the order covers only those rows -- the rest are the user's record of where
// they sit and what they were named, and dropping them would erase that the
// moment the focus cleared.
test('clusteredCladeLayout re-appends the rows the filter is hiding', () => {
  const arrangedRows = [
    { name: 'A' },
    { name: 'B', color: 'yellow' },
    { name: 'C' },
    { name: 'D' },
  ]
  const result = clusteredCladeLayout({
    rows: [{ name: 'A' }, { name: 'C' }],
    arrangedRows,
    order: [1, 0],
  })

  expect(result.map(r => r.name)).toEqual(['C', 'A', 'B', 'D'])
  expect(result[2]).toEqual({ name: 'B', color: 'yellow' })
})

test('clusteredCladeLayout rejects an order that misses a clustered row', () => {
  expect(() =>
    clusteredCladeLayout({
      rows: abc,
      arrangedRows: abc,
      order: [0, 1],
    }),
  ).toThrow('2 entries naming 2 of 3 rows')
})

const abc = [{ name: 'A' }, { name: 'B' }, { name: 'C' }]

test.each([
  ['out of range', [0, 1, 3]],
  ['repeated', [0, 1, 1]],
  ['one too many', [0, 1, 2, 2]],
  ['not a number', [0, Number.NaN, 2]],
])('clusteredCladeLayout rejects an entry %s', (_, order) => {
  expect(() =>
    clusteredCladeLayout({ rows: abc, arrangedRows: abc, order }),
  ).toThrow('Invalid clustering order')
})
