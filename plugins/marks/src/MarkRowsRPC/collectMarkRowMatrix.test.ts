import PluginManager from '@jbrowse/core/PluginManager'
import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import { asTable } from '@jbrowse/core/util/featureTable'
import * as transforms from '@jbrowse/core/util/featureTransforms'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'
import { SCALE_TYPE_LOG } from '@jbrowse/wiggle-core/normalize'

import { clusterMarkRows } from './clusterMarkRows.ts'
import { collectMarkRowMatrix } from './collectMarkRowMatrix.ts'

import type { MarkRowMatrixArgs } from './rpcTypes.ts'
import type { Region } from '@jbrowse/core/util'

jest.mock('@jbrowse/core/data_adapters/getFeatureAdapter')

const pluginManager = new PluginManager()
const N = Number.NaN

function region(start: number, end: number, refName = 'ctgA'): Region {
  return { refName, start, end, assemblyName: 'volvox' }
}

function feats(
  records: ({ source: string; start: number; end: number } & Record<
    string,
    unknown
  >)[],
) {
  return records.map(
    (data, i) =>
      new SimpleFeature({ uniqueId: `f${i}`, refName: 'ctgA', ...data }),
  )
}

function stubAdapter(byRegion: SimpleFeature[][]) {
  const getFeatureTable = jest.fn((_region: Region, _opts: unknown) =>
    Promise.resolve(asTable(byRegion.shift() ?? [])),
  )
  jest
    .mocked(getFeatureAdapterOrThrow)
    .mockResolvedValue({ getFeatureTable } as never)
  return getFeatureTable
}

function args(over: Partial<MarkRowMatrixArgs>) {
  return {
    sessionId: 'test',
    adapterConfig: { type: 'BedAdapter' },
    regions: [region(0, 10)],
    rows: ['a', 'b', 'c'],
    transform: [],
    facet: { field: 'source' },
    bpPerPx: 2.5,
    layer: { encoding: { y: 'score' }, lanes: [] },
    compare: 'y' as const,
    emptyColumnIsZero: false,
    ...over,
  }
}

async function matrix(over: Partial<MarkRowMatrixArgs>) {
  const rows = await collectMarkRowMatrix({ pluginManager, args: args(over) })
  return Object.fromEntries([...rows].map(([name, row]) => [name, [...row]]))
}

test('each row averages the instances split into it, over the columns each covers', async () => {
  const getFeatureTable = stubAdapter([
    feats([
      { source: 'a', start: 0, end: 10, score: 2 },
      { source: 'a', start: 0, end: 5, score: 4 },
      { source: 'b', start: 4, end: 6, score: 1 },
      { source: 'nobody', start: 0, end: 10, score: 9 },
    ]),
  ])
  expect(await matrix({})).toEqual({
    a: [3, 3, 2, 2],
    b: [N, 1, N, N],
    c: [N, N, N, N],
  })
  expect(getFeatureTable).toHaveBeenCalledWith(
    region(0, 10),
    expect.objectContaining({ bpPerPx: 2.5 }),
  )
})

test('the rows keep the order asked, and each region takes its own columns', async () => {
  stubAdapter([
    feats([{ source: 'z', start: 0, end: 5, score: 1 }]),
    feats([{ source: 'a', start: 105, end: 110, score: 5 }]),
  ])
  const rows = await collectMarkRowMatrix({
    pluginManager,
    args: args({
      rows: ['z', 'a'],
      regions: [region(0, 10), region(100, 110, 'ctgB')],
      bpPerPx: 5,
    }),
  })
  expect([...rows.keys()]).toEqual(['z', 'a'])
  expect([...rows.get('z')!]).toEqual([1, N, N, N])
  expect([...rows.get('a')!]).toEqual([N, N, N, 5])
})

test("the layer's own steps run over each row's features alone", async () => {
  stubAdapter([
    feats([
      { source: 'a', start: 0, end: 1, score: 1 },
      { source: 'a', start: 1, end: 2, score: 1 },
      { source: 'b', start: 0, end: 1, score: 1 },
    ]),
  ])
  expect(
    await matrix({
      rows: ['a', 'b'],
      bpPerPx: 10,
      layer: {
        encoding: { y: 'count' },
        lanes: [],
        transform: [{ type: 'aggregate', ops: [{ op: 'count', as: 'count' }] }],
      },
    }),
  ).toEqual({ a: [2], b: [1] })
})

test('an empty column holds 0 where the display says so', async () => {
  const peak = { start: 0, end: 10, signal: 9 }
  stubAdapter([
    feats([
      { source: 'a', ...peak },
      { source: 'b', ...peak },
      { source: 'c', start: 40, end: 50, signal: 9 },
    ]),
  ])
  expect(
    await matrix({
      regions: [region(0, 50)],
      bpPerPx: 10,
      layer: {
        encoding: { color: { field: 'signal', scale: 'linear' } },
        lanes: [],
      },
      compare: 'colorValue',
      emptyColumnIsZero: true,
    }),
  ).toEqual({
    a: [9, 0, 0, 0, 0],
    b: [9, 0, 0, 0, 0],
    c: [0, 0, 0, 0, 9],
  })
})

test('a sparse row clusters by what it measured, not by its gaps', async () => {
  const calls = (source: string, starts: number[], score: number) =>
    starts.map(start => ({ source, start, end: start + 1, score }))
  const cpgs = [0, 10, 20, 30, 40]
  stubAdapter([
    feats([
      ...calls('high', cpgs, 0.9),
      ...calls('sparse', [0, 10], 0.9),
      ...calls('low', cpgs, 0.1),
    ]),
  ])
  const { tree } = await clusterMarkRows({
    pluginManager,
    args: args({
      regions: [region(0, 50)],
      rows: ['high', 'sparse', 'low'],
      bpPerPx: 10,
    }),
  })
  expect(tree).toMatch(/\((high|sparse):[\d.]+,(high|sparse):[\d.]+\)/)
})

test('each value sits where a log axis draws it', async () => {
  stubAdapter([
    feats([
      { source: 'a', start: 0, end: 5, score: 10 },
      { source: 'a', start: 5, end: 10, score: 100 },
    ]),
  ])
  expect(
    await matrix({
      rows: ['a'],
      bpPerPx: 5,
      scale: {
        scaleType: SCALE_TYPE_LOG,
        domain: [1, 100],
        symlogConstant: 1,
      },
    }),
  ).toEqual({ a: [0.5, 1] })
})

// A bedMethyl's CpGs are 1 bp, far narrower than a column at any window worth
// clustering, so a row that kept only instances covering a column's midpoint
// was all zeros.
test('1 bp calls cluster on their values in a window of wide columns', async () => {
  const calls = (source: string, level: (pos: number) => number) =>
    Array.from({ length: 200 }, (_, i) => {
      const start = i * 500 + 17
      return { source, start, end: start + 1, score: level(start) }
    })
  const early = (pos: number) => (pos < 50_000 ? 90 : 10)
  const late = (pos: number) => (pos < 50_000 ? 10 : 90)
  const window = {
    regions: [region(0, 100_000)],
    rows: ['early1', 'late1', 'early2', 'late2'],
    bpPerPx: 100,
  }
  stubAdapter([
    feats([
      ...calls('early1', early),
      ...calls('late1', late),
      ...calls('early2', pos => early(pos) - 5),
      ...calls('late2', pos => late(pos) + 5),
    ]),
  ])
  const rows = await matrix(window)
  expect(rows.early1!.filter(v => !Number.isNaN(v))).toHaveLength(200)
  expect(rows.early1![0]).toBe(90)
  expect(rows.late2!.at(-5)).toBe(95)

  stubAdapter([
    feats([
      ...calls('early1', early),
      ...calls('late1', late),
      ...calls('early2', pos => early(pos) - 5),
      ...calls('late2', pos => late(pos) + 5),
    ]),
  ])
  const { order } = await clusterMarkRows({ pluginManager, args: args(window) })
  const leaves = order.map(i => window.rows[i])
  expect(Math.abs(leaves.indexOf('early1') - leaves.indexOf('early2'))).toBe(1)
  expect(Math.abs(leaves.indexOf('late1') - leaves.indexOf('late2'))).toBe(1)
})

test("a feature far longer than the region bins only within the region's columns", async () => {
  stubAdapter([feats([{ source: 'a', start: 0, end: 100_000 }])])
  const layered = jest.spyOn(transforms, 'layerTables')
  const rows = await matrix({
    rows: ['a'],
    layer: {
      encoding: { y: 'count' },
      lanes: [],
      transform: [
        { type: 'bin', step: 1, fields: ['start', 'end'] },
        {
          type: 'aggregate',
          groupby: ['start', 'end'],
          ops: [{ op: 'count' }],
        },
      ],
    },
  })
  expect(layered.mock.results[0]!.value.layers[0]!.table.length).toBe(10)
  layered.mockRestore()
  expect(rows).toEqual({ a: [1, 1, 1, 1] })
})

// A display whose adapter joins a second file under a fetch option draws
// features the matrix would otherwise read without the joined fields.
test("each region's fetch carries the adapter options the display resolved for it", async () => {
  const getFeatureTable = stubAdapter([[], []])
  await matrix({
    regions: [region(0, 10), region(100, 110, 'ctgB')],
    regionOpts: [{ ld: { start: 5, refName: 'A' } }, undefined],
  })
  expect(getFeatureTable.mock.calls.map(([, opts]) => opts)).toEqual([
    expect.objectContaining({ ld: { start: 5, refName: 'A' }, bpPerPx: 2.5 }),
    expect.not.objectContaining({ ld: expect.anything() }),
  ])
})

test('a span marks presence over the columns it covers', async () => {
  stubAdapter([
    feats([
      { source: 'a', start: 0, end: 5 },
      { source: 'b', start: 5, end: 10 },
    ]),
  ])
  expect(
    await matrix({
      rows: ['a', 'b'],
      layer: { encoding: {}, lanes: [] },
      compare: 'presence',
    }),
  ).toEqual({ a: [1, 1, 0, 0], b: [0, 0, 1, 1] })
})

test("a span's color categories one-hot across regions by value, with a gap channel", async () => {
  stubAdapter([
    feats([
      { source: 'a', start: 0, end: 5, state: 'TssA' },
      { source: 'b', start: 0, end: 10, state: 'Quies' },
    ]),
    feats([{ source: 'a', start: 100, end: 105, state: 'Quies' }]),
  ])
  const rows = await matrix({
    rows: ['a', 'b'],
    regions: [region(0, 10), region(100, 110, 'ctgB')],
    bpPerPx: 5,
    layer: {
      encoding: { color: { field: 'state', scale: 'ordinal' } },
      lanes: [],
    },
    compare: 'colorKey',
  })
  // channels: Quies, TssA (the first region's entries in order), then gap
  expect(rows).toEqual({
    a: [0, 1, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1],
    b: [1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1],
  })
})

test("a span's own BED colors cluster as categories", async () => {
  stubAdapter([
    feats([
      { source: 'a', start: 0, end: 10, itemRgb: '255,0,0' },
      { source: 'b', start: 0, end: 10, itemRgb: '255,0,0' },
      { source: 'c', start: 0, end: 10, itemRgb: '0,0,255' },
    ]),
  ])
  const rows = await matrix({
    bpPerPx: 10,
    layer: { encoding: { color: { scale: 'identity' } }, lanes: [] },
    compare: 'colorKey',
  })
  expect(rows.a).toEqual(rows.b)
  expect(rows.a).not.toEqual(rows.c)
})

test("a span's ramped numbers average into the columns, a missing value skipped", async () => {
  stubAdapter([
    feats([
      { source: 'a', start: 0, end: 10, depth: 4 },
      { source: 'a', start: 0, end: 5, depth: 2 },
      { source: 'b', start: 0, end: 10 },
    ]),
  ])
  expect(
    await matrix({
      rows: ['a', 'b'],
      bpPerPx: 5,
      layer: {
        encoding: { color: { field: 'depth', scale: 'threshold' } },
        lanes: [],
      },
      compare: 'colorValue',
    }),
  ).toEqual({ a: [3, 4], b: [N, N] })
})

test('where two spans in one row meet, the later one takes the column', async () => {
  stubAdapter([
    feats([
      { source: 'a', start: 0, end: 10, state: 'Quies' },
      { source: 'a', start: 5, end: 10, state: 'TssA' },
      { source: 'b', start: 0, end: 10, state: 'TssA' },
      { source: 'b', start: 5, end: 10, state: 'Quies' },
    ]),
  ])
  const rows = await matrix({
    rows: ['a', 'b'],
    bpPerPx: 5,
    layer: {
      encoding: { color: { field: 'state', scale: 'ordinal' } },
      lanes: [],
    },
    compare: 'colorKey',
  })
  // channels: Quies, TssA, then gap
  expect(rows).toEqual({
    a: [1, 0, 0, 0, 1, 0],
    b: [0, 1, 0, 1, 0, 0],
  })
})

const TWO_STATES = [
  { source: 'a', start: 0, end: 10, state: 'TssA', score: 5 },
  { source: 'a', start: 5, end: 10, state: 'Quies', score: 1 },
  { source: 'b', start: 0, end: 5, state: 'Quies', score: 1 },
].map(f => ({ ...f, itemRgb: f.state === 'Quies' ? '0,0,255' : '255,0,0' }))

test.each([
  ['a category', { field: 'state', scale: 'ordinal' as const }, 'Quies'],
  [
    'a jexl category',
    { field: "jexl:get(feature,'state')", scale: 'ordinal' as const },
    'Quies',
  ],
  ["a file's own color", { scale: 'identity' as const }, 0xffff0000],
])(
  '%s its key hides leaves the matrix, channel and all',
  async (_, color, hidden) => {
    stubAdapter([feats(TWO_STATES)])
    expect(
      await matrix({
        rows: ['a', 'b'],
        bpPerPx: 5,
        layer: { encoding: { color }, lanes: [] },
        compare: 'colorKey',
        hidden: [hidden],
      }),
    ).toEqual({ a: [1, 0, 1, 0], b: [0, 1, 0, 1] })
  },
)

test('a bar in a hidden category adds nothing to its row', async () => {
  stubAdapter([feats(TWO_STATES)])
  expect(
    await matrix({
      rows: ['a', 'b'],
      bpPerPx: 5,
      layer: {
        encoding: { y: 'score', color: { field: 'state', scale: 'ordinal' } },
        lanes: [],
      },
      hidden: ['Quies'],
    }),
  ).toEqual({ a: [5, 5], b: [N, N] })
})
