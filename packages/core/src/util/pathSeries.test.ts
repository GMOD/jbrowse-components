import { asTable } from './featureTable.ts'
import { encodeFeatures } from './markEncoding.ts'
import { pathSeries } from './pathSeries.ts'
import SimpleFeature from './simpleFeature.ts'

import type { FeatureTable } from './featureTable.ts'
import type { TransformStep } from './markEncodingTypes.ts'

function feature(start: number, rest: Record<string, unknown> = {}) {
  return new SimpleFeature({
    uniqueId: `${rest.code ?? ''}${start}`,
    refName: 'ctgA',
    start,
    end: start + 1,
    ...rest,
  })
}

function read(table: FeatureTable, ...fields: string[]) {
  return Array.from({ length: table.length }, (_, i) => {
    const f = table.row(i)
    return fields.map(field => f.get(field))
  })
}

// Two modification codes at each site, as a modkit bedMethyl lists them.
const interleaved = [0, 10, 20].flatMap(start => [
  feature(start, { code: 'h', score: 1 }),
  feature(start, { code: 'm', score: 2 }),
])

test('rows sharing their starts come out a series per value of by, each in start order', () => {
  const { table, series } = pathSeries(
    asTable(interleaved),
    undefined,
    { by: 'code' },
    [],
  )
  expect(read(table, 'code', 'start')).toEqual([
    ['h', 0],
    ['h', 10],
    ['h', 20],
    ['m', 0],
    ['m', 10],
    ['m', 20],
  ])
  expect([...series]).toEqual([0, 0, 0, 1, 1, 1])
})

test('a stacked row array follows its rows, and each row is its own series', () => {
  const { table, row, series } = pathSeries(
    asTable([feature(20), feature(0), feature(10), feature(5)]),
    Uint32Array.of(1, 1, 0, 0),
    {},
    [],
  )
  expect(read(table, 'start')).toEqual([[0], [20], [5], [10]])
  expect([...(row as Uint32Array)]).toEqual([1, 1, 0, 0])
  expect([...series]).toEqual([0, 0, 1, 1])
})

const movingAverage = (frame: [number | null, number | null]) => [
  { type: 'window' as const, frame, ops: [{ op: 'count' as const }] },
]

// How many links each series breaks, as the line painter compares them.
function breaks(
  rows: SimpleFeature[],
  frame: [number, number],
  ahead: TransformStep[] = [],
) {
  const { table, series, gapBp } = pathSeries(
    asTable(rows),
    undefined,
    { by: 'code' },
    [...ahead, ...movingAverage(frame)],
  )
  const starts = read(table, 'start').map(([start]) => start as number)
  const broken = Array.from(gapBp as Float64Array, () => 0)
  for (let i = 1; i < starts.length; i++) {
    const s = series[i]!
    if (
      s === series[i - 1] &&
      starts[i]! - starts[i - 1]! > (gapBp as Float64Array)[s]!
    ) {
      broken[s]!++
    }
  }
  return broken
}

// `n` starts about `spacing` apart, as unevenly as sites fall at random.
function scattered(n: number, spacing: number, from = 0) {
  let state = 7
  let at = from
  return Array.from({ length: n }, () => {
    state = (state * 48271) % 2147483647
    at += Math.ceil(-Math.log(state / 2147483647) * spacing)
    return at
  })
}

const FRAMES: [number, number][] = [
  [-1, 0],
  [-1, 1],
  [-2, 2],
  [-10, 10],
  [-50, 50],
]

test('a window breaks a line past the bases its frame spans, and a written gapBp stands', () => {
  const rows = [0, 10, 20, 30, 40, 1000, 1010].map(s => feature(s))
  const run = (
    path: { gapBp?: number },
    steps: ReturnType<typeof movingAverage>,
  ) => {
    const { gapBp, frameBp } = pathSeries(asTable(rows), undefined, path, steps)
    return { gapBp, frameBp }
  }
  expect(run({}, movingAverage([-1, 1]))).toEqual({
    gapBp: Float64Array.of(20),
    frameBp: 20,
  })
  expect(run({ gapBp: 500 }, movingAverage([-1, 1]))).toEqual({
    gapBp: 500,
    frameBp: 20,
  })
  // from the row to the far end of a frame that leaves it out
  expect(run({}, movingAverage([-3, -2])).frameBp).toBe(30)
  expect(run({}, movingAverage([2, 3])).frameBp).toBe(30)
  expect(run({}, movingAverage([null, 0]))).toEqual({})
  expect(run({}, [])).toEqual({})
})

test.each(FRAMES)(
  'a series of uneven spacing runs unbroken but for its gap under a frame of %s to %s',
  (...frame) => {
    const left = scattered(500, 100)
    const right = scattered(500, 100, 3_000_000)
    expect(
      breaks(
        left.map(s => feature(s)),
        frame,
      ),
    ).toEqual([0])
    expect(
      breaks(
        [...left, ...right].map(s => feature(s)),
        frame,
      ),
    ).toEqual([1])
  },
)

test.each(FRAMES)(
  'a gap most of the frames reach over breaks too under a frame of %s to %s',
  (...frame) => {
    const rows = [...scattered(30, 100), ...scattered(30, 100, 3_000_000)]
    expect(
      breaks(
        rows.map(s => feature(s)),
        frame,
      ),
    ).toEqual([1])
  },
)

test('evenly spaced rows break as soon as the frame reaches across no more', () => {
  const missing = (n: number) =>
    Array.from({ length: 100 }, (_, i) =>
      feature(i < 50 ? i * 1000 : (i + n) * 1000),
    )
  expect(breaks(missing(1), [-1, 1])).toEqual([0])
  expect(breaks(missing(2), [-1, 1])).toEqual([1])
  expect(breaks(missing(19), [-10, 10])).toEqual([0])
  expect(breaks(missing(20), [-10, 10])).toEqual([1])
})

test.each([30, 60, 600])(
  'each of many holes in %s evenly spaced rows breaks',
  n => {
    // 40 rows' width missing after every 9th row
    const rows = Array.from({ length: n }, (_, i) =>
      feature((i + 40 * Math.floor(i / 9)) * 1000),
    )
    const holes = Math.floor((n - 1) / 9)
    expect(breaks(rows, [-1, 1])).toEqual([holes])
    expect(breaks(rows, [-10, 10])).toEqual([holes])
  },
)

const BINNED: TransformStep[] = [
  { type: 'bin', step: 100 },
  { type: 'aggregate', groupby: ['start', 'end'], ops: [{ op: 'count' }] },
]

test.each([2, 3, 4, 8])(
  'binned depth breaks at every intron between exons %s bins long',
  bins => {
    const exons = Array.from({ length: 40 }, (_, e) =>
      Array.from({ length: bins }, (_, k) =>
        feature((e * 50 + (e % 7) + k) * 100),
      ),
    ).flat()
    for (const frame of [
      [-1, 1],
      [-2, 2],
      [-10, 10],
    ] as [number, number][]) {
      expect(breaks(exons, frame, BINNED)).toEqual([39])
    }
  },
)

test('sites in bins as wide as their usual spacing run unbroken under the default frame', () => {
  const bins = [...new Set(scattered(1000, 100).map(s => Math.floor(s / 100)))]
  expect(
    breaks(
      bins.map(b => feature(b * 100)),
      [-10, 10],
      BINNED,
    ),
  ).toEqual([0])
})

// edges written elsewhere leave the rows where the sites lie
test('a bin writing its edges to other fields leaves the spacing the sites have', () => {
  const sites = scattered(2000, 100).map(s => feature(s))
  const frame: [number, number] = [-1, 1]
  expect(
    breaks(sites, frame, [{ type: 'bin', step: 100, as: ['from', 'to'] }]),
  ).toEqual(breaks(sites, frame))
})

test.each(FRAMES)(
  'each series breaks at its own spacing under a frame of %s to %s',
  (...frame) => {
    const rows = [
      ...[...scattered(2000, 20), ...scattered(2000, 20, 300_000)].map(s =>
        feature(s, { code: 'dense' }),
      ),
      ...scattered(60, 10_000).map(s => feature(s, { code: 'sparse' })),
      ...Array.from({ length: 5000 }, (_, i) =>
        feature(i * 7, { code: `lone${i}` }),
      ),
      feature(0, { code: 'pair' }),
      feature(500_000, { code: 'pair' }),
    ]
    const broken = breaks(rows, frame)
    expect([broken[0], broken[1], broken.at(-1)]).toEqual([1, 0, 0])
  },
)

test('rows sharing a start say nothing of how far apart the starts lie', () => {
  const starts = scattered(200, 100)
  const stacked = starts.flatMap(s =>
    Array.from({ length: 40 }, () => feature(s)),
  )
  expect(breaks(stacked, [-1, 1])).toEqual([0])
  expect(
    breaks(
      Array.from({ length: 9 }, () => feature(5)),
      [-1, 1],
    ),
  ).toEqual([0])
})

test('the encoder fills the series lane from the series beside the rows', () => {
  const { table, series } = pathSeries(
    asTable(interleaved),
    undefined,
    { by: 'code' },
    [],
  )
  const encoded = encodeFeatures(table, { y: 'score', series }, ['y', 'series'])
  expect([...encoded.series]).toEqual([0, 0, 0, 1, 1, 1])
  expect([...encoded.y]).toEqual([1, 1, 1, 2, 2, 2])
})
