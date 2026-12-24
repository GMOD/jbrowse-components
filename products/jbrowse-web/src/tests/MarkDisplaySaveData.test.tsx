import { getConf } from '@jbrowse/core/configuration'
import { dedupe } from '@jbrowse/core/util'
import { fireEvent, waitFor } from '@testing-library/react'

import hbvConfig from '../../test_data/hbv/config.json' with { type: 'json' }
import {
  createView,
  doBeforeEach,
  findDisplayPainted,
  hts,
  setup,
  volvoxConfigWithTracks,
} from './util.tsx'

import type { ExportReadOptions } from '@jbrowse/core/pluggableElementTypes/models'
import type { Feature } from '@jbrowse/core/util'

setup()

const timeout = 20000

interface MarkProbe {
  rpcDataMap: ReadonlyMap<
    number,
    { layers: { x: Uint32Array; x2: Uint32Array }[] }
  >
  exportedFeatures: (
    features: Feature[],
    reads?: ExportReadOptions,
  ) => Promise<Feature[]>
}

// A plot with a step, so the worker reads the file again and answers by id.
const marksDisplay = (trackId: string, filter: object[] = []) => ({
  type: 'LinearMarkDisplay',
  displayId: `${trackId}-marks`,
  marks: [{ mark: 'rect', transform: [{ type: 'pileup' }, ...filter] }],
})

const EVEN_START = [
  { type: 'filter', expr: "jexl:get(feature,'start') % 2 == 0" },
]

async function savedFrom({
  view,
  session,
}: Awaited<ReturnType<typeof createView>>) {
  const track = view.tracks[0]!
  const read = dedupe(
    await session.rpcManager.call('test', 'CoreGetFeatures', {
      adapterConfig: getConf(track, ['adapter']),
      regions: view.visibleRegions,
      opts: { wholeAcrossOrigin: true },
    }),
    f => f.id(),
  )
  const display = track.displays[0] as unknown as MarkProbe
  const saved = await display.exportedFeatures(read, {
    wholeAcrossOrigin: true,
  })
  return { read, saved, display }
}

test.each(['volvox_bam', 'volvox_test_vcf', 'gff3tabix_genes'])(
  'the records of %s a step leaves on screen are the ones saved',
  async trackId => {
    doBeforeEach()
    const base = volvoxConfigWithTracks([trackId])
    const opened = await createView({
      ...base,
      tracks: base.tracks.map(t => ({
        ...t,
        displays: [marksDisplay(trackId, EVEN_START)],
      })),
    })
    const { view, findByTestId } = opened
    view.setNewView(20, 0)
    fireEvent.click(await findByTestId(hts(trackId), {}, { timeout }))
    await findDisplayPainted('mark-display', { timeout })
    const { read, saved, display } = await savedFrom(opened)
    const { start, end } = view.visibleRegions[0]!
    const { x, x2 } = display.rpcDataMap.get(0)!.layers[0]!
    const drawn = [...x]
      .map((s, i) => [s, x2[i]!] as const)
      .filter(([s, e]) => e > start && s < end)
      .sort((a, b) => a[0] - b[0])
    expect(drawn.length).toBeGreaterThan(1)
    expect(read.length).toBeGreaterThan(drawn.length)
    expect(
      saved
        .map(f => [f.get('start'), f.get('end')] as const)
        .sort((a, b) => a[0] - b[0]),
    ).toEqual(drawn)
  },
  40000,
)

test('a gene crossing a circular origin is saved whole, and once', async () => {
  doBeforeEach(str =>
    require.resolve(`../../test_data/hbv/${str.split('/').at(-1)}`),
  )
  const opened = await createView({
    ...hbvConfig,
    tracks: hbvConfig.tracks.map(({ displayDefaults, ...t }) => ({
      ...t,
      displays: [marksDisplay(t.trackId)],
    })),
    defaultSession: {
      name: 'circular',
      views: [{ id: 'lgv', type: 'LinearGenomeView' }],
    },
  })
  const { view, session } = opened
  const assembly = await session.assemblyManager.waitForAssembly('hbv')
  const { refName, end } = assembly!.regions![0]!
  view.setDisplayedRegions([
    { assemblyName: 'hbv', refName, start: 2000, end },
    { assemblyName: 'hbv', refName, start: 0, end: 2000 },
  ])
  view.showAllRegions()
  view.showTrack('hbv_genes')
  await findDisplayPainted('mark-display', { timeout })
  await waitFor(() => {
    expect(view.visibleRegions).toHaveLength(2)
  })
  const { read, saved } = await savedFrom(opened)
  const crossing = read.filter(f => f.get('end') > end)
  expect(crossing.length).toBeGreaterThan(0)
  expect(saved.map(f => f.id())).toEqual(read.map(f => f.id()))
}, 40000)
