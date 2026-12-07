import PluginManager from '@jbrowse/core/PluginManager'
import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import { SimpleFeature } from '@jbrowse/core/util'

import GetGlobalValueForTag from './GetGlobalValueForTag.ts'

import type { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'

jest.mock('@jbrowse/core/data_adapters/getFeatureAdapter')

const region = { refName: 'ctgA', assemblyName: 'volvox', start: 0, end: 1000 }

function mate(name: string, n: number, orientation: string, HP: string) {
  return new SimpleFeature({
    uniqueId: `${name}-${n}`,
    refName: 'ctgA',
    start: n * 300,
    end: n * 300 + 100,
    name,
    flags: 0x3,
    pair_orientation: orientation,
    tags: { HP },
  })
}

// A category filter picks the drawn reads and leaves the counted ones, which
// the facet partitions, so a value only undrawn reads carry still opens a
// section and is found (ADR-259)
test('a value carried only by undrawn reads is found', async () => {
  jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
    getFeaturesArray: jest.fn().mockResolvedValue([
      mate('proper', 1, 'F1R2', '1'),
      mate('proper', 2, 'F1R2', '1'),
      mate('discordant', 1, 'F1F2', '2'),
      mate('discordant', 2, 'F1F2', '2'),
      new SimpleFeature({
        uniqueId: 'untagged',
        refName: 'ctgA',
        start: 10,
        end: 110,
        name: 'untagged',
        flags: 0x3,
        pair_orientation: 'F1R2',
      }),
    ]),
  } as unknown as BaseFeatureDataAdapter)
  const values = await new GetGlobalValueForTag(new PluginManager()).invoke({
    sessionId: 'sess',
    adapterConfig: { type: 'BamAdapter' },
    regions: [region],
    tag: 'HP',
    filter: [{ field: 'svSignal', equal: true }],
  })
  expect(values).toEqual(['1', '2', ''])
})
