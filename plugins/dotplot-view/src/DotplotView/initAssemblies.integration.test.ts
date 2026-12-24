import { getEnv } from '@jbrowse/core/util'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import type { DotplotViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// What an init may say about its two axes. Both wrong answers here are silent:
// pushing an unnamed axis into `assemblyNames` (`types.array(types.string)`)
// throws an MST type error the view renders as a banner over itself, which is
// how both import-form figures shipped; and treating an init that names nothing
// as malformed makes the import form unreachable from a session spec.
function setup() {
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('volvox', { ctgA: 16000 }))
  return session
}

async function launch(session: ReturnType<typeof setup>, views: unknown[]) {
  const view = (await session.launchView<string>('DotplotView', {
    views,
  })) as DotplotViewModel
  view.setWidth(800)
  return view
}

// `[{}, {}]` is a spec naming two empty axes, `[]` is what a bare
// `{type: 'DotplotView'}` spec becomes. Both mean "open a dotplot and let me
// choose".
test.each([
  ['two axes naming no assembly', [{}, {}]],
  ['no axes at all', []],
])('%s opens the import form, with no error', async (_name, views) => {
  const session = setup()
  const notify = jest.spyOn(session, 'notifyError')
  const view = await launch(session, views)

  // consumed, not kept: a retry could not launch it either
  await when(() => view.pendingLaunch === undefined)
  expect(view.assemblyNames).toHaveLength(0)
  expect(notify).not.toHaveBeenCalled()
})

// Half a pair is not the same as no pair: the user named something specific
// that cannot be honoured, so say so instead of silently dropping it.
test.each([
  ['only the first axis named', [{ assembly: 'volvox' }, {}]],
  ['only the second axis named', [{}, { assembly: 'volvox' }]],
  ['one axis in total', [{ assembly: 'volvox' }]],
])('%s is reported as malformed', async (_name, views) => {
  const session = setup()
  const notify = jest.spyOn(session, 'notifyError')
  const view = await launch(session, views)

  await when(() => view.pendingLaunch === undefined)
  expect(notify).toHaveBeenCalledWith(
    expect.stringContaining('an assembly on each of its two views'),
  )
  expect(view.assemblyNames).toHaveLength(0)
})

test('both axes named launches the plot', async () => {
  const session = setup()
  const notify = jest.spyOn(session, 'notifyError')
  const view = await launch(session, [
    { assembly: 'volvox' },
    { assembly: 'volvox' },
  ])

  await when(() => view.assemblyNames.length > 0)
  expect([...view.assemblyNames]).toEqual(['volvox', 'volvox'])
  expect(notify).not.toHaveBeenCalled()
})

test('an axis naming an assembly the session lacks is reported', async () => {
  const session = setup()
  const view = await launch(session, [
    { assembly: 'volvox' },
    { assembly: 'volvix' },
  ])

  await when(() => !!view.error)
  expect(view.error).toBe('Assemblies volvix not found')
  expect(view.showLoading).toBe(false)

  session.addAssemblyConf(sequenceAssembly('volvix', { ctgA: 16000 }))
  expect(view.error).toBeUndefined()
  await when(() => view.initialized)
})

async function launchThenSupply(spec: Record<string, unknown>) {
  const session = setup()
  session.addSessionTrackConf({
    type: 'SyntenyTrack',
    trackId: 'syn',
    name: 'syn',
    assemblyNames: ['volvox', 'late'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  const view = (await session.launchView('DotplotView', {
    views: [{ assembly: 'volvox' }, { assembly: 'late' }],
    ...spec,
  })) as DotplotViewModel
  view.setWidth(800)
  await when(() => !!view.error)
  expect(view.error).toBe('Assemblies late not found')
  expect(view.showImportForm).toBe(true)
  expect(view.showLoading).toBe(false)
  expect(view.pendingLaunch).toBeDefined()

  session.addAssemblyConf(sequenceAssembly('late', { ctgA: 16000, ctgB: 8000 }))
  expect(view.error).toBeUndefined()
  await when(() => view.pendingLaunch === undefined)
  await when(() => view.initialized)
  return { session, view }
}

test('an assembly arriving after the error gets the launch loc', async () => {
  const { view } = await launchThenSupply({
    views: [{ assembly: 'volvox' }, { assembly: 'late', loc: 'ctgA:1-1000' }],
  })
  expect(view.vview.bpPerPx).toBeLessThan(view.hview.bpPerPx)
})

test('an assembly arriving after the error gets the launch regions', async () => {
  const { view } = await launchThenSupply({
    views: [{ assembly: 'volvox' }, { assembly: 'late', regions: ['ctgB'] }],
  })
  expect(view.vview.displayedRegions.map(r => r.refName)).toEqual(['ctgB'])
})

test('an assembly arriving after the error gets the launch highlight', async () => {
  const { session } = await launchThenSupply({
    highlight: ['{late}ctgB:100-200'],
  })
  expect(session.highlights).toMatchObject([
    { assemblyName: 'late', refName: 'ctgB' },
  ])
})

test('an assembly arriving after the error gets the launch reorder', async () => {
  const { view } = await launchThenSupply({
    tracks: ['syn'],
    autoDiagonalize: true,
  })
  expect(view.pendingAutoDiagonalize).toBe(false)
  await when(() => view.dotplotDisplays.every(d => d.dataCurrent))
})

test('a malformed launch naming a missing assembly is reported as malformed', async () => {
  const session = setup()
  const notify = jest.spyOn(session, 'notifyError')
  const view = await launch(session, [{ assembly: 'volvix' }, {}])
  await when(() => view.pendingLaunch === undefined)
  expect(notify).toHaveBeenCalledWith(
    expect.stringContaining('an assembly on each of its two views'),
  )
})

test('returning to the import form while an assembly loads drops the rest of the launch', async () => {
  const session = setup()
  const notifyError = jest.spyOn(session, 'notifyError')
  session.addAssemblyConf(sequenceAssembly('stalled', { ctgA: 16000 }))
  jest
    .spyOn(session.assemblyManager.get('stalled')!, 'load')
    .mockReturnValue(new Promise(() => {}))
  const view = (await session.launchView('DotplotView', {
    views: [{ assembly: 'volvox' }, { assembly: 'stalled' }],
    highlight: ['ctgA:100-200'],
  })) as DotplotViewModel
  view.setWidth(800)
  await when(() => view.assemblyNames.length > 0)
  await new Promise(resolve => {
    setTimeout(resolve, 100)
  })

  view.clearView()
  await new Promise(resolve => {
    setTimeout(resolve, 100)
  })
  expect(notifyError).not.toHaveBeenCalled()
  expect(session.highlights).toHaveLength(0)
})

test('returning to the import form while the tracks are added leaves none behind', async () => {
  const session = setup()
  for (const trackId of ['syn1', 'syn2']) {
    session.addSessionTrackConf({
      type: 'SyntenyTrack',
      trackId,
      name: trackId,
      assemblyNames: ['volvox', 'volvox'],
      adapter: {
        type: 'PAFAdapter',
        pafLocation: { uri: 'x.paf', locationType: 'UriLocation' },
        queryAssembly: 'volvox',
        targetAssembly: 'volvox',
      },
    })
  }
  const view = (await session.launchView('DotplotView', {
    views: [{ assembly: 'volvox' }, { assembly: 'volvox' }],
    tracks: ['syn1', 'syn2'],
  })) as DotplotViewModel
  view.setWidth(800)
  expect(view.assemblyNames).toHaveLength(2)

  view.clearView()
  await new Promise(resolve => {
    setTimeout(resolve, 100)
  })
  expect(view.tracks).toHaveLength(0)
})

test('a launch whose display code fails to load still highlights, and reports the track', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const session = setup()
  session.addSessionTrackConf({
    type: 'SyntenyTrack',
    trackId: 'syn',
    name: 'syn',
    assemblyNames: ['volvox', 'volvox'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  const { pluginManager } = getEnv(session)
  jest
    .spyOn(
      pluginManager.resolveDisplayTypeRecord('DotplotDisplay')!,
      'loadStateModel',
    )
    .mockRejectedValue(new Error('chunk failed'))
  const notifyError = jest
    .spyOn(session, 'notifyError')
    .mockImplementation(() => {})
  const view = (await session.launchView('DotplotView', {
    views: [{ assembly: 'volvox' }, { assembly: 'volvox' }],
    tracks: ['syn'],
    highlight: ['ctgA:100-200'],
  })) as DotplotViewModel
  view.setWidth(800)
  await when(() => view.pendingLaunch === undefined)
  expect(notifyError).toHaveBeenCalledTimes(1)
  expect(session.highlights).toHaveLength(1)
})
