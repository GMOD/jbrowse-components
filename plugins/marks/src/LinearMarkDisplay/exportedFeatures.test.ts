import PluginManager from '@jbrowse/core/PluginManager'
import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import { ColumnTable, asTable } from '@jbrowse/core/util/featureTable'

import MarkGetDrawnFeatureIds from '../MarkGetDrawnFeatureIds.ts'
import {
  REGION,
  createTestEnvironment,
  features,
  workerResult,
} from './testEnv.ts'

import type { Feature, Region } from '@jbrowse/core/util'
import type { Column, FeatureTable } from '@jbrowse/core/util/featureTable'

jest.mock('@jbrowse/core/data_adapters/getFeatureAdapter')

const names = (list: Feature[]) => list.map(f => f.get('name'))

const within = (feats: Feature[], regions: Region[]) =>
  feats.filter(f =>
    regions.some(
      r =>
        f.get('refName') === r.refName &&
        f.get('end') > r.start &&
        f.get('start') < r.end,
    ),
  )

function loaded(
  config: Record<string, unknown>,
  feats: Feature[],
  regions = [REGION],
  tableOf: (read: Feature[]) => FeatureTable = asTable,
) {
  const env = createTestEnvironment(config, regions)
  jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
    getFeatureTable: async (region: Region) => tableOf(within(feats, [region])),
  } as never)
  const drawn = new MarkGetDrawnFeatureIds(new PluginManager().configure())
  env.mockRpcCall.mockImplementation((_sessionId, method, args) =>
    method === 'MarkGetDrawnFeatureIds'
      ? drawn.execute(args)
      : new Promise(() => {}),
  )
  const { display, view } = env.createDisplay()
  for (const [i, region] of regions.entries()) {
    display.setRpcData(
      i,
      workerResult(display, tableOf(within(feats, [region]))),
      region,
    )
  }
  return {
    display,
    view,
    exported: async () =>
      names(
        await display.exportedFeatures(within(feats, view.visibleRegions), {
          wholeAcrossOrigin: true,
        }),
      ),
    reads: () =>
      env.mockRpcCall.mock.calls
        .filter(([, method]) => method === 'MarkGetDrawnFeatureIds')
        .map(([, , args]) => args),
  }
}

const kindIs = (kind: string) => ({
  type: 'filter',
  expr: `jexl:get(feature,'kind') == '${kind}'`,
})

const FAMILY = features(
  [
    { name: 'lowScore', source: 'mom', kind: 'bar', tissue: 'liver', score: 1 },
    { name: 'bar', source: 'mom', kind: 'bar', tissue: 'liver', score: 5 },
    { name: 'point', source: 'dad', kind: 'point', tissue: 'brain', score: 5 },
    { name: 'depth', source: 'dad', kind: 'line', score: 5 },
    {
      name: 'rowLeftOut',
      source: 's2',
      kind: 'bar',
      tissue: 'liver',
      score: 5,
    },
    {
      name: 'hiddenTissue',
      source: 'mom',
      kind: 'bar',
      tissue: 'heart',
      score: 5,
    },
    { name: 'noMark', source: 'mom', kind: 'none', score: 5 },
  ].map((f, i) => ({ ...f, start: i * 100, end: i * 100 + 50 })),
)

test('the export is what some drawn mark reaches, in a kept row, outside a hidden category', async () => {
  const { display, exported } = loaded(
    {
      transform: [
        { type: 'formula', expr: "jexl:get(feature,'score') * 2", as: 's2' },
        { type: 'filter', expr: "jexl:get(feature,'s2') >= 6" },
      ],
      rows: { field: 'source', kept: ['mom', 'dad'] },
      marks: [
        {
          mark: 'bar',
          transform: [kindIs('bar')],
          encoding: {
            y: 'score',
            color: { field: 'tissue', scale: { type: 'ordinal' } },
          },
        },
        {
          mark: 'point',
          transform: [kindIs('point')],
          encoding: { y: 'score' },
        },
        {
          mark: 'bar',
          transform: [kindIs('line'), { type: 'coverage', as: 'depth' }],
          encoding: { y: 'depth' },
        },
      ],
    },
    FAMILY,
  )
  display.toggleCategory('tissue', ['heart'])

  expect(await exported()).toEqual(['bar', 'point', 'depth'])
})

test('a feature in a hidden facet section is left out', async () => {
  const { exported } = loaded(
    { facet: { field: 'kind', hidden: ['point'] }, marks: [{ mark: 'rect' }] },
    FAMILY,
  )

  expect(await exported()).toEqual([
    'lowScore',
    'bar',
    'depth',
    'rowLeftOut',
    'hiddenTissue',
    'noMark',
  ])
})

const TOP_ROW = {
  marks: [
    {
      mark: 'rect',
      transform: [
        { type: 'pileup' },
        { type: 'filter', expr: "jexl:get(feature,'row') == 0" },
      ],
    },
  ],
}

test('each sequence packs apart in the export, as on screen', async () => {
  const { exported } = loaded(
    TOP_ROW,
    features([
      { name: 'onA', start: 100, end: 300 },
      { name: 'onB', refName: 'ctgB', start: 150, end: 350 },
    ]),
    [
      { ...REGION, end: 1000 },
      { ...REGION, refName: 'ctgB', end: 1000 },
    ],
  )

  expect(await exported()).toEqual(['onA', 'onB'])
})

test('a feature loaded off screen packs in the export, and is not written', async () => {
  const { view, exported, reads } = loaded(
    TOP_ROW,
    features([
      { name: 'offScreen', start: 4000, end: 4900 },
      { name: 'secondRow', start: 4500, end: 5200 },
      { name: 'topRow', start: 4950, end: 5600 },
    ]),
  )
  view.zoomTo(1)
  view.scrollTo(5000)

  expect(await exported()).toEqual(['topRow'])
  expect(reads()).toEqual([
    expect.objectContaining({
      region: REGION,
      opts: { wholeAcrossOrigin: true },
    }),
  ])
})

test('a plot with no steps reads nothing again', async () => {
  const { exported, reads } = loaded(
    { facet: { field: 'kind', hidden: ['point'] }, marks: [{ mark: 'rect' }] },
    FAMILY,
  )

  expect(await exported()).not.toContain('point')
  expect(reads()).toEqual([])
})

test('a region the display holds nothing for is read as itself', async () => {
  const { display, view, exported, reads } = loaded(
    TOP_ROW,
    features([{ name: 'only', start: 5100, end: 5200 }]),
  )
  display.dropLoadedRegion(0)
  view.zoomTo(1)
  view.scrollTo(5000)

  expect(await exported()).toEqual(['only'])
  expect(reads()[0].region).toEqual({ ...REGION, start: 5000, end: 5800 })
})

// A bigWig's rows as its adapter hands them to the plot, over lanes, and as
// they cross the wire to the export, each float32 score a double.
function bigWigRows(scores: number[]) {
  const values = Float32Array.from(scores)
  const feats = features(
    [...values].map((score, i) => ({
      name: `${scores[i]}`,
      start: i * 10,
      end: i * 10 + 10,
      score,
    })),
  )
  const lane = (lane: Uint32Array | Float32Array): Column => ({
    kind: 'number',
    values: lane,
    at: undefined,
  })
  const tableOf = (read: Feature[]) =>
    new ColumnTable(
      read.length,
      new Map<string, Column>([
        ['start', lane(Uint32Array.from(read, f => f.get('start')))],
        ['end', lane(Uint32Array.from(read, f => f.get('end')))],
        ['score', lane(Float32Array.from(read, f => f.get('score')!))],
      ]),
      i => read[i]!.id(),
    )
  return { feats, tableOf }
}

test.each([
  ['a field test', { field: 'score', gte: 0.7 }, ['0.7', '0.9']],
  ['a jexl expression', 'jexl:feature.score >= 0.7', ['0.7', '0.9']],
  ['an open bound', { field: 'score', gt: 0.7 }, ['0.9']],
  ['an upper bound', { field: 'score', lte: 0.3 }, ['0.1', '0.3']],
  ['an equality', { field: 'score', equal: 0.3 }, ['0.3']],
])(
  'a bigWig record on the cut of %s is saved where it is drawn',
  async (_, entry, kept) => {
    const { feats, tableOf } = bigWigRows([0.1, 0.3, 0.5, 0.7, 0.9])
    const { display, exported } = loaded(
      { marks: [{ mark: 'bar', encoding: { y: 'score' } }], filter: [entry] },
      feats,
      [REGION],
      tableOf,
    )
    expect(await exported()).toEqual(kept)
    expect([...display.rpcDataMap.get(0)!.layers[0]!.y!]).toEqual(
      kept.map(score => Math.fround(+score)),
    )
  },
)

test("a step runs over the span the display's fetch read, not the one it loads", async () => {
  const { display, view, exported, reads } = loaded(
    TOP_ROW,
    features([
      { name: 'pastTheLoad', start: 4000, end: 5400 },
      { name: 'secondRow', start: 5300, end: 5600 },
    ]),
  )
  view.zoomTo(1)
  view.scrollTo(5000)
  const payload = display.rpcDataMap.get(0)!
  display.setLoadedRegion(0, { ...REGION, start: 4900, end: 9000 }, payload)

  expect(await exported()).toEqual(['pastTheLoad'])
  expect(reads()[0].region).toEqual(REGION)
})

const SOME_UNSCORED = features([
  { name: 'scored', start: 100, end: 200, score: 5 },
  { name: 'unscored', start: 300, end: 400 },
])

test.each([
  ['no steps', {}],
  ['a step', { transform: [{ type: 'pileup' }] }],
])(
  'a feature with no y value is drawn by no mark and left out, with %s',
  async (_, steps) => {
    const { display, exported } = loaded(
      { ...steps, marks: [{ mark: 'point', encoding: { y: 'score' } }] },
      SOME_UNSCORED,
    )
    expect(display.rpcDataMap.get(0)!.layers[0]!.count).toBe(1)
    expect(await exported()).toEqual(['scored'])
  },
)

test('a mark plotting no y, or a depth over the rows, keeps a feature with no score', async () => {
  const rect = loaded({ marks: [{ mark: 'rect' }] }, SOME_UNSCORED)
  expect(await rect.exported()).toEqual(['scored', 'unscored'])

  const depth = loaded(
    {
      marks: [
        {
          mark: 'bar',
          transform: [{ type: 'coverage', as: 'depth' }],
          encoding: { y: 'depth' },
        },
      ],
    },
    SOME_UNSCORED,
  )
  expect(await depth.exported()).toEqual(['scored', 'unscored'])
})

// the bin and the pileup each run over the same rows, one replacing them
test('a pileup beside a bin saves what either draws', async () => {
  const { exported } = loaded(
    {
      marks: [
        {
          mark: 'bar',
          transform: [
            { type: 'bin', step: 1000 },
            { type: 'aggregate', ops: [{ op: 'count' }] },
          ],
          encoding: { y: 'count' },
        },
        TOP_ROW.marks[0],
      ],
    },
    features([
      { name: 'top', start: 100, end: 300 },
      { name: 'under', start: 150, end: 250 },
    ]),
  )
  expect(await exported()).toEqual(['top', 'under'])
})
