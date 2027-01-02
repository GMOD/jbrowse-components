import { findMenuItem, sequenceAssembly } from '@jbrowse/display-test-utils'
import { getRoot, getSnapshot } from '@jbrowse/mobx-state-tree'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import type { CircularViewModel } from './model.ts'
import type TimeTraveller from '@jbrowse/core/util/TimeTraveller'
import type { Instance } from '@jbrowse/mobx-state-tree'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

function addAssemblyConf(
  session: ReturnType<typeof createTestSession>,
  name: string,
  refNames: string[],
) {
  session.addAssemblyConf({
    name,
    sequence: {
      trackId: `${name}_refseq`,
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: refNames.map(refName => ({
          refName,
          uniqueId: refName,
          start: 0,
          end: 16000,
          seq: 'a'.repeat(16000),
        })),
      },
    },
  })
}

async function setup(init: Record<string, unknown>, assemblies = ['volvox']) {
  const session = createTestSession()
  for (const name of assemblies) {
    addAssemblyConf(session, name, ['ctgA', 'ctgB'])
  }
  const view = (await session.launchView(
    'CircularView',
    init,
  )) as CircularViewModel
  view.setWidth(800)
  for (const name of assemblies) {
    await session.assemblyManager.waitForAssembly(name)
  }
  await when(() => view.displayedRegions.length > 0)
  return { session, view }
}

test('the height a first measure gives a restored view is no step to undo', async () => {
  const { session, view: launched } = await setup({ assembly: 'volvox' })
  const root = getRoot<{
    history: Instance<typeof TimeTraveller>
    session: { views: CircularViewModel[] }
    setSession: (snapshot: Record<string, unknown>) => void
  }>(session)
  root.setSession({
    name: 'restored',
    views: [
      {
        type: 'CircularView',
        displayedRegions: getSnapshot(launched).displayedRegions,
      },
    ],
  })
  const view = root.session.views[0]!
  const { height } = view

  view.setWidth(900)
  root.history.flushPendingRecord()

  expect(view.height).not.toBe(height)
  expect(root.history.canUndo).toBe(false)
})

test('regions restricts the circle, in the order given', async () => {
  const { view } = await setup({
    assembly: 'volvox',
    regions: ['ctgB'],
  })
  expect(view.displayedRegions.map(r => r.refName)).toEqual(['ctgB'])
})

// selectNamedRegions drops names that match nothing, so a typo used to hand
// setDisplayedRegions an empty list — which drops the view to its import form,
// with `init` already consumed and nothing left to rebuild the figure from
test('a regions list that matches nothing keeps the whole assembly', async () => {
  const { session, view } = await setup({
    assembly: 'volvox',
    regions: ['chrTypo'],
  })
  expect(view.displayedRegions.map(r => r.refName)).toEqual(['ctgA', 'ctgB'])
  expect(view.showImportForm).toBe(false)
  expect(
    session.snackbarMessages.map((m: { message: string }) => m.message),
  ).toEqual([expect.stringMatching(/regions matched nothing/)])
})

// init is transient once the figure exists: postProcessSnapshot strips it, so
// the drain has to have consumed it by the time regions are on the circle
test('a consumed init is cleared rather than re-applied on the next resize', async () => {
  const { view } = await setup({ assembly: 'volvox' })
  await when(() => view.pendingLaunch === undefined)

  view.zoomInButton()
  const { bpPerPx } = view
  view.setWidth(600)
  expect(view.bpPerPx).toBe(bpPerPx)
})

// The circle a synteny ribbon plot is drawn on: one genome's contigs, then the
// other's, in the order the launch named them. The view derives its
// `assemblyNames` from the regions, so nothing else has to be told.
test('two assemblies each contribute their slices, in the order named', async () => {
  const { view } = await setup({ assembly: ['volvox', 'volvox2'] }, [
    'volvox',
    'volvox2',
  ])
  expect(
    view.displayedRegions.map(r => `${r.assemblyName}:${r.refName}`),
  ).toEqual(['volvox:ctgA', 'volvox:ctgB', 'volvox2:ctgA', 'volvox2:ctgB'])
  expect(view.assemblyNames).toEqual(['volvox', 'volvox2'])
})

test('an assembly named twice draws each chromosome once', async () => {
  const { view } = await setup({ assembly: ['volvox', 'volvox'] })
  expect(
    view.displayedRegions.map(r => `${r.assemblyName}:${r.refName}`),
  ).toEqual(['volvox:ctgA', 'volvox:ctgB'])
})

test('an assembly named by its alias too draws each chromosome once', async () => {
  const session = createTestSession()
  session.addAssemblyConf({
    name: 'volvox',
    aliases: ['vvx'],
    sequence: {
      trackId: 'volvox_refseq',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: ['ctgA', 'ctgB'].map(refName => ({
          refName,
          uniqueId: refName,
          start: 0,
          end: 16000,
        })),
      },
    },
  })
  const view = (await session.launchView('CircularView', {
    assembly: ['volvox', 'vvx'],
  })) as CircularViewModel
  view.setWidth(800)
  await when(() => view.displayedRegions.length > 0)
  expect(
    view.displayedRegions.map(r => `${r.assemblyName}:${r.refName}`),
  ).toEqual(['volvox:ctgA', 'volvox:ctgB'])
})

test('regions restricts each assembly it names', async () => {
  const { view } = await setup(
    { assembly: ['volvox', 'volvox2'], regions: ['ctgB'] },
    ['volvox', 'volvox2'],
  )
  expect(
    view.displayedRegions.map(r => `${r.assemblyName}:${r.refName}`),
  ).toEqual(['volvox:ctgB', 'volvox2:ctgB'])
})

test('regions per assembly restricts only the ones it names', async () => {
  const { session, view } = await setup(
    {
      assembly: ['volvox', 'volvox2'],
      regions: [{ assembly: 'volvox2', refNames: ['ctgB'] }],
    },
    ['volvox', 'volvox2'],
  )
  expect(
    view.displayedRegions.map(r => `${r.assemblyName}:${r.refName}`),
  ).toEqual(['volvox:ctgA', 'volvox:ctgB', 'volvox2:ctgB'])
  expect(session.snackbarMessages).toEqual([])
})

// the launch is kept for a retry and the view lands on its import form, whose
// banner says why
test('an assembly with no regions reports it instead of dropping the launch', async () => {
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('empty', {}))
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const view = (await session.launchView('CircularView', {
    assembly: 'empty',
  })) as CircularViewModel
  view.setWidth(800)
  await when(() => !!view.error)
  expect(`${view.error}`).toMatch(/empty has no regions to display/)
  expect(view.showImportForm).toBe(true)
  expect(view.pendingAutoDiagonalize).toBe(false)
})

// the next launch may be another genome, which the last one's tracks do not
// cover
test('returning to the import form drops the tracks and the error', async () => {
  const session = createTestSession()
  addAssemblyConf(session, 'volvox', ['ctgA', 'ctgB'])
  session.addSessionTrackConf({
    trackId: 'sv',
    type: 'VariantTrack',
    assemblyNames: ['volvox'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  const view = (await session.launchView('CircularView', {
    assembly: 'volvox',
    tracks: ['sv'],
  })) as CircularViewModel
  view.setWidth(800)
  await when(() => view.tracks.length > 0)
  expect(findMenuItem(view.menuItems(), 'Export image...')).toBeDefined()
  view.setError(new Error('stale'))

  view.clearView()

  expect(view.tracks).toHaveLength(0)
  expect(view.displayedRegions).toHaveLength(0)
  expect(view.error).toBeUndefined()
  expect(view.showImportForm).toBe(true)
  expect(view.menuItems()).toEqual([])
})

test('returning to the import form drops the picks', async () => {
  const session = createTestSession()
  addAssemblyConf(session, 'volvox', ['ctgA', 'ctgB'])
  const view = (await session.launchView('CircularView', {
    assembly: 'volvox',
  })) as CircularViewModel
  view.togglePickedOut('query', 'ctgA')
  view.clearView()
  expect(view.pickedOut).toEqual([])

  view.togglePickedOut('query', 'ctgA')
  view.setColorField('strand')
  view.clearView()
  view.setColorField('query')
  expect(view.pickedOut).toEqual([])
})

test('returning to the import form while a track is added leaves none behind', async () => {
  const session = createTestSession()
  addAssemblyConf(session, 'volvox', ['ctgA', 'ctgB'])
  session.addSessionTrackConf({
    trackId: 'sv',
    type: 'VariantTrack',
    assemblyNames: ['volvox'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  const view = (await session.launchView('CircularView', {
    assembly: 'volvox',
    tracks: ['sv'],
  })) as CircularViewModel
  view.setWidth(800)
  await when(() => view.displayedRegions.length > 0)
  expect(view.tracks).toHaveLength(0)

  view.clearView()
  await new Promise(resolve => {
    setTimeout(resolve, 500)
  })
  expect(view.tracks).toHaveLength(0)
})

test("a bacterium's circle keeps its plasmid and leaves out the unplaced scaffold", async () => {
  const session = createTestSession()
  session.addAssemblyConf({
    name: 'LT2',
    sequence: {
      trackId: 'LT2_refseq',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: ['chromosome', 'pSLT', 'unplaced_1'].map(refName => ({
          refName,
          uniqueId: refName,
          start: 0,
          end: 16000,
        })),
      },
    },
    refNameAliases: {
      adapter: {
        type: 'NcbiSequenceReportAliasAdapter',
        location: {
          localPath:
            require.resolve('../../../config/src/NcbiSequenceReportAliasAdapter/test_data/salmonella_sequence_report.tsv'),
          locationType: 'LocalPathLocation',
        },
      },
    },
  })
  const view = (await session.launchView('CircularView', {
    assembly: 'LT2',
  })) as CircularViewModel
  view.setWidth(800)
  await when(() => view.displayedRegions.length > 0)
  expect(view.displayedRegions.map(r => r.refName)).toEqual([
    'chromosome',
    'pSLT',
  ])
})
