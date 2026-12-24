import { runTransforms } from '@jbrowse/core/util/featureTransforms'
import {
  DEFAULT_MARK_COLOR,
  encodeFeatures,
} from '@jbrowse/core/util/markEncoding'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'

import { configSchemaFactory } from './configSchema.ts'
import {
  layerRequestsOf,
  markEntryOf,
  markChannelsOf,
  markLayerRequest,
  stepsOf,
  withRootLane,
} from './markRequest.ts'
import { stepChannels } from './stepChannels.ts'

import type {
  LayerRequest,
  TransformStep,
} from '@jbrowse/core/util/markEncoding'

function markOf(mark: Record<string, unknown>) {
  return configSchemaFactory().create({ displayId: 'd', marks: [mark] })
    .marks[0]!
}

test('only a mark with a far foot reaches the other end a mate step found', () => {
  const channels = stepChannels([{ type: 'mate' }])
  const span = markLayerRequest(markOf({ mark: 'rect' }), channels, 1)
  expect(span.encoding.x2).toBe('end')
  const link = markLayerRequest(markOf({ mark: 'link' }), channels, 1)
  expect(link.encoding.x2).toEqual({
    refName: 'mate.refName',
    pos: 'mate.start',
  })
  const bnd = new SimpleFeature({
    uniqueId: 'bnd',
    refName: 'ctgA',
    start: 999,
    end: 1000,
    REF: 'N',
    ALT: ['N[ctgB:50000['],
  })
  const enc = encodeFeatures(
    runTransforms([bnd], [{ type: 'mate' }]),
    span.encoding,
    span.lanes,
  )
  expect([...enc.x2]).toEqual([1000])
})

test('a text mark prints its field, written bare or as an object, or a constant value', () => {
  const features = [
    new SimpleFeature({
      uniqueId: 'a',
      refName: 'ctgA',
      start: 0,
      end: 10,
      name: 'TP53',
    }),
    new SimpleFeature({
      uniqueId: 'b',
      refName: 'ctgA',
      start: 20,
      end: 30,
      name: 'VHL',
    }),
  ]
  const printed = (text?: unknown) => {
    const { encoding, lanes } = markLayerRequest(
      markOf({
        mark: 'text',
        ...(text === undefined ? {} : { encoding: { text } }),
      }),
      {},
      1,
    )
    return {
      encoding: encoding.text,
      text: encodeFeatures(features, encoding, lanes).text,
    }
  }
  expect(printed()).toEqual({ encoding: 'name', text: ['TP53', 'VHL'] })
  expect(printed('name')).toEqual({ encoding: 'name', text: ['TP53', 'VHL'] })
  expect(printed({ field: 'name' })).toEqual({
    encoding: 'name',
    text: ['TP53', 'VHL'],
  })
  expect(printed({ value: 'site' })).toEqual({
    encoding: { value: 'site' },
    text: ['site', 'site'],
  })
  // a written field wins, `name` too, and an empty one is unwritten
  for (const field of ['name', 'uniqueId']) {
    expect(printed({ value: 'site', field }).encoding).toBe(field)
  }
  expect(printed('').encoding).toBe('name')
})

test('a line asks for its series, split by a categorical color, and a stated gap', () => {
  const overlay = markLayerRequest(
    markOf({
      mark: { type: 'line', gapBp: 20000 },
      encoding: { y: 'score', color: { field: 'source' } },
    }),
    {},
    1,
  )
  expect(overlay.lanes).toContain('series')
  expect(overlay.path).toEqual({ by: 'source', gapBp: 20000 })
  const ramp = markLayerRequest(
    markOf({
      mark: 'line',
      encoding: {
        y: 'score',
        color: { field: 'score', scale: { type: 'linear' } },
      },
    }),
    {},
    1,
  )
  expect(ramp.path).toEqual({})
  const bar = markLayerRequest(
    markOf({ mark: 'bar', encoding: { y: 'score' } }),
    {},
    1,
  )
  expect(bar.path).toBeUndefined()
  expect(bar.lanes).not.toContain('series')
})

test('a window groupby averages per group but splits the line only through a categorical color', () => {
  const window = {
    type: 'window',
    groupby: ['source'],
    ops: [{ op: 'mean', field: 'score', as: 'meth' }],
  }
  const grouped = markLayerRequest(
    markOf({ mark: 'line', transform: [window], encoding: { y: 'meth' } }),
    {},
    1,
  )
  expect(grouped.path).toEqual({})
  const colored = markLayerRequest(
    markOf({
      mark: 'line',
      transform: [window],
      encoding: { y: 'meth', color: { field: 'source' } },
    }),
    {},
    1,
  )
  expect(colored.path).toEqual({ by: 'source' })
})

test("a window's frame reaches the worker as written, or its default where the rule list refuses it", () => {
  const frameOf = (frame: unknown) => {
    const [step] = stepsOf(
      markOf({
        mark: 'line',
        encoding: { y: 'mean_score' },
        transform: [
          {
            type: 'window',
            ...(frame === undefined ? {} : { frame }),
            ops: [{ op: 'mean', field: 'score' }],
          },
        ],
      }).transform,
      1,
    )
    return step?.type === 'window' ? step.frame : undefined
  }
  expect(frameOf(undefined)).toEqual([-10, 10])
  expect(frameOf([null, 0])).toEqual([null, 0])
  expect(frameOf([-10, '10'])).toEqual([-10, 10])
  expect(frameOf([5, -5])).toEqual([-10, 10])
})

test('an emptied step slot leaves the worker its default, which the channel reader assumed', () => {
  const mark = markOf({
    mark: 'rect',
    transform: [
      { type: 'coverage', as: '' },
      { type: 'pileup', as: '' },
      { type: 'formula', expr: 'jexl:1', as: '' },
      { type: 'flatten', field: '', index: '' },
      { type: 'bin', step: 10, field: '' },
    ],
  })
  expect(stepsOf(mark.transform, 1)).toEqual([
    { type: 'coverage', as: 'coverage' },
    { type: 'pileup', as: 'row', fields: ['start', 'end'], padding: 0 },
    { type: 'formula', expr: 'jexl:1', as: 'value' },
    {
      type: 'flatten',
      field: 'subfeatures',
      index: '',
      key: '',
      keepEmpty: false,
    },
    { type: 'bin', step: 10, field: 'start', as: ['start', 'end'] },
  ])
  const reads = [
    new SimpleFeature({ uniqueId: 'a', refName: 'ctgA', start: 0, end: 100 }),
    new SimpleFeature({ uniqueId: 'b', refName: 'ctgA', start: 50, end: 150 }),
  ]
  const covered = markOf({
    mark: 'bar',
    transform: [{ type: 'coverage', as: '' }],
  })
  const out = runTransforms(reads, stepsOf(covered.transform, 1))
  const channels = stepChannels(covered.transform)
  const enc = encodeFeatures(out, { y: channels.y }, ['y'])
  expect(enc.count).toBe(3)
  expect(enc.skipped).toBe(0)
})

test("a mark list's shared bin groups its aggregate and its color paints a mark naming none", () => {
  const meanScore = {
    mark: 'bar',
    encoding: { y: 'mean_score' },
    transform: [{ type: 'aggregate', ops: [{ op: 'mean', field: 'score' }] }],
  }
  const conf = configSchemaFactory().create({
    displayId: 'd',
    encoding: { color: { field: 'strand' } },
    transform: [{ type: 'bin', step: 1000 }],
    marks: [meanScore],
  })
  const shared = [...conf.transform, ...conf.facet.transform]
  const [shaped] = layerRequestsOf(
    conf.marks,
    markChannelsOf(conf.marks, shared),
    64,
    shared,
    conf.encoding.color,
  )
  expect(shaped!.transform![0]).toMatchObject({ groupby: ['start', 'end'] })
  expect(shaped!.encoding.color).toEqual({ field: 'strand', scale: 'ordinal' })

  const [bare] = layerRequestsOf(conf.marks, markChannelsOf(conf.marks), 64)
  expect(bare!.transform![0]).toMatchObject({ groupby: [] })
  expect(bare!.encoding.color).toBe(DEFAULT_MARK_COLOR)
})

test('every layer asks which feature it draws once any step fans features out', () => {
  const layer = (transform?: TransformStep[]): LayerRequest => ({
    encoding: {},
    lanes: ['row'],
    ...(transform ? { transform } : {}),
  })
  const lanesOf = (request: { layers: LayerRequest[] }) =>
    request.layers.map(l => l.lanes)
  expect(
    lanesOf(withRootLane({ layers: [layer(), layer()], transform: [] })),
  ).toEqual([['row'], ['row']])
  expect(
    lanesOf(
      withRootLane({
        layers: [layer(), layer([{ type: 'flatten', keepEmpty: true }])],
        transform: [],
      }),
    ),
  ).toEqual([
    ['row', 'root'],
    ['row', 'root'],
  ])
  expect(
    lanesOf(
      withRootLane({
        layers: [layer()],
        transform: [],
        facet: { transform: [{ type: 'flatten' }] },
      }),
    ),
  ).toEqual([['row', 'root']])
})

test('a link entry carries the curve and the band position its config writes', () => {
  const entryOf = (mark: unknown) => markEntryOf(markOf({ mark }), {})
  expect(
    entryOf({ type: 'link', interpolate: 'nested', bandPosition: 0.5 }),
  ).toMatchObject({ linkShape: 'nested', bandPosition: 0.5 })
  expect(entryOf({ type: 'link', interpolate: 'arc' }).linkShape).toBe('arc')
  expect(entryOf('link').linkShape).toBe('dome')
  expect(entryOf('link').bandPosition).toBeUndefined()
  expect(
    entryOf({ type: 'rect', bandPosition: 0.5 }).bandPosition,
  ).toBeUndefined()
})
