import PluginManager from '@jbrowse/core/PluginManager'
import { getAdapter } from '@jbrowse/core/data_adapters/dataAdapterCache'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import { registerComparativeAdapters } from '../registerComparativeAdapters.ts'
import Adapter from './MultiPairwiseSyntenyAdapter.ts'

const loc = (uri: string) => ({
  localPath: require.resolve(uri),
  locationType: 'LocalPathLocation' as const,
})

// `adapters` is frozen, so its children skip the adapter union's alias
// rewrite and reach the adapter cache as written, as v4-era tooling writes them
test('a child spelling PairwiseIndexedPAFAdapter is built as PIFAdapter', async () => {
  const pluginManager = new PluginManager()
  registerComparativeAdapters(pluginManager)
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const { dataAdapter } = await getAdapter(
    pluginManager,
    'aliasedChild',
    {
      type: 'MultiPairwiseSyntenyAdapter',
      subadapters: [
        {
          type: 'PairwiseIndexedPAFAdapter',
          pifGzLocation: loc('./test_data/b_vs_anchor.pif.gz'),
          index: { location: loc('./test_data/b_vs_anchor.pif.gz.tbi') },
          assemblyNames: ['genomeB', 'anchor'],
        },
        {
          type: 'PIFAdapter',
          pifGzLocation: loc('./test_data/anchor_vs_c.pif.gz'),
          index: { location: loc('./test_data/anchor_vs_c.pif.gz.tbi') },
          assemblyNames: ['anchor', 'genomeC'],
        },
      ],
    },
    undefined,
  )
  expect(dataAdapter).toBeInstanceOf(Adapter)
  const features =
    dataAdapter instanceof Adapter
      ? await firstValueFrom(
          dataAdapter
            .getFeatures({
              assemblyName: 'anchor',
              refName: 'ctgA',
              start: 0,
              end: 30000,
            })
            .pipe(toArray()),
        )
      : []
  expect(features.map(f => f.get('mate'))).toEqual([
    expect.objectContaining({ assemblyName: 'genomeB', refName: 'bctg1' }),
    expect.objectContaining({ assemblyName: 'genomeC', refName: 'cctg1' }),
  ])
})
