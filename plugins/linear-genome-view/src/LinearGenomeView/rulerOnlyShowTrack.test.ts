import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import { showInitTracks } from './afterAttach.ts'

import type { LinearGenomeViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const assemblyConf = {
  name: 'volMyt1',
  sequence: {
    trackId: 'sequenceConfigId',
    type: 'ReferenceSequenceTrack',
    adapter: {
      type: 'FromConfigSequenceAdapter',
      features: [
        {
          refName: 'ctgA',
          uniqueId: 'firstId',
          start: 0,
          end: 1000,
          seq: 'cattgttgcg'.repeat(100),
        },
      ],
    },
  },
}

function trackConf(trackId: string) {
  return {
    trackId,
    name: trackId,
    type: 'FeatureTrack',
    assemblyNames: ['volMyt1'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  }
}

function openView(snap: Record<string, unknown>) {
  const session = createTestSession()
  session.addAssemblyConf(assemblyConf)
  session.addSessionTrackConf(trackConf('genes'))
  session.addSessionTrackConf(trackConf('repeats'))
  return session.addView('LinearGenomeView', snap) as LinearGenomeViewModel
}

const rulerOnly = {
  scalebarOnly: true,
  displayedRegions: [
    { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volMyt1' },
  ],
}

// a ruler-only view draws no tracks, so a track shown on one has to open it
test.each(['launchTrack', 'toggleTrack', 'launchToggleTrack'] as const)(
  '%s opens a ruler-only view',
  async action => {
    const view = openView(rulerOnly)
    await view[action]('genes')
    await when(() => view.tracks.length === 1)

    expect(view.scalebarOnly).toBe(false)
  },
)

test('showing a track already open, or hiding one, leaves Show ruler only on', async () => {
  const view = openView({ ...rulerOnly, scalebarOnly: false })
  await view.launchTrack('genes')
  await view.launchTrack('repeats')
  view.setScalebarOnly(true)

  view.showTrack('genes')
  view.hideTrack('repeats')

  expect(view.tracks).toHaveLength(1)
  expect(view.scalebarOnly).toBe(true)
})

test('a spec that names tracks and scalebarOnly stays ruler only', async () => {
  const view = openView({
    assembly: 'volMyt1',
    loc: 'ctgA:1-500',
    tracks: ['genes'],
    scalebarOnly: true,
  })
  view.setWidth(800)
  await when(() => view.tracks.length === 1 && !view.launch)
  // its fetch lands before the test ends
  const display = view.tracks[0]!.activeDisplay as { displayPhase?: string }
  await when(() => display.displayPhase === 'ready')

  expect(view.scalebarOnly).toBe(true)
})

test('a track the reader shows while a launch loads its own opens the view', async () => {
  const view = openView(rulerOnly)
  const launch = showInitTracks(view, { tracks: ['genes'] }, () => false)
  await view.launchTrack('repeats')
  await launch

  expect(view.tracks).toHaveLength(2)
  expect(view.scalebarOnly).toBe(false)
})

test('a launch adds its tracks to a ruler-only view and leaves it ruler only', async () => {
  const view = openView(rulerOnly)
  await showInitTracks(view, { tracks: ['genes', 'repeats'] }, () => false)

  expect(view.tracks).toHaveLength(2)
  expect(view.scalebarOnly).toBe(true)
})

test('a launch replaced while its tracks load adds no more of them', async () => {
  const view = openView(rulerOnly)
  await showInitTracks(
    view,
    { tracks: ['genes', 'repeats'] },
    () => view.tracks.length > 0,
  )

  expect(view.tracks.map(t => t.configuration.trackId)).toEqual(['genes'])
  // the launch that replaces it reads this as where the view stands
  expect(view.scalebarOnly).toBe(true)
})

test('a track the reader shows during a launch since replaced opens the view', async () => {
  const view = openView(rulerOnly)
  let checks = 0
  await showInitTracks(view, { tracks: ['genes', 'other'] }, () => {
    checks += 1
    // genes is up, and the reader opens a track before the launch is replaced
    if (checks === 2) {
      view.showTrack('repeats')
    }
    return checks > 1
  })

  expect(view.tracks).toHaveLength(2)
  expect(view.scalebarOnly).toBe(false)
})
