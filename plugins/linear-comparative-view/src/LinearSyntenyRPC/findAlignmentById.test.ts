import PluginManager from '@jbrowse/core/PluginManager'
import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import ComparativeAdaptersPlugin from '@jbrowse/plugin-comparative-adapters'

import { getMate } from '../syntenyMate.ts'
import { alignmentSeed, findAlignmentById } from './findAlignmentById.ts'
import { flipSyntenyFeature } from './flipSyntenyFeature.ts'

const pluginManager = new PluginManager([
  new ComparativeAdaptersPlugin(),
]).createPluggableElements()

const localPath =
  require.resolve('../../../../test_data/volvox/volvox_ins_coarse.pif.gz')
const adapterConfig = {
  type: 'PIFAdapter',
  assemblyNames: ['volvox_ins', 'volvox'],
  pifGzLocation: { localPath, locationType: 'LocalPathLocation' },
  index: {
    location: {
      localPath: `${localPath}.tbi`,
      locationType: 'LocalPathLocation',
    },
  },
}

async function alignmentOn(assemblyName: string) {
  const adapter = await getFeatureAdapterOrThrow({
    pluginManager,
    sessionId: 'test',
    adapterConfig,
  })
  const [alignment] = await adapter.getFeaturesArray({
    assemblyName,
    refName: 'ctgA',
    start: 0,
    end: 60_000,
  })
  return alignment!
}

// With the lower row leading a follow, the ribbon comes from that row's fetch,
// and a PIF numbers the two sides' rows apart.
test('an alignment the lower row found is looked up from the upper', async () => {
  const lower = flipSyntenyFeature(await alignmentOn('volvox'))!
  const upper = await alignmentOn('volvox_ins')
  expect(lower.id()).not.toBe(upper.id())
  const start = lower.get('start')
  const end = lower.get('end')
  const found = await findAlignmentById(pluginManager, {
    sessionId: 'test',
    adapterConfig,
    regions: [{ assemblyName: 'volvox_ins', refName: 'ctgA', start, end }],
    seed: alignmentSeed({
      id: lower.id(),
      start,
      end,
      strand: lower.get('strand')!,
      mate: getMate(lower)!,
    }),
    targetAssemblyName: 'volvox',
  })
  expect(found?.id()).toBe(upper.id())
})
