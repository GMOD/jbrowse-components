import { stripTrackIds } from '@jbrowse/core/util'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { createTestSession } from '@jbrowse/web/testUtils'

import { tracksOf } from '../../../linear-genome-view/src/LinearGenomeView/rExport/exportLinearView.ts'

import type { BreakpointViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

interface PileupDisplay {
  height: number
  setHeight: (height: number) => number
  resizeHeight: (distance: number) => number
  setShowPileup: (show: boolean) => void
  applyDisplaySettings: (settings: Record<string, unknown>) => {
    applied: string[]
    failed: { key: string }[]
  }
}

const ROW = { assembly: 'volvox', loc: 'ctgA:1-1000' }

function sessionWithReads(height?: number) {
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('volvox', { ctgA: 10_000 }))
  session.addTrackConf({
    trackId: 'reads',
    type: 'AlignmentsTrack',
    name: 'reads',
    assemblyNames: ['volvox'],
    adapter: { type: 'BamAdapter', uri: 'https://example.com/reads.bam' },
    ...(height && {
      displays: [
        {
          type: 'LinearAlignmentsDisplay',
          displayId: 'reads-LinearAlignmentsDisplay',
          height,
        },
      ],
    }),
  })
  return session
}

// One track in both panels, each opened with its own settings.
async function openPanels(
  session: ReturnType<typeof sessionWithReads>,
  settings: Record<string, unknown>[] = [{}, {}],
  trackId = 'reads',
) {
  const view = (await session.launchView('BreakpointSplitView', {
    views: settings.map(() => ROW),
  })) as BreakpointViewModel
  for (const [i, row] of view.views.entries()) {
    await row.launchTrack(trackId, { settings: settings[i] })
  }
  const tracks = view.views.map(row => row.tracks[0]!)
  return {
    view,
    tracks,
    panels: tracks.map(t => t.displays[0] as unknown as PileupDisplay),
  }
}

test('a drag resizes the panel it is on, and no other view of the track', async () => {
  const session = sessionWithReads()
  const lgv = await session.launchView('LinearGenomeView', ROW)
  await lgv.launchTrack('reads')
  const plain = lgv.tracks[0]!.displays[0] as unknown as PileupDisplay
  const { panels } = await openPanels(session)
  const [upper, lower] = panels
  expect(upper!.resizeHeight(-80)).toBe(-80)
  expect(panels.map(p => p.height)).toEqual([170, 250])
  lower!.setHeight(300)
  expect(panels.map(p => p.height)).toEqual([170, 300])
  expect(plain.height).toBe(250)
})

test('a panel opens at the height its own launch states', async () => {
  const { panels } = await openPanels(sessionWithReads(), [
    { height: 140 },
    { height: 200 },
  ])
  expect(panels.map(p => p.height)).toEqual([140, 200])
})

test('a height applied to a panel is its own, and null returns it to its default', async () => {
  const session = sessionWithReads()
  const { panels } = await openPanels(session)
  const [upper] = panels
  expect(upper!.applyDisplaySettings({ height: 140 }).applied).toEqual([
    'height',
  ])
  expect(panels.map(p => p.height)).toEqual([140, 250])
  expect(upper!.applyDisplaySettings({ height: 'tall' }).failed).toMatchObject([
    { key: 'height' },
  ])
  expect(upper!.height).toBe(140)
  upper!.applyDisplaySettings({ height: null })
  expect(panels.map(p => p.height)).toEqual([250, 250])
})

test('null on a panel holding a height leaves the height the track states', async () => {
  const { panels } = await openPanels(sessionWithReads(300))
  panels[0]!.setHeight(140)
  expect(panels.map(p => p.height)).toEqual([140, 300])
  panels[0]!.applyDisplaySettings({ height: null })
  expect(panels.map(p => p.height)).toEqual([300, 300])
})

test('a panel height is ignored outside a split view, where a drag goes to the track', async () => {
  const session = sessionWithReads()
  const lgv = await session.launchView('LinearGenomeView', ROW)
  await lgv.launchTrack('reads', { settings: { panelHeight: 140 } })
  const display = lgv.tracks[0]!.displays[0] as unknown as PileupDisplay
  expect(display.height).toBe(250)
  display.resizeHeight(50)
  expect(display.height).toBe(300)
})

test('the R export of a dragged panel states its height', async () => {
  const { view, panels } = await openPanels(sessionWithReads())
  panels[0]!.setHeight(140)
  const [upper, lower] = view.views.map(row => tracksOf(row)[0]!)
  expect(upper).toMatchObject({ height: 140, display: { height: 140 } })
  expect(lower!.height).toBeUndefined()
  expect(lower!.display).not.toHaveProperty('height')
})

test('hiding the pileup gives its room back in every panel nobody sized, and in no linear view', async () => {
  const session = sessionWithReads()
  const lgv = await session.launchView('LinearGenomeView', ROW)
  await lgv.launchTrack('reads')
  const plain = lgv.tracks[0]!.displays[0] as unknown as PileupDisplay
  const { panels } = await openPanels(session)
  const [upper] = panels
  upper!.setHeight(180)
  upper!.setShowPileup(false)
  expect(panels.map(p => p.height)).toEqual([180, 100])
  expect(plain.height).toBe(250)
  upper!.setShowPileup(true)
  expect(panels.map(p => p.height)).toEqual([180, 250])
})

test('a saved session restores each panel, and a view launched from one takes no height', async () => {
  const session = sessionWithReads()
  const { view } = await openPanels(session, [{ height: 140 }, { height: 200 }])
  const { id: _view, ...saved } = getSnapshot(view) as Record<string, unknown>
  const restored = session.addView(
    'BreakpointSplitView',
    JSON.parse(JSON.stringify(saved)),
  ) as BreakpointViewModel
  expect(
    restored.views.map(row => row.tracks[0]!.activeDisplay.height),
  ).toEqual([140, 200])

  const alone = session.addView('LinearGenomeView', {
    tracks: stripTrackIds(getSnapshot(view.views[0]!.tracks)),
  }) as BreakpointViewModel['views'][number]
  expect(alone.tracks[0]!.activeDisplay.height).toBe(250)
})

test('Reset track settings is offered on a dragged panel and returns it', async () => {
  const session = sessionWithReads()
  const { view, tracks, panels } = await openPanels(session)
  const resetItem = () =>
    session
      .getTrackActions(tracks[0]!.configuration, view.views[0])
      .find(item => 'label' in item && item.label === 'Reset track settings')
  expect(resetItem()).toBeUndefined()
  panels[0]!.setHeight(140)
  const item = resetItem()
  if (item && 'onClick' in item) {
    ;(item.onClick as () => void)()
  }
  expect(panels.map(p => p.height)).toEqual([250, 250])
})

test('a configured sequence track grows in each panel to the rows turned on', async () => {
  const session = createTestSession()
  const conf = sequenceAssembly('volvox', { ctgA: 10_000 })
  session.addAssemblyConf({
    ...conf,
    sequence: {
      ...conf.sequence,
      displays: [
        {
          type: 'LinearReferenceSequenceDisplay',
          displayId: `${conf.sequence.trackId}-LinearReferenceSequenceDisplay`,
          height: 40,
          translation: { show: false },
        },
      ],
    },
  })
  const { panels } = await openPanels(session, [{}, {}], conf.sequence.trackId)
  expect(panels.map(p => p.height)).toEqual([40, 40])
  ;(
    panels[0] as unknown as { toggleShowTranslation: () => void }
  ).toggleShowTranslation()
  const [upper, lower] = panels.map(p => p.height)
  expect(upper).toBeGreaterThan(100)
  expect(lower).toBe(upper)
})

test('a sequence track is dragged by the panel too', async () => {
  const session = sessionWithReads()
  const view = (await session.launchView('BreakpointSplitView', {
    views: [ROW, ROW],
  })) as BreakpointViewModel
  const { trackId } = session.assemblies[0]!.sequence as { trackId: string }
  for (const row of view.views) {
    await row.launchTrack(trackId)
  }
  const [upper, lower] = view.views.map(
    row => row.tracks[0]!.displays[0] as unknown as PileupDisplay,
  )
  const opened = lower!.height
  upper!.setHeight(opened + 40)
  expect([upper!.height, lower!.height]).toEqual([opened + 40, opened])
})

// One track of each kind of `height` slot: unset, and with a default.
test.each([
  ['reads', { type: 'AlignmentsTrack', adapter: { type: 'BamAdapter' } }, 250],
  ['genes', { type: 'FeatureTrack', adapter: { type: 'Gff3Adapter' } }, 100],
  [
    'signal',
    { type: 'QuantitativeTrack', adapter: { type: 'BigWigAdapter' } },
    100,
  ],
])(
  'a height dragged on %s in a linear view stays out of the split view',
  async (trackId, conf, opened) => {
    const session = createTestSession()
    session.addAssemblyConf(sequenceAssembly('volvox', { ctgA: 10_000 }))
    session.addTrackConf({
      ...conf,
      trackId,
      name: trackId,
      assemblyNames: ['volvox'],
      adapter: { ...conf.adapter, uri: `https://example.com/${trackId}` },
    })
    const lgv = await session.launchView('LinearGenomeView', ROW)
    await lgv.launchTrack(trackId)
    const plain = lgv.tracks[0]!.displays[0] as unknown as PileupDisplay
    plain.setHeight(400)
    const { panels } = await openPanels(session, [{}, {}], trackId)
    expect(panels.map(p => p.height)).toEqual([opened, opened])
    plain.setHeight(500)
    expect(panels.map(p => p.height)).toEqual([opened, opened])
    panels[0]!.setHeight(140)
    expect(panels.map(p => p.height)).toEqual([140, opened])
    expect(plain.height).toBe(500)
  },
)

test('the R export of a panel states no height a linear view was dragged to', async () => {
  const session = sessionWithReads()
  const lgv = await session.launchView('LinearGenomeView', ROW)
  await lgv.launchTrack('reads')
  ;(lgv.tracks[0]!.displays[0] as unknown as PileupDisplay).setHeight(400)
  const { view } = await openPanels(session)
  expect(tracksOf(lgv)[0]).toMatchObject({
    height: 400,
    display: { height: 400 },
  })
  const [panel] = tracksOf(view.views[0]!)
  expect(panel!.height).toBeUndefined()
  expect(panel!.display).not.toHaveProperty('height')
})
