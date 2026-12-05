import { createJbApi } from '@jbrowse/app-core'
import PluginManager from '@jbrowse/core/PluginManager'

import corePlugins from '../corePlugins.ts'
import rootModelFactory from '../rootModel/rootModel.ts'
import sessionModelFactory from '../sessionModel/sessionModel.ts'

import type { LinearFeatureBaseDisplayModel } from '@jbrowse/plugin-features/LinearBasicDisplay/baseStateModel'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

jest.mock('../makeWorkerInstance.ts', () => ({
  __esModule: true,
  default: () => {},
}))
jest.mock('../ipc.ts', () => ({ invokeIpc: jest.fn() }))

function appWithGeneTrack() {
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
  pluginManager.createPluggableElements()
  const root = rootModelFactory({ pluginManager, sessionModelFactory }).create(
    {
      jbrowse: {
        configuration: { rpc: { defaultDriver: 'MainThreadRpcDriver' } },
        assemblies: [
          {
            name: 'volvox',
            sequence: {
              type: 'ReferenceSequenceTrack',
              trackId: 'volvox_refseq',
              adapter: {
                type: 'FromConfigSequenceAdapter',
                features: [
                  { refName: 'ctgA', uniqueId: 'ctgA', start: 0, end: 1000 },
                ],
              },
            },
          },
        ],
        tracks: [
          {
            type: 'FeatureTrack',
            trackId: 'genes',
            assemblyNames: ['volvox'],
            adapter: { type: 'FromConfigAdapter', features: [] },
          },
        ],
      },
    },
    { pluginManager },
  )
  pluginManager.setRootModel(root)
  pluginManager.configure()
  root.setSession({ name: 'test' })
  root.session!.addView('LinearGenomeView', {})
  return createJbApi(pluginManager)
}

test('a feature track groups and colors through the two settings jb.help names, and describeSlots lists them', async () => {
  const jb = appWithGeneTrack()
  const view = jb.session.views[0] as LinearGenomeViewModel
  await view.launchTrack('genes')
  const track = view.getTrack('genes')!
  const display =
    track.activeDisplay as unknown as LinearFeatureBaseDisplayModel
  expect(
    display.applyDisplaySettings({
      facet: 'strand',
      encoding: {
        color: { field: 'gene_biotype', scale: { domain: ['protein_coding'] } },
      },
    }),
  ).toMatchObject({ applied: ['facet', 'encoding'], failed: [] })
  expect(display.plot).toMatchObject({
    facet: { field: 'strand' },
    encoding: {
      color: { field: 'gene_biotype', scale: { domain: ['protein_coding'] } },
    },
  })
  expect(jb.getConf(display, ['facet', 'field'])).toBe('strand')
  expect(jb.getConf(display, ['facet', 'sort'])).toEqual([])
  display.applyDisplaySettings({ facet: null })
  expect(display.plot.facet).toBeUndefined()
  expect(
    display.applyDisplaySettings({
      encoding: { color: { field: 'x', scale: { type: 'ld' } } },
    }).failed,
  ).toMatchObject([{ key: 'encoding' }])

  expect(jb.describeSlots(display.configuration, 'facet')).toMatchObject({
    type: 'SectionFacet',
    shorthand: { string: 'field' },
    slots: { field: 'featureField', sort: 'stringArray' },
  })
  expect(
    jb.describeSlots(display.configuration, 'encoding.color'),
  ).toMatchObject({ type: 'FeatureColor', shorthand: { string: 'field' } })
})
