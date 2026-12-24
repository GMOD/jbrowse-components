import { isSessionModelWithConnectionEditing } from '@jbrowse/core/util'

import createViewState, { createViewStateAsync } from './createViewState.ts'
import { getSessionSnapshot } from './sessionUrl.ts'

import type { HierarchicalTrackSelectorModel } from '@jbrowse/plugin-data-management'

// The track selector offers "Add connection" wherever this guard passes, so the
// embedded config has to hold the connection it then adds.
test('an embedded session adds and deletes a connection in its config', () => {
  const { session } = createViewState({
    assembly: {
      name: 'volvox',
      uri: 'https://jbrowse.org/genomes/volvox/volvox.2bit',
    },
  })
  expect(isSessionModelWithConnectionEditing(session)).toBe(true)

  const conf = session.addConnectionConf({
    type: 'UCSCTrackHubConnection',
    connectionId: 'hub',
    name: 'hub',
  })
  const again = session.addConnectionConf({
    type: 'UCSCTrackHubConnection',
    connectionId: 'hub',
    name: 'hub',
  })
  expect(again).toBe(conf)
  expect(session.jbrowse.connections.map(c => c.connectionId)).toEqual(['hub'])

  session.deleteConnection(conf)
  expect(session.jbrowse.connections).toHaveLength(0)
})

test('the track selector offers to delete a connection an embedded session added', () => {
  const { session } = createViewState({
    assembly: {
      name: 'volvox',
      uri: 'https://jbrowse.org/genomes/volvox/volvox.2bit',
    },
  })
  const conf = session.addConnectionConf({
    type: 'UCSCTrackHubConnection',
    connectionId: 'hub',
    name: 'hub',
  })
  const selector =
    session.view.activateTrackSelector() as HierarchicalTrackSelectorModel

  expect(selector.removableConnection('connection-hub')).toBe(conf)
})

test("a saved session holds the open hub track, not the hub's whole list", async () => {
  const assembly = {
    name: 'volvox',
    uri: 'https://jbrowse.org/genomes/volvox/volvox.2bit',
  }
  const state = createViewState({ assembly })
  const { session } = state
  const conf = session.addConnectionConf({
    type: 'UCSCTrackHubConnection',
    connectionId: 'hub',
    name: 'hub',
  })
  session.makeConnection(conf, {
    tracks: ['opened', 'unopened'].map(trackId => ({
      type: 'FeatureTrack',
      trackId,
      name: trackId,
      assemblyNames: ['volvox'],
      adapter: { type: 'FromConfigAdapter', features: [] },
    })),
  })
  await session.view.launchTrack('opened')

  const saved = getSessionSnapshot(state)
  expect(JSON.stringify(saved)).not.toContain('unopened')

  const restored = await createViewStateAsync({ assembly, session: saved })
  expect(
    restored.session.view.tracks.map(t => t.configuration.trackId),
  ).toEqual(['opened'])
  expect(restored.session.snackbarMessages).toHaveLength(0)
})
