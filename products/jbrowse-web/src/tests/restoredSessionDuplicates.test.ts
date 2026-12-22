import { readConfObject } from '@jbrowse/core/configuration'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import {
  createTestSession,
  createTestSessionAsync,
} from '@jbrowse/web/testUtils'

import type { WebSessionModel } from '../sessionModel/index.ts'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// A config can gain an assembly or connection after a session holding its own
// copy was saved. The name is an MST identifier, so a session restored with
// both made every assembly lookup throw, unrelated ones included.
function assembly(name: string, trackId = `${name}-ref`) {
  return {
    name,
    sequence: {
      trackId,
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          {
            refName: 'ctgA',
            uniqueId: 'ctgA',
            start: 0,
            end: 10,
            seq: 'aaaaaaaaaa',
          },
        ],
      },
    },
  }
}

const connection = {
  type: 'JB2TrackHubConnection',
  connectionId: 'conn1',
  name: 'conn1',
  configJsonLocation: {
    uri: 'http://localhost/hub.json',
    locationType: 'UriLocation',
  },
}

const messages = (session: WebSessionModel) =>
  session.snackbarMessages.map(m => m.message)

async function expectHealthy(session: WebSessionModel) {
  const { assemblyManager } = session
  expect(assemblyManager.assemblyNamesList).toEqual(['mine', 'other'])
  expect(assemblyManager.get('mine')?.name).toBe('mine')
  const other = await assemblyManager.waitForAssembly('other')
  expect(other?.regions).toHaveLength(1)
}

test.each(['sessionAssemblies', 'temporaryAssemblies'] as const)(
  "%s: the config's copy of an assembly is the one kept",
  async key => {
    const session = createTestSession({
      jbrowseConfig: { assemblies: [assembly('mine'), assembly('other')] },
      sessionSnapshot: {
        [key]: [assembly('mine', 'mine-1700000000000')],
      },
    })

    expect(session[key]).toHaveLength(0)
    await expectHealthy(session)
    expect(messages(session)).toEqual([])
  },
)

test("an open sequence track and its edits move to the config's copy", async () => {
  const saved = await createTestSessionAsync({
    jbrowseConfig: { assemblies: [assembly('other')] },
    sessionSnapshot: {
      sessionAssemblies: [assembly('mine', 'mine-1700000000000')],
    },
  })
  const view = saved.addView('LinearGenomeView', {}) as LinearGenomeViewModel
  view.setWidth(800)
  await saved.assemblyManager.waitForAssembly('mine')
  view.setDisplayedRegions([
    { assemblyName: 'mine', refName: 'ctgA', start: 0, end: 10 },
  ])
  await view.launchTrack('mine-1700000000000', { settings: { height: 77 } })
  saved.updateTrackConfiguration({
    ...getSnapshot<{ trackId: string }>(view.tracks[0]!.configuration),
    name: 'Renamed',
  })

  const session = await createTestSessionAsync({
    jbrowseConfig: { assemblies: [assembly('mine'), assembly('other')] },
    sessionSnapshot: { ...getSnapshot<Record<string, unknown>>(saved) },
  })

  await expectHealthy(session)
  const [track] = (session.views[0] as LinearGenomeViewModel).tracks
  expect(track!.configuration.trackId).toBe('mine-ref')
  expect(readConfObject(track!.configuration, 'name')).toBe('Renamed')
  expect(track!.displays[0]!.height).toBe(77)
  expect(messages(session)).toEqual([])
})

test("a connection the config also has is the config's", () => {
  const session = createTestSession({
    jbrowseConfig: { connections: [connection] },
    sessionSnapshot: { sessionConnections: [connection] },
  })

  expect(session.sessionConnections).toHaveLength(0)
  expect(session.connections).toHaveLength(1)
  // given tracks, so it does not fetch
  session.makeConnection(session.connections[0]!, {
    tracks: [{ type: 'FeatureTrack', trackId: 'hub1', name: 'Hub 1' }],
  })
  expect(session.connectionInstances[0]!.connectionId).toBe('conn1')
  expect(messages(session)).toEqual([])
})
