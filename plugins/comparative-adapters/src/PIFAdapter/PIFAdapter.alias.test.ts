import PluginManager from '@jbrowse/core/PluginManager'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import SyntenyTrackF from '../SyntenyTrack/index.tsx'
import { registerComparativeAdapters } from '../registerComparativeAdapters.ts'

// v4 registered this adapter as PairwiseIndexedPAFAdapter, and hosted v4
// configs still say so
test('a track spelling the v4 adapter name loads as PIFAdapter', () => {
  const pluginManager = new PluginManager()
  registerComparativeAdapters(pluginManager)
  SyntenyTrackF(pluginManager)
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const conf = pluginManager.getTrackType('SyntenyTrack').configSchema.create(
    {
      trackId: 'v4',
      type: 'SyntenyTrack',
      assemblyNames: ['hg19', 'hg38'],
      adapter: {
        type: 'PairwiseIndexedPAFAdapter',
        uri: 'aln.pif.gz',
        assemblyNames: ['hg19', 'hg38'],
      },
    },
    { pluginManager },
  )
  expect(getSnapshot(conf).adapter).toMatchObject({
    type: 'PIFAdapter',
    pifGzLocation: { uri: 'aln.pif.gz' },
  })
  expect(pluginManager.getAdapterType('PairwiseIndexedPAFAdapter').name).toBe(
    'PIFAdapter',
  )
})
