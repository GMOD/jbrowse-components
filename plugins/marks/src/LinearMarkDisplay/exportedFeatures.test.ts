import {
  REGION,
  createTestEnvironment,
  features,
  workerResult,
} from './testEnv.ts'

import type { Feature, Region } from '@jbrowse/core/util'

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
) {
  const env = createTestEnvironment(config, regions)
  env.mockRpcCall.mockImplementation((_sessionId, method, args) =>
    method === 'CoreGetFeatures'
      ? Promise.resolve(within(feats, args.regions))
      : new Promise(() => {}),
  )
  const { display, view } = env.createDisplay()
  for (const [i, region] of regions.entries()) {
    display.setRpcData(
      i,
      workerResult(display, within(feats, [region])),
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
        .filter(([, method]) => method === 'CoreGetFeatures')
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
      regions: [REGION],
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
  expect(reads()[0].regions).toEqual([{ ...REGION, start: 5000, end: 5800 }])
})
