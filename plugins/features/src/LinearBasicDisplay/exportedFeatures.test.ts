import { setConf } from '@jbrowse/core/configuration'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'

import { createTestEnvironment } from './testEnv.ts'

import type { Feature } from '@jbrowse/core/util'

// what CoreGetFeatures hands Save track data, which never saw the worker's
// admission
const fetched = [
  ['geneA', 'gene'],
  ['geneB', 'gene'],
  ['repeatC', 'repeat_region'],
  ['source', 'region', 'Src'],
].map(
  ([id, type, gbkey]) =>
    new SimpleFeature({
      uniqueId: id!,
      refName: 'ctgA',
      start: 100,
      end: 200,
      type,
      gbkey,
    }),
)

const ids = (features: Feature[]) => features.map(f => f.id())

test('an unfiltered display exports all but the NCBI source record it never draws', async () => {
  const { display } = createTestEnvironment().createDisplay()
  expect(ids(await display.exportedFeatures(fetched))).toEqual([
    'geneA',
    'geneB',
    'repeatC',
  ])
})

test('the hidden features stay out of the file', async () => {
  const { display } = createTestEnvironment().createDisplay({
    hiddenFeatureIds: ['geneB'],
  })
  expect(ids(await display.exportedFeatures(fetched))).toEqual([
    'geneA',
    'repeatC',
  ])
})

test('an applied show-only list exports only its features', async () => {
  const { display } = createTestEnvironment().createDisplay({
    soloFeatureIds: ['repeatC'],
    soloApplied: true,
  })
  expect(ids(await display.exportedFeatures(fetched))).toEqual(['repeatC'])
})

test("the display's filter applies as the worker's admission applies it", async () => {
  const { display } = createTestEnvironment().createDisplay()
  setConf(display.configuration, 'filter', [{ field: 'type', equal: 'gene' }])
  expect(ids(await display.exportedFeatures(fetched))).toEqual([
    'geneA',
    'geneB',
  ])
})

test('a hidden section leaves out its features in a region nothing has loaded', async () => {
  const { display } = createTestEnvironment().createDisplay()
  display.facetByField('type')
  display.hideGroup('gene')
  expect(display.rpcDataMap.size).toBe(0)
  expect(ids(await display.exportedFeatures(fetched))).toEqual(['repeatC'])

  const stranded = [1, -1].map(
    strand =>
      new SimpleFeature({
        uniqueId: `s${strand}`,
        refName: 'ctgA',
        start: 1,
        end: 2,
        strand,
      }),
  )
  display.facetByField('strand')
  display.hideGroup('-1')
  expect(ids(await display.exportedFeatures(stranded))).toEqual(['s1'])
})

const gene = (id: string, start: number) => ({
  uniqueId: id,
  refName: 'ctgA',
  type: 'gene',
  name: id,
  start,
  end: start + 50,
})
const operon = new SimpleFeature({
  uniqueId: 'O',
  refName: 'ctgA',
  start: 0,
  end: 300,
  type: 'operon',
  name: 'O',
  subfeatures: [gene('A', 10), gene('B', 200)],
})

test.each([
  ['no filter', {}, [], ['O', 'A', 'B']],
  ['geneLike', {}, [{ field: 'geneLike', equal: true }], ['O', 'A', 'B']],
  ['a name', {}, [{ field: 'name', equal: 'B' }], ['B']],
  ['Hide on B', { hiddenFeatureIds: ['B'] }, [], ['O', 'A']],
  ['Show only on B', { soloFeatureIds: ['B'], soloApplied: true }, [], ['B']],
])(
  'an operon under %s exports what it draws',
  async (_, snap, filter, drawn) => {
    const { display } = createTestEnvironment().createDisplay(snap)
    setConf(display.configuration, 'filter', filter)
    const candidates = display.exportCandidates([operon])
    const exported = await display.exportedFeatures(candidates)
    expect(ids(exported)).toEqual(drawn)
    // the operon's row leaves its genes to their own
    expect(exported.flatMap(f => ids(f.get('subfeatures') ?? []))).toEqual([])
    expect(ids(candidates)).toEqual(['O', 'A', 'B'])
  },
)
