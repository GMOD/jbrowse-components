import * as kernel from './binnedAggregate.ts'
import { valueAt } from './featureTable.ts'
import { facetLayers, layerTables, runTransforms } from './featureTransforms.ts'
import SimpleFeature from './simpleFeature.ts'

import type { FeatureTable } from './featureTable.ts'
import type {
  AggregateStep,
  BinStep,
  TransformStep,
} from './markEncodingTypes.ts'
import type { BinClip } from './stepTables.ts'

function feature(
  start: number,
  end: number,
  rest: Record<string, unknown> = {},
) {
  return new SimpleFeature({
    uniqueId: `${start}-${end}`,
    refName: 'ctgA',
    start,
    end,
    ...rest,
  })
}

function rows(table: FeatureTable, ...fields: string[]) {
  return Array.from({ length: table.length }, (_, i) =>
    fields.map(field => table.row(i).get(field)),
  )
}

const INTERVAL_BIN: BinStep = {
  type: 'bin',
  step: 10,
  fields: ['start', 'end'],
}

test('a bin over fields cuts each interval at the bin edges, one piece per bin it overlaps', () => {
  const out = runTransforms(
    [
      feature(5, 27, { score: 2 }),
      feature(30, 30, { score: 4 }),
      feature(40, 45),
    ],
    [INTERVAL_BIN],
  )
  expect(
    runTransforms(
      [feature(0, 5, { to: 'x' }), feature(8, 9, { to: 3 })],
      [{ type: 'bin', step: 10, fields: ['start', 'to'] }],
    ).length,
  ).toBe(0)
  expect(rows(out, 'start', 'end', 'overlap', 'score')).toEqual([
    [0, 10, 5, 2],
    [10, 20, 10, 2],
    [20, 30, 7, 2],
    [30, 40, 0, 4],
    [40, 50, 5, undefined],
  ])
  expect(out.row(1).id()).toBe('5-27')
  expect(out.row(1).toJSON()).toMatchObject({
    uniqueId: '5-27',
    start: 10,
    end: 20,
    overlap: 10,
    score: 2,
  })
})

test('a piece stands where its feature stands: `as` renames the edges, and its parent is its feature’s', () => {
  const block = feature(0, 20, {
    alignments: { a: { seq: 'x' } },
  })
  const out = runTransforms(
    [block],
    [
      { type: 'flatten', field: 'alignments', key: 'species' },
      { type: 'bin', step: 10, fields: ['start', 'end'], as: ['lo', 'hi'] },
    ],
  )
  expect(rows(out, 'start', 'end', 'lo', 'hi', 'overlap', 'species')).toEqual([
    [0, 20, 0, 10, 10, 'a'],
    [0, 20, 10, 20, 10, 'a'],
  ])
  expect(out.row(0).parent?.()?.id()).toBe(block.id())
})

test('a weight makes a count its sum, a sum of products and a mean over it, and moves no min or max', () => {
  const out = runTransforms(
    [
      feature(0, 1, { v: 1, w: 3 }),
      feature(1, 2, { v: 5, w: 1 }),
      feature(2, 3, { v: 100, w: 'x' }),
      feature(3, 4, { v: 'x', w: 7 }),
    ],
    [
      {
        type: 'aggregate',
        ops: [
          { op: 'count', weight: 'w', as: 'n' },
          { op: 'sum', field: 'v', weight: 'w', as: 'sum' },
          { op: 'mean', field: 'v', weight: 'w', as: 'mean' },
          { op: 'mean', field: 'v', as: 'plain' },
          { op: 'min', field: 'v', weight: 'w', as: 'min' },
          { op: 'max', field: 'v', weight: 'w', as: 'max' },
        ],
      },
    ],
  )
  expect(rows(out, 'n', 'sum', 'mean', 'plain', 'min', 'max')).toEqual([
    [11, 8, 2, 106 / 3, 1, 100],
  ])
})

test('an interval bin and a mean weighted by overlap answer the mean per base', () => {
  const out = runTransforms(
    [feature(0, 15, { match: 1 }), feature(15, 20, { match: 0 })],
    [
      INTERVAL_BIN,
      {
        type: 'aggregate',
        groupby: ['start', 'end'],
        ops: [{ op: 'mean', field: 'match', weight: 'overlap', as: 'id' }],
      },
    ],
  )
  expect(rows(out, 'start', 'end', 'id')).toEqual([
    [0, 10, 1],
    [10, 20, 0.5],
  ])
})

// A deterministic LCG, its high bits taken, so a fixture is the same every
// run.
function random(seed: number) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

function intervals(count: number, seed: number) {
  const next = random(seed)
  return Array.from({ length: count }, (_, i) => {
    const from = Math.floor(next() * 400)
    const roll = next()
    const to =
      roll < 0.1
        ? from
        : roll < 0.13
          ? 'none'
          : roll < 0.15
            ? from - 3
            : from + Math.floor(next() * 60)
    return new SimpleFeature({
      uniqueId: `f${i}`,
      refName: 'ctgA',
      start: from,
      end: from + 1,
      from,
      to,
      species: ['a', 'b', 'c'][Math.floor(next() * 3)],
      v: next() < 0.1 ? 'x' : Math.round(next() * 1000) / 7,
      w: next() < 0.1 ? undefined : Math.round(next() * 50) / 3,
    })
  })
}

const OPS: AggregateStep['ops'] = [
  { op: 'count' },
  { op: 'count', weight: 'overlap', as: 'bases' },
  { op: 'count', weight: 'w', as: 'wn' },
  { op: 'sum', field: 'v', weight: 'overlap', as: 'sum' },
  { op: 'mean', field: 'v', weight: 'overlap', as: 'mean' },
  { op: 'mean', field: 'v', weight: 'w', as: 'meanW' },
  { op: 'mean', field: 'overlap', as: 'meanOverlap' },
  { op: 'mean', field: 'v' },
  { op: 'min', field: 'v', weight: 'overlap' },
  { op: 'max', field: 'start', as: 'top' },
]

function declarations(): [BinStep, AggregateStep][] {
  return [
    [
      { type: 'bin', step: 10, fields: ['from', 'to'] },
      { type: 'aggregate', groupby: ['start', 'end'], ops: OPS },
    ],
    [
      { type: 'bin', step: 2.5, fields: ['from', 'to'] },
      { type: 'aggregate', groupby: ['end', 'start'], ops: OPS },
    ],
    [
      { type: 'bin', step: 64, fields: ['from', 'to'], as: ['lo', 'hi'] },
      { type: 'aggregate', groupby: ['lo', 'hi'], ops: OPS },
    ],
  ]
}

function answers(table: FeatureTable, fields: readonly string[]) {
  return Array.from({ length: table.length }, (_, i) => {
    const row = table.row(i)
    return {
      id: row.id(),
      json: row.toJSON(),
      values: fields.map(field => valueAt(table.column(field), i)),
    }
  })
}

const FIELDS = [
  'refName',
  'start',
  'end',
  'lo',
  'hi',
  'count',
  'bases',
  'wn',
  'sum',
  'mean',
  'meanW',
  'meanOverlap',
  'mean_v',
  'min_v',
  'top',
]

// The two steps run as one kernel only where they stand together in one
// list; run apart, each is its own step. Each must answer the other's rows,
// ids, hover and order, to the bit.
test('an interval bin fused with its aggregate answers what the two steps answer apart', () => {
  const input = intervals(3000, 7)
  const kernelRuns = jest.spyOn(kernel, 'binnedAggregate')
  for (const [binStep, agg] of declarations()) {
    expect(kernel.fusesBinAggregate(binStep, agg)).toBe(true)
    kernelRuns.mockClear()
    const fused = runTransforms(input, [binStep, agg])
    expect(kernelRuns).toHaveBeenCalledTimes(1)
    expect(kernelRuns.mock.results[0]!.value).toBeDefined()
    const apart = runTransforms(runTransforms(input, [binStep]), [agg])
    expect(kernelRuns).toHaveBeenCalledTimes(1)
    expect(fused.length).toBeGreaterThan(5)
    expect(answers(fused, FIELDS)).toEqual(answers(apart, FIELDS))
  }

  // A clip drops the bins wholly outside the fetched region and keeps its
  // partial edge bins: every bin it keeps answers what the steps apart answer
  // for it.
  const spans = input.flatMap(f => {
    const from = f.get('from')
    const to = f.get('to')
    return typeof from === 'number' && typeof to === 'number' && to >= from
      ? [new SimpleFeature({ ...f.toJSON(), start: from, end: to })]
      : []
  })
  const clip = { refName: 'ctgA', start: 100, end: 300 }
  const unnumbered = (table: FeatureTable) =>
    answers(table, FIELDS).map(({ json: { uniqueId, ...json }, values }) => ({
      json,
      values,
    }))
  for (const [binStep, agg] of declarations()) {
    const own: BinStep = {
      type: 'bin',
      step: binStep.step,
      as: binStep.as,
      fields: ['start', 'end'],
    }
    const [lo, hi] = own.as ?? ['start', 'end']
    kernelRuns.mockClear()
    const fused = layerTables(spans, {
      layers: [{ transform: [own, agg] }],
      clip,
    }).layers[0]!.table
    expect(kernelRuns.mock.results[0]!.value).toBeDefined()
    const apart = runTransforms(runTransforms(spans, [own]), [agg])
    const inRegion = unnumbered(apart).filter(
      ({ json }) =>
        Number(json[lo]) < clip.end && Number(json[hi]) > clip.start,
    )
    expect(inRegion.length).toBeLessThan(apart.length)
    expect(unnumbered(fused)).toEqual(inRegion)
  }
  kernelRuns.mockRestore()
})

test('under a facet the fused kernel groups within each section, in section order', () => {
  const input = intervals(3000, 11)
  const kernelRuns = jest.spyOn(kernel, 'binnedAggregate')
  for (const [binStep, agg] of declarations()) {
    kernelRuns.mockClear()
    const fused = facetLayers(input, { field: 'species' }, [
      { transform: [binStep, agg] },
    ])
    const apart = facetLayers(
      input,
      { field: 'species', transform: [binStep] },
      [{ transform: [agg] }],
    )
    expect(kernelRuns).toHaveBeenCalledTimes(1)
    expect(kernelRuns.mock.results[0]!.value).toBeDefined()
    expect(fused.sections).toEqual(apart.sections)
    const [f] = fused.layers
    const [a] = apart.layers
    expect([...f!.rows]).toEqual([...a!.rows])
    expect(answers(f!.table, FIELDS)).toEqual(answers(a!.table, FIELDS))
  }
  kernelRuns.mockRestore()
})

test('the display’s own steps split under a facet as they do unfused, an interval bin writing overlap', () => {
  const input = intervals(500, 3)
  const [binStep, agg] = declarations()[0]!
  const transform: TransformStep[] = [binStep]
  const facet = { field: 'species' }
  const early = layerTables(input, {
    transform,
    facet,
    layers: [{ transform: [agg] }],
  })
  const late = facetLayers(runTransforms(input, transform), facet, [
    { transform: [agg] },
  ])
  expect(answers(early.layers[0]!.table, FIELDS)).toEqual(
    answers(late.layers[0]!.table, FIELDS),
  )
})

test('rows spread too thinly for a dense bin index still answer the two steps’ rows', () => {
  const input = [
    feature(0, 3, { v: 1 }),
    feature(5_000_000, 5_000_004, { v: 3 }),
    feature(1, 2, { v: 2 }),
  ]
  const binStep: BinStep = { type: 'bin', step: 1, fields: ['start', 'end'] }
  const agg: AggregateStep = {
    type: 'aggregate',
    groupby: ['start', 'end'],
    ops: [{ op: 'mean', field: 'v', weight: 'overlap' }],
  }
  const kernelRuns = jest.spyOn(kernel, 'binnedAggregate')
  const fused = runTransforms(input, [binStep, agg])
  expect(kernelRuns).toHaveBeenCalledTimes(1)
  expect(kernelRuns.mock.results[0]!.value).toBeUndefined()
  kernelRuns.mockRestore()
  const apart = runTransforms(runTransforms(input, [binStep]), [agg])
  expect(answers(fused, ['start', 'mean_v'])).toEqual(
    answers(apart, ['start', 'mean_v']),
  )
  expect(rows(fused, 'start', 'mean_v')).toEqual([
    [0, 1],
    [1, 1.5],
    [2, 1],
    [5_000_000, 3],
    [5_000_001, 3],
    [5_000_002, 3],
    [5_000_003, 3],
  ])
})

test('the kernel fuses only a groupby of the bin’s two edges over plain fields', () => {
  const agg = (
    groupby: string[],
    ops: AggregateStep['ops'] = [{ op: 'count' }],
  ) => ({ type: 'aggregate', groupby, ops }) as AggregateStep
  expect(
    kernel.fusesBinAggregate({ type: 'bin', step: 10 }, agg(['start', 'end'])),
  ).toBe(false)
  expect(kernel.fusesBinAggregate(INTERVAL_BIN, agg(['start']))).toBe(false)
  expect(
    kernel.fusesBinAggregate(INTERVAL_BIN, agg(['start', 'species'])),
  ).toBe(false)
  expect(
    kernel.fusesBinAggregate(
      INTERVAL_BIN,
      agg(['start', 'end'], [{ op: 'mean', field: 'INFO.DP' }]),
    ),
  ).toBe(false)
})

const COUNT: AggregateStep = {
  type: 'aggregate',
  groupby: ['start', 'end'],
  ops: [{ op: 'count' }, { op: 'count', weight: 'overlap', as: 'bases' }],
}

test('a clip keeps a long feature’s fused bins to the fetched region’s', () => {
  const input = [feature(1_000_000, 3_200_000, { species: 'a' })]
  const binStep: BinStep = { type: 'bin', step: 5, fields: ['start', 'end'] }
  const clip = { refName: 'ctgA', start: 1_500_000, end: 1_504_000 }
  const kernelRuns = jest.spyOn(kernel, 'binnedAggregate')
  const [layer] = layerTables(input, {
    layers: [{ transform: [binStep, COUNT] }],
    clip,
  }).layers
  const faceted = layerTables(input, {
    facet: { field: 'species' },
    layers: [{ transform: [binStep, COUNT] }],
    clip,
  }).layers[0]!
  expect(kernelRuns).toHaveBeenCalledTimes(2)
  expect(kernelRuns.mock.results.every(r => r.value !== undefined)).toBe(true)
  kernelRuns.mockRestore()
  const binned = rows(layer!.table, 'start', 'end', 'count', 'bases')
  expect(binned).toHaveLength(800)
  expect(binned[0]).toEqual([1_500_000, 1_500_005, 1, 5])
  expect(binned.at(-1)).toEqual([1_503_995, 1_504_000, 1, 5])
  expect(rows(faceted.table, 'start', 'end', 'count', 'bases')).toEqual(binned)
})

test('a clipped kernel and the steps it hands back when bins spread thinly answer alike', () => {
  const input = [
    feature(0, 3, { v: 1 }),
    feature(95, 50_000, { v: 3 }),
    feature(101, 102, { v: 2 }),
    feature(203, 300, { v: 4 }),
  ]
  const binStep: BinStep = { type: 'bin', step: 1, fields: ['start', 'end'] }
  const agg: AggregateStep = {
    type: 'aggregate',
    groupby: ['start', 'end'],
    ops: [{ op: 'mean', field: 'v', weight: 'overlap' }, { op: 'count' }],
  }
  const request = {
    layers: [{ transform: [binStep, agg] }],
    clip: { refName: 'ctgA', start: 100, end: 205 },
  }
  const kernelRuns = jest.spyOn(kernel, 'binnedAggregate')
  const fused = layerTables(input, request).layers[0]!.table
  expect(kernelRuns.mock.results[0]!.value).toBeDefined()
  kernelRuns.mockReturnValue(undefined)
  const handedBack = layerTables(input, request).layers[0]!.table
  expect(kernelRuns).toHaveBeenCalledTimes(2)
  kernelRuns.mockRestore()
  const fields = ['start', 'end', 'mean_v', 'count']
  expect(answers(handedBack, fields)).toEqual(answers(fused, fields))
  expect(fused.length).toBe(105)
  expect(rows(fused, 'start', 'mean_v', 'count').slice(0, 3)).toEqual([
    [100, 3, 1],
    [101, 2.5, 2],
    [102, 3, 1],
  ])
})

test('a row on another reference is not clipped', () => {
  const input = [feature(0, 1000), feature(2000, 2100, { refName: 'ctgB' })]
  const { table } = layerTables(input, {
    layers: [{ transform: [INTERVAL_BIN, COUNT] }],
    clip: { refName: 'ctgA', start: 400, end: 500 },
  }).layers[0]!
  expect(rows(table, 'refName', 'start')).toEqual([
    ...Array.from({ length: 10 }, (_, b) => ['ctgA', 400 + b * 10]),
    ...Array.from({ length: 10 }, (_, b) => ['ctgB', 2000 + b * 10]),
  ])
})

const COUNT_ONLY: AggregateStep = {
  type: 'aggregate',
  groupby: ['start', 'end'],
  ops: [{ op: 'count' }],
}

function layered(
  request: Parameters<typeof layerTables>[1],
  ...fields: string[]
) {
  return layerTables([feature(0, 1000), feature(470, 505)], request).layers.map(
    layer => rows(layer.table, ...fields),
  )
}

const KEPT: TransformStep = {
  type: 'filter',
  predicates: [{ field: 'count', gt: 1 }],
}

test('a fused bin in a layer’s own steps clips where its later steps read one row at a time, and not before a window', () => {
  const clip = { refName: 'ctgA', start: 480, end: 520 }
  const nearby: TransformStep = {
    type: 'window',
    frame: [-2, 2],
    ops: [{ op: 'mean', field: 'count', as: 'near' }],
  }
  const filtered = { layers: [{ transform: [INTERVAL_BIN, COUNT_ONLY, KEPT] }] }
  expect(layered({ ...filtered, clip }, 'start', 'count')).toEqual([
    [
      [480, 2],
      [490, 2],
      [500, 2],
    ],
  ])
  expect(layered(filtered, 'start')[0]).toHaveLength(4)
  const windowed = {
    layers: [{ transform: [INTERVAL_BIN, COUNT_ONLY, nearby] }],
  }
  const near = layered({ ...windowed, clip }, 'start', 'near')
  expect(near).toEqual(layered(windowed, 'start', 'near'))
  expect(near[0]!.find(([start]) => start === 500)).toEqual([500, 1.6])
})

test('a fused bin is not clipped where a later step moves its rows', () => {
  const clip = { refName: 'ctgA', start: 480, end: 520 }
  const rebinned = {
    layers: [
      {
        transform: [
          INTERVAL_BIN,
          COUNT_ONLY,
          { type: 'bin', step: 100, field: 'start' } satisfies BinStep,
        ],
      },
    ],
  }
  expect(layered({ ...rebinned, clip }, 'start', 'end', 'count')).toEqual(
    layered(rebinned, 'start', 'end', 'count'),
  )
})

test('a fused bin in the shared steps is never clipped, whatever its layers run', () => {
  const clip = { refName: 'ctgA', start: 480, end: 520 }
  const shared = {
    transform: [INTERVAL_BIN, COUNT_ONLY],
    layers: [{ transform: [KEPT] }, {}],
  }
  const clipped = layered({ ...shared, clip }, 'start', 'count')
  expect(clipped).toEqual(layered(shared, 'start', 'count'))
  expect(clipped[1]).toHaveLength(100)
})

test('a fused bin ahead of a facet split is never clipped', () => {
  const clip = { refName: 'ctgA', start: 480, end: 520 }
  const faceted = {
    transform: [INTERVAL_BIN, COUNT_ONLY],
    facet: { field: 'count' },
    layers: [{ transform: [KEPT] }, {}],
  }
  const clipped = layered({ ...faceted, clip }, 'start', 'count')
  expect(clipped).toEqual(layered(faceted, 'start', 'count'))
  expect(clipped[1]).toHaveLength(100)
})

test('an interval bin that does not fuse is not clipped', () => {
  const clip = { refName: 'ctgA', start: 500, end: 600 }
  const byName: TransformStep[] = [
    INTERVAL_BIN,
    {
      type: 'aggregate',
      groupby: ['name'],
      ops: [{ op: 'sum', field: 'overlap', as: 'bases' }],
    },
  ]
  const named = (request: Parameters<typeof layerTables>[1]) =>
    rows(
      layerTables(
        [feature(0, 1000, { name: 'a' }), feature(2000, 2035, { name: 'b' })],
        request,
      ).layers[0]!.table,
      'name',
      'bases',
    )
  const clipped = named({ layers: [{ transform: byName }], clip })
  expect(clipped).toEqual(named({ layers: [{ transform: byName }] }))
  expect(clipped).toEqual([
    ['a', 1000],
    ['b', 35],
  ])
  expect(
    layered({ layers: [{ transform: [INTERVAL_BIN] }], clip }, 'start')[0],
  ).toHaveLength(104)
})

// Two files of a stack naming the contig differently, each with a feature far
// longer than the fetched region.
test("a clip cuts a feature under any name its stack's files have for the contig", () => {
  const spans = ['16', 'chr16'].map(
    refName =>
      new SimpleFeature({
        uniqueId: refName,
        refName,
        start: 0,
        end: 1_000_000,
        source: refName,
      }),
  )
  const region = { refName: 'chr16', start: 500_000, end: 510_000 }
  const binsUnder = (clip: BinClip) =>
    layerTables(spans, {
      facet: { field: 'source' },
      layers: [
        {
          transform: [
            { type: 'bin', step: 1000, fields: ['start', 'end'] },
            {
              type: 'aggregate',
              groupby: ['start', 'end'],
              ops: [{ op: 'count' }],
            },
          ],
        },
      ],
      clip,
    }).layers[0]!.table.length
  expect(binsUnder({ ...region, fileRefNames: ['chr16', '16'] })).toBe(20)
  expect(binsUnder(region)).toBe(1010)
})
