import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { createTestSessionAsync } from '@jbrowse/web/testUtils'

import type { LinearGenomeViewModel } from './index.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const kept = sequenceAssembly('kept', { ctgA: 100 })
const gone = sequenceAssembly('gone', { ctgA: 100 })
const jbrowseConfig = {
  assemblies: [kept, gone],
  tracks: [
    {
      type: 'FeatureTrack',
      trackId: 'genes',
      assemblyNames: ['gone'],
      adapter: { type: 'FromConfigAdapter', features: [] },
    },
  ],
}

function openSession(config: Record<string, unknown>, tracks: string[]) {
  return createTestSessionAsync({
    adminMode: true,
    jbrowseConfig: config,
    sessionSnapshot: {
      views: [
        {
          id: 'lgv',
          type: 'LinearGenomeView',
          displayedRegions: [
            { assemblyName: 'gone', refName: 'ctgA', start: 0, end: 100 },
          ],
          tracks: tracks.map(configuration =>
            configuration === 'genes'
              ? {
                  type: 'FeatureTrack',
                  configuration,
                  displays: [{ type: 'LinearBasicDisplay' }],
                }
              : {
                  type: 'ReferenceSequenceTrack',
                  configuration,
                  displays: [{ type: 'LinearReferenceSequenceDisplay' }],
                },
          ),
        },
      ],
    },
  })
}

const shown = (session: Awaited<ReturnType<typeof openSession>>) =>
  (session.views[0] as LinearGenomeViewModel).tracks.map(
    t => t.configuration.trackId,
  )

// what a dropped track, and a fetch for a genome since deleted, log
beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
})

// The sequence track's config is the assembly's, so left open it threw in every
// component reading it, and the whole page went.
test('deleting a genome closes its open sequence track and leaves the rest', async () => {
  const session = await openSession(jbrowseConfig, ['gone_refseq', 'genes'])
  expect(shown(session)).toEqual(['gone_refseq', 'genes'])
  // its files are read off the config the delete takes out
  await session.assemblyManager.waitForAssembly('gone')

  session.removeAssembly('gone')

  expect(shown(session)).toEqual(['genes'])
  expect(session.assemblyNames).toEqual(['kept'])
  expect(getSnapshot(session.views[0]!)).toHaveProperty('tracks.length', 1)
})

// the history snapshots the session alone, so the config's half of the delete
// is undone by the step
test('undoing the delete puts the genome and its sequence track back, and redo deletes both again', async () => {
  const session = await openSession(
    { ...jbrowseConfig, assemblies: [gone, kept] },
    ['gone_refseq', 'genes'],
  )
  await session.assemblyManager.waitForAssembly('gone')
  const history = session.history!

  session.removeAssembly('gone')
  history.undo()
  expect(session.assemblyNames).toEqual(['gone', 'kept'])
  expect(shown(session)).toEqual(['gone_refseq', 'genes'])

  await session.assemblyManager.waitForAssembly('gone')
  history.redo()
  expect(session.assemblyNames).toEqual(['kept'])
  expect(shown(session)).toEqual(['genes'])
})

test("a session saved with a deleted genome's sequence track opens without it", async () => {
  const session = await openSession({ ...jbrowseConfig, assemblies: [kept] }, [
    'gone_refseq',
    'genes',
  ])
  expect(shown(session)).toEqual(['genes'])
  expect(session.snackbarMessages.map(m => m.message)).toEqual([
    'Removed 1 track that could not be loaded: gone_refseq',
  ])
})
