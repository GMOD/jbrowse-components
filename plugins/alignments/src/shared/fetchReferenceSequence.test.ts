import PluginManager from '@jbrowse/core/PluginManager'

import ConfigPlugin from '../../../config/src/index.ts'
import { fetchReferenceSequence } from './fetchReferenceSequence.ts'

test('a reference starting past the read keeps its bases at their positions', async () => {
  const pluginManager = new PluginManager([new ConfigPlugin()])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const { regionSequence, regionSequenceStart } = await fetchReferenceSequence({
    pluginManager,
    sessionId: 'test',
    sequenceAdapter: {
      type: 'FromConfigSequenceAdapter',
      features: [
        { uniqueId: 'one', refName: 'ctgA', start: 5, end: 9, seq: 'ACGT' },
      ],
    },
    region: { assemblyName: 'volvox', refName: 'ctgA', start: 4, end: 9 },
    featuresArray: [],
  })
  expect(regionSequence!.slice(5 - regionSequenceStart)).toBe('ACGT')
})
