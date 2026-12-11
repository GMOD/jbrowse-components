import PluginManager from '@jbrowse/core/PluginManager'
import { readConfObject } from '@jbrowse/core/configuration'

import ComparativeAdaptersPlugin from '../index.ts'

function blockAssemblies(adapter: Record<string, unknown>) {
  const pluginManager = new PluginManager([new ComparativeAdaptersPlugin()])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const track = pluginManager.pluggableConfigSchemaType('track').create(
    {
      type: 'SyntenyTrack',
      trackId: 't',
      assemblyNames: ['tauschii', 'wheat', 'durum'],
      adapter: {
        type: 'MCScanBlocksAdapter',
        uri: 'tauschii.blocks.gz',
        bedLocations: ['tauschii.bed', 'wheat.bed', 'durum.bed'],
        ...adapter,
      },
    },
    { pluginManager },
  )
  return readConfObject(track.adapter, 'blockAssemblies')
}

test("an unset blockAssemblies is the track's assemblyNames", () => {
  expect(blockAssemblies({})).toEqual(['tauschii', 'wheat', 'durum'])
})

test('an explicit blockAssemblies stays, a genome in two columns included', () => {
  expect(
    blockAssemblies({ blockAssemblies: ['wheat', 'wheat', 'tauschii'] }),
  ).toEqual(['wheat', 'wheat', 'tauschii'])
})
