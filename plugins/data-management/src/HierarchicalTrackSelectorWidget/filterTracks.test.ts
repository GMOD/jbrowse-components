import { filterTracks } from '@jbrowse/core/util/tracks'
import { createTestSession } from '@jbrowse/web/testUtils'

import type { HierarchicalTrackSelectorModel } from './model.ts'

type TestSession = ReturnType<typeof createTestSession>

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

function assemblyConf(name: string, aliases?: string[]) {
  return {
    name,
    aliases,
    sequence: {
      trackId: `${name}-seq`,
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          { refName: 'ctgA', uniqueId: 'firstId', start: 0, end: 10, seq: 'c' },
        ],
      },
    },
  }
}

function trackConf(trackId: string, assemblyNames: string[]) {
  return {
    trackId,
    name: trackId,
    type: 'FeatureTrack',
    assemblyNames,
    adapter: { type: 'FromConfigAdapter', features: [] },
  }
}

function selectorFor(session: TestSession, assemblyName: string) {
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [{ assemblyName, refName: 'ctgA', start: 0, end: 1000 }],
  })
  return view.activateTrackSelector() as HierarchicalTrackSelectorModel
}

function trackIds(model: HierarchicalTrackSelectorModel) {
  return model.allTracks
    .flatMap(g => g.tracks.map(t => t.conf.trackId))
    .toSorted()
}

// dropping an unresolvable name left the view with no assemblies at all, and
// the "view declares no assemblies" escape hatch then let every track in the
// session through — a view on a missing assembly listed other assemblies'
// tracks instead of none of them
test('a view on an assembly the session lacks offers no tracks', async () => {
  const session = createTestSession({ adminMode: true })
  session.addAssemblyConf(assemblyConf('volMyt1'))
  session.addSessionTrackConf(trackConf('vt', ['volMyt1']))

  expect(trackIds(selectorFor(session, 'ghost'))).toEqual([])
  expect(trackIds(selectorFor(session, 'volMyt1'))).toEqual([
    'volMyt1-seq',
    'vt',
  ])
})

test('a track configured against an assembly alias still matches', async () => {
  const session = createTestSession({ adminMode: true })
  session.addAssemblyConf(assemblyConf('GRCh38', ['hg38']))
  session.addSessionTrackConf(trackConf('aliased', ['hg38']))

  expect(trackIds(selectorFor(session, 'GRCh38'))).toEqual([
    'GRCh38-seq',
    'aliased',
  ])
})

// the track table reads allTrackConfigurations; connection tracks used to
// reach it without going through filterTracks, so a connection's tracks for
// another assembly were listed (and turnable on) beside the config's filtered
// ones
test('a connection track for another assembly reaches neither selector', async () => {
  const session = createTestSession({
    adminMode: true,
    jbrowseConfig: {
      connections: [
        {
          connectionId: 'conn1',
          type: 'JBrowse1Connection',
          name: 'Conn',
          assemblyNames: ['other1'],
        },
      ],
    },
  })
  session.addAssemblyConf(assemblyConf('volMyt1'))
  session.addAssemblyConf(assemblyConf('other1'))
  // tracks in the initial snapshot, so the connection counts as live without
  // its connect() reaching for a URL
  session.makeConnection(session.connections[0]!, {
    tracks: [
      trackConf('otherAsmTrack', ['other1']),
      trackConf('sharedTrack', ['volMyt1']),
    ],
  })
  const model = selectorFor(session, 'volMyt1')

  expect(trackIds(model)).toEqual(['sharedTrack', 'volMyt1-seq'])
  expect(model.allTrackConfigurations.map(t => t.trackId).toSorted()).toEqual([
    'sharedTrack',
    'volMyt1-seq',
  ])
})

// opening a track counts each genome, so offering one has to
test('between a genome and itself, a track between it and another is not offered', async () => {
  const session = createTestSession({ adminMode: true })
  for (const name of ['grape', 'peach']) {
    session.addAssemblyConf(assemblyConf(name))
  }
  const synteny = (trackId: string, assemblyNames: string[]) => ({
    trackId,
    name: trackId,
    type: 'SyntenyTrack',
    assemblyNames,
    adapter: {
      type: 'PAFAdapter',
      assemblyNames,
      pafLocation: { uri: 'x.paf', locationType: 'UriLocation' },
    },
  })
  const tracks = [
    synteny('self', ['grape', 'grape']),
    synteny('named_once', ['grape']),
    synteny('pair', ['grape', 'peach']),
  ].flatMap(conf => session.addSessionTrackConf(conf) ?? [])
  const view = await session.launchView('DotplotView', {})
  const offered = (assemblyNames: string[]) =>
    filterTracks(tracks, { view, assemblyNames }).map(conf => conf.trackId)
  expect(offered(['grape', 'grape'])).toEqual(['self', 'named_once'])
  expect(offered(['grape', 'peach'])).toEqual(['pair'])
})
