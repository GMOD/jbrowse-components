import { of } from 'rxjs'

import { getAdapter } from '../../data_adapters/dataAdapterCache.ts'
import createJexlInstance from '../../util/jexl.ts'
import SimpleFeature from '../../util/simpleFeature.ts'
import CoreGetFeatures from './CoreGetFeatures.ts'

import type PluginManager from '../../PluginManager.ts'
import type { FieldPredicate } from '../../util/fieldPredicateType.ts'
import type { SimpleFeatureSerialized } from '../../util/simpleFeature.ts'

jest.mock('../../data_adapters/dataAdapterCache.ts', () => ({
  getAdapter: jest.fn(),
}))

const features = ['PASS', 'LowQual'].map(
  (FILTER, i) =>
    new SimpleFeature({
      uniqueId: `f${i}`,
      refName: 'ctgA',
      start: i * 100,
      end: i * 100 + 1,
      FILTER,
    }),
)

async function ids(filters?: FieldPredicate[]) {
  jest.mocked(getAdapter).mockResolvedValue({
    dataAdapter: {
      getFeatures: () => {},
      getFeaturesInMultipleRegions: () => of(...features),
    },
  } as unknown as Awaited<ReturnType<typeof getAdapter>>)
  const method = new CoreGetFeatures({
    jexl: createJexlInstance(),
  } as PluginManager)
  const result = await method.invoke({
    sessionId: 's',
    adapterConfig: { type: 'AnyAdapter' },
    regions: [{ refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox' }],
    filters,
  })
  return result.map(f => f.uniqueId)
}

// what a junction walk's hop sends, so it skips a record the track hides
test('the features the filters admit, or every one without any', async () => {
  expect(await ids([{ field: 'FILTER', equal: 'PASS' }])).toEqual(['f0'])
  expect(await ids()).toEqual(['f0', 'f1'])
})
