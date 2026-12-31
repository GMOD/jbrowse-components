import { CIGAR_D, CIGAR_I, CIGAR_M } from '@jbrowse/cigar-utils'
import PluginManager from '@jbrowse/core/PluginManager'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import { READS_REFERENCE } from '@jbrowse/core/data_adapters/dataAdapterCache'
import AdapterType from '@jbrowse/core/pluggableElementTypes/AdapterType'
import { SimpleFeature } from '@jbrowse/core/util'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import MultiWayGetFeatures, {
  liftAlignmentOps,
  multiWayFeaturesOf,
} from './MultiWayGetFeatures.ts'

import type { Feature } from '@jbrowse/core/util'

test('a record passing over the whole window names its lane and is no placement', () => {
  const { features, skippers } = multiWayFeaturesOf(
    liftAlignmentOps([
      new SimpleFeature({
        uniqueId: 'r1:105000-120000/spanned',
        refName: 'chr1',
        start: 101_000,
        end: 1_301_000,
        spansWindow: true,
        mate: {
          assemblyName: 'HG01123.1',
          refName: 'CM089081.1',
          start: 6000,
          end: 6000,
        },
      }),
      new SimpleFeature({
        uniqueId: 'r2',
        refName: 'chr1',
        start: 0,
        end: 10,
        mate: { assemblyName: 'HG00097.1', refName: 'c', start: 0, end: 10 },
      }),
    ]),
  )
  expect(features.map(f => f.id())).toEqual(['r2'])
  expect(skippers).toEqual(['HG01123.1'])
})

test('features leave plain, and each piece takes only its own ops', () => {
  const record = Uint32Array.from([1, 2, 3, 4, 5, 6])
  const piece = (id: string, from: number, to: number) =>
    new SimpleFeature({
      uniqueId: id,
      refName: 'chr1',
      start: from,
      end: to,
      alignmentOps: record.subarray(from, to),
    })
  const { features, ops } = liftAlignmentOps([
    piece('a', 0, 2),
    piece('b', 2, 6),
    new SimpleFeature({ uniqueId: 'c', refName: 'chr1', start: 0, end: 1 }),
  ])
  for (const feature of features) {
    expect(feature).not.toHaveProperty('alignmentOps')
  }
  expect(ops.map(([id, packed]) => [id, [...packed]])).toEqual([
    ['a', [1, 2]],
    ['b', [3, 4, 5, 6]],
  ])
  expect(ops.map(([, packed]) => packed.buffer.byteLength)).toEqual([8, 16])
})

const op = (len: number, code: number) => (len << 4) | code

test("a piece ending on an indel beside its gap leaves without it, so the gap holds the indel's bases", () => {
  const { features, ops, gapsBeside } = liftAlignmentOps([
    new SimpleFeature({
      uniqueId: 'r/0',
      syntenyId: 's/0',
      refName: 'chr7',
      start: 1000,
      end: 1100,
      strand: 1,
      mate: { assemblyName: 'HG02055.1', refName: 'c', start: 500, end: 613 },
      alignmentOps: Uint32Array.from([op(100, CIGAR_M), op(13, CIGAR_I)]),
    }),
  ])
  expect(features).toEqual([
    expect.objectContaining({
      uniqueId: 'r/0',
      syntenyId: 's/0',
      start: 1000,
      end: 1100,
      mate: { assemblyName: 'HG02055.1', refName: 'c', start: 500, end: 600 },
    }),
  ])
  expect(gapsBeside).toEqual([
    [
      'r/0',
      {
        before: undefined,
        after: { own: 1100, mate: 600, ops: [op(13, CIGAR_I)] },
      },
    ],
  ])
  expect(ops.map(([id, packed]) => [id, [...packed]])).toEqual([
    ['r/0', [op(100, CIGAR_M)]],
  ])
})

test('a piece holding a gap the lanes open leaves as one piece per run, numbered', () => {
  const { features, ops } = liftAlignmentOps([
    new SimpleFeature({
      uniqueId: 'r',
      syntenyId: 's',
      refName: 'chr7',
      start: 0,
      end: 20_200,
      strand: 1,
      mate: { assemblyName: 'HG02055.1', refName: 'c', start: 0, end: 200 },
      alignmentOps: Uint32Array.from([
        op(100, CIGAR_M),
        op(20_000, CIGAR_D),
        op(100, CIGAR_M),
      ]),
    }),
  ])
  expect(
    features.map(({ uniqueId, syntenyId, start, end, mate }) => ({
      uniqueId,
      syntenyId,
      start,
      end,
      mate: mate && [mate.start, mate.end],
    })),
  ).toEqual([
    { uniqueId: 'r/0', syntenyId: 's/0', start: 0, end: 100, mate: [0, 100] },
    {
      uniqueId: 'r/1',
      syntenyId: 's/1',
      start: 20_100,
      end: 20_200,
      mate: [100, 200],
    },
  ])
  expect(ops.map(([id]) => id)).toEqual(['r/0', 'r/1'])
})

test('each run’s gaps go beside the records by its id, read down the lane on the reverse strand, and no record shows them', () => {
  const { features, gapsBeside } = liftAlignmentOps([
    new SimpleFeature({
      uniqueId: 'r',
      refName: 'chr7',
      start: 1000,
      end: 41_200,
      strand: -1,
      mate: { assemblyName: 'HG02055.1', refName: 'c', start: 0, end: 240 },
      alignmentOps: Uint32Array.from([
        op(15_000, CIGAR_D),
        op(100, CIGAR_M),
        op(20_000, CIGAR_D),
        op(100, CIGAR_M),
        op(40, CIGAR_I),
        op(5000, CIGAR_D),
      ]),
    }),
  ])
  const between = { own: 16_100, mate: 140, ops: [op(20_000, CIGAR_D)] }
  expect(gapsBeside).toEqual([
    [
      'r/0',
      {
        before: { own: 1000, mate: 240, ops: [op(15_000, CIGAR_D)] },
        after: between,
      },
    ],
    [
      'r/1',
      {
        before: between,
        after: {
          own: 36_200,
          mate: 40,
          ops: [op(40, CIGAR_I), op(5000, CIGAR_D)],
        },
      },
    ],
  ])
  // what a panel, a tooltip, a table and a session's selection read
  expect(features).toEqual([
    {
      uniqueId: 'r/0',
      refName: 'chr7',
      start: 16_000,
      end: 16_100,
      strand: -1,
      mate: { assemblyName: 'HG02055.1', refName: 'c', start: 140, end: 240 },
    },
    {
      uniqueId: 'r/1',
      refName: 'chr7',
      start: 36_100,
      end: 36_200,
      strand: -1,
      mate: { assemblyName: 'HG02055.1', refName: 'c', start: 40, end: 140 },
    },
  ])
})

test('a run whole in two windows keeps the longer of the gaps they state', () => {
  const gap = (bp: number) => ({ own: 10, mate: 10, ops: [op(bp, CIGAR_D)] })
  const { gapsBeside } = multiWayFeaturesOf({
    features: [],
    ops: [],
    gapsBeside: [
      ['r', { before: gap(500), after: gap(20) }],
      ['r', { after: gap(300) }],
    ],
  })
  expect(gapsBeside.get('r')).toEqual({ before: gap(500), after: gap(300) })
})

test('an adapter that reads the reference is built with the one the call carries, and any other without', async () => {
  // answers one record naming the reference it was built with
  class LaneAdapter extends BaseFeatureDataAdapter {
    async getRefNames() {
      return ['chr1']
    }

    getFeatures() {
      return ObservableCreate<Feature>(observer => {
        observer.next(
          new SimpleFeature({
            uniqueId: 'r',
            refName: 'chr1',
            start: 0,
            end: 10,
            reference: this.sequenceAdapterConfig?.type ?? 'none',
          }),
        )
        observer.complete()
      })
    }
  }
  const pluginManager = new PluginManager()
  for (const [name, adapterCapabilities] of [
    ['ReadsReferenceAdapter', [READS_REFERENCE]],
    ['LaneAdapter', []],
  ] as const) {
    pluginManager.addAdapterType(
      () =>
        new AdapterType({
          name,
          configSchema: ConfigurationSchema(
            name,
            {},
            { explicitlyTyped: true },
          ),
          getAdapterClass: () => Promise.resolve(LaneAdapter),
          adapterCapabilities: [...adapterCapabilities],
        }),
    )
  }
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const method = new MultiWayGetFeatures(pluginManager)
  const referenceOf = async (type: string) => {
    const { features } = await method.deserializeReturn(
      await method.execute({
        sessionId: 'test',
        adapterConfig: { type },
        sequenceAdapter: { type: 'Hg38SequenceAdapter' },
        regions: [{ assemblyName: 'hg38', refName: 'chr1', start: 0, end: 10 }],
      }),
    )
    return features.map(f => f.get('reference'))
  }
  expect(await referenceOf('ReadsReferenceAdapter')).toEqual([
    'Hg38SequenceAdapter',
  ])
  expect(await referenceOf('LaneAdapter')).toEqual(['none'])
})
