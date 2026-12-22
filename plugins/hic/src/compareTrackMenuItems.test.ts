import PluginManager from '@jbrowse/core/PluginManager'
import { hydrateTrackConfig, setConf } from '@jbrowse/core/configuration'
import LinearGenomeViewPlugin from '@jbrowse/plugin-linear-genome-view'

import {
  comparableTracks,
  comparisonTrackConf,
  hicDataOf,
} from './compareTrackMenuItems.ts'
import HicPlugin from './index.ts'

import type { AbstractSessionModel } from '@jbrowse/core/util'

const hic = (trackId: string, assembly: string, uri: string) => ({
  trackId,
  type: 'HicTrack',
  name: trackId.toUpperCase(),
  assemblyNames: [assembly],
  adapter: { type: 'HicAdapter', uri },
})

const TREATED = hic('treated', 'hg38', 'treated.hic')
const UNTREATED = hic('untreated', 'GRCh38', 'untreated.hic')

function session(tracks: Record<string, unknown>[]) {
  return {
    tracks,
    assemblyManager: {
      getCanonicalAssemblyName: (name: string) =>
        name === 'GRCh38' ? 'hg38' : name,
    },
  } as unknown as AbstractSessionModel
}

test('offers the other Hi-C tracks on the same assembly, aliases included', () => {
  const offered = comparableTracks(
    session([
      TREATED,
      UNTREATED,
      hic('mouse', 'mm10', 'mouse.hic'),
      { trackId: 'genes', type: 'FeatureTrack', assemblyNames: ['hg38'] },
    ]),
    TREATED,
  )
  expect(offered.map(t => t.trackId)).toEqual(['untreated'])
})

test('a comparison offers nothing, and is offered to nothing', () => {
  const comparison = comparisonTrackConf(TREATED, UNTREATED, {})
  const tracks = [TREATED, UNTREATED, comparison, hic('hap1', 'hg38', 'h.hic')]
  expect(comparableTracks(session(tracks), comparison)).toEqual([])
  expect(
    comparableTracks(session(tracks), TREATED).map(t => t.trackId),
  ).toEqual(['untreated', 'hap1'])
})

test('the comparison track is this map over the other, as observed/control', () => {
  const conf = comparisonTrackConf(TREATED, UNTREATED, {})
  expect(conf).toMatchObject({
    type: 'HicTrack',
    name: 'TREATED / UNTREATED',
    assemblyNames: ['hg38'],
    adapter: {
      type: 'HicAdapter',
      uri: 'treated.hic',
      controlAdapter: { type: 'HicAdapter', uri: 'untreated.hic' },
    },
    displays: [
      {
        type: 'LinearHicDisplay',
        encoding: { color: 'observed/control' },
      },
    ],
  })
  expect(conf.displays[0]!.displayId).toBe(`${conf.trackId}-LinearHicDisplay`)
})

const pluginManager = new PluginManager([
  new LinearGenomeViewPlugin(),
  new HicPlugin(),
])
  .createPluggableElements()
  .configure()

test('the comparison reads its files with the normalization and resolution of the track it is of', () => {
  const data = { normalization: 'NONE', resolution: -1 }
  const filter = [{ field: 'observed', gte: 5 }]
  const raw = { ...TREATED, displayDefaults: { data, filter } }
  const [display] = comparisonTrackConf(
    raw,
    UNTREATED,
    hicDataOf(pluginManager, raw),
  ).displays
  expect(display).toMatchObject({
    data,
    encoding: { color: 'observed/control' },
  })
  expect(display).not.toHaveProperty('filter')
})

test('a normalization picked from the menu carries over too', () => {
  const shown = hydrateTrackConfig(pluginManager, TREATED)!
  const display = shown.displays.find(d => d.type === 'LinearHicDisplay')!
  setConf(display, ['data', 'normalization'], 'VC')
  expect(hicDataOf(pluginManager, shown)).toEqual({ normalization: 'VC' })
})

test('a track at its defaults carries nothing over', () => {
  expect(hicDataOf(pluginManager, UNTREATED)).toEqual({})
})
