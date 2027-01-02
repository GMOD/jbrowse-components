import { recordStep } from '@jbrowse/core/util/TimeTraveller'
import { genbankTracks } from '@jbrowse/core/util/assemblyConfigUtils'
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

describe('a genome opened from a GenBank file', () => {
  const genbankLocation = {
    locationType: 'LocalPathLocation' as const,
    localPath:
      require.resolve('../../../gff3/src/test_data/phiX174_NC_001422.1.gb'),
  }
  const conf = {
    name: 'plasmid',
    sequence: {
      type: 'ReferenceSequenceTrack' as const,
      trackId: 'plasmid-1',
      adapter: { type: 'GenbankSequenceAdapter' as const, genbankLocation },
    },
  }
  const byHand = {
    type: 'FeatureTrack',
    trackId: 'by_hand',
    name: 'by hand',
    assemblyNames: ['plasmid'],
    adapter: { type: 'GenbankAdapter', genbankLocation },
  }

  test.each([
    ['the config', true],
    ['the session', false],
  ])(
    'deleted from %s takes its feature track along, and one undo brings both back',
    async (_, adminMode) => {
      const session = await createTestSessionAsync({
        adminMode,
        jbrowseConfig,
        sessionSnapshot: {
          views: [{ id: 'lgv', type: 'LinearGenomeView' }],
        },
      })
      const history = session.history!
      session.addAssembly(conf)
      for (const track of [...genbankTracks([conf]), byHand]) {
        session.publishTrackConf(track)
      }
      const view = session.views[0] as LinearGenomeViewModel
      view.setDisplayedRegions([
        { assemblyName: 'plasmid', refName: 'NC_001422.1', start: 0, end: 100 },
      ])
      view.showTrack('plasmid-1-features')
      await session.assemblyManager.waitForAssembly('plasmid')
      // an entry of its own for what came before, which the delete follows
      recordStep(session.root, { redo: () => {}, undo: () => {} })
      const trackIds = () => session.tracks.map(t => t.trackId)
      const before = trackIds()
      expect(before).toContain('plasmid-1-features')

      session.removeAssembly('plasmid')
      expect(session.assemblyNames).not.toContain('plasmid')
      expect(trackIds()).toEqual(
        before.filter(id => id !== 'plasmid-1-features'),
      )
      expect(shown(session)).toEqual([])

      history.undo()
      expect(session.assemblyNames).toContain('plasmid')
      expect(trackIds()).toEqual(before)
      expect(shown(session)).toEqual(['plasmid-1-features'])
      await session.assemblyManager.waitForAssembly('plasmid')

      history.redo()
      expect(session.assemblyNames).not.toContain('plasmid')
      expect(trackIds()).toEqual(
        before.filter(id => id !== 'plasmid-1-features'),
      )
    },
  )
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
