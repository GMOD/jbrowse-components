import { createJbApi } from '@jbrowse/app-core'
import PluginManager from '@jbrowse/core/PluginManager'

import corePlugins from '../corePlugins.ts'
import rootModelFactory from '../rootModel/rootModel.ts'
import sessionModelFactory from '../sessionModel/sessionModel.ts'

import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

// What an agent reads off a mark display, as it reaches one through jb.
interface MarkPlotDisplay {
  configuration: AnyConfigurationModel
  plot: Record<string, unknown>
  autoscaleGroup: string | undefined
  plotProblems(plot: unknown): string[]
  applyPlot(draft: Record<string, unknown>): void
}

jest.mock('../makeWorkerInstance.ts', () => ({
  __esModule: true,
  default: () => {},
}))
jest.mock('../ipc.ts', () => ({ invokeIpc: jest.fn() }))

function appWithTwoScoreTracks() {
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
  pluginManager.createPluggableElements()
  const track = (trackId: string) => ({
    type: 'FeatureTrack',
    trackId,
    assemblyNames: ['volvox'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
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
        tracks: [track('a'), track('b')],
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

test('an agent reads a plot as JSON, checks a draft, and applies it to two tracks', async () => {
  const jb = appWithTwoScoreTracks()
  const view = jb.session.views[0] as LinearGenomeViewModel
  const settings = {
    type: 'LinearMarkDisplay',
    marks: [{ mark: 'bar', encoding: { y: 'score' } }],
  }
  await view.launchTrack('a', {}, settings)
  await view.launchTrack('b', {}, settings)
  const a = view.getTrack('a')!.activeDisplay as unknown as MarkPlotDisplay
  const b = view.getTrack('b')!.activeDisplay as unknown as MarkPlotDisplay

  expect(jb.describeSlots(a.configuration, 'marks')).toMatchObject({
    type: '[Mark]',
    slots: { mark: expect.stringMatching(/^MarkDef\b/) },
  })
  expect(
    jb.describeSlots(a.configuration, 'marks.encoding').slots,
  ).toHaveProperty('y')
  expect(jb.describeSlots(a.configuration, 'transform').oneOf).toEqual(
    expect.arrayContaining(['filter', 'bin', 'aggregate', 'coverage', 'mate']),
  )
  expect(jb.describeSlots(a.configuration, 'encoding')).toMatchObject({
    type: 'MarkDisplayEncoding',
    slots: { y: expect.any(String), color: expect.any(String) },
  })

  const plot = structuredClone(a.plot) as {
    marks: Record<string, unknown>[]
    encoding?: unknown
  }
  plot.marks.push({
    mark: 'bar',
    transform: [
      { type: 'bin', step: 'auto' },
      { type: 'aggregate', ops: [{ op: 'count' }] },
    ],
    minBpPerPx: 100,
  })
  plot.encoding = {
    y: { scale: { share: 'shared' }, axis: { title: 'Score' } },
  }
  expect(a.plotProblems(plot)).toEqual([])
  a.applyPlot(plot)
  b.applyPlot(plot)
  expect(b.plot).toEqual(a.plot)
  expect(a.plot).toMatchObject({
    marks: [{ encoding: { y: 'score' } }, { minBpPerPx: 100 }],
    encoding: { y: { scale: { share: 'shared' }, axis: { title: 'Score' } } },
  })
  expect(a.autoscaleGroup).toBe('shared')
})
