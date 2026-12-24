import { readConfObject } from '@jbrowse/core/configuration'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import type { DotplotViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const track = (trackId: string) => ({
  type: 'SyntenyTrack',
  trackId,
  name: trackId,
  assemblyNames: ['volvox', 'volvox'],
  adapter: { type: 'FromConfigAdapter', features: [] },
})

async function open(tracks: unknown[]) {
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('volvox', { ctgA: 16000 }))
  session.addSessionTrackConf(track('syn'))
  const view = (await session.launchView<string>('DotplotView', {
    views: [{ assembly: 'volvox' }, { assembly: 'volvox' }],
    tracks,
  })) as DotplotViewModel
  view.setWidth(800)
  await when(
    () =>
      view.pendingLaunch === undefined &&
      view.dotplotDisplays.every(display => display.dataCurrent),
  )
  return {
    session,
    view,
    trackIds: view.tracks.map((t): string =>
      readConfObject(t.configuration, 'trackId'),
    ),
    messages: session.snackbarMessages.map(m => m.message),
  }
}

test('an object entry opens its catalog track with its settings', async () => {
  const { view, trackIds, messages } = await open([
    { trackId: 'syn', type: 'DotplotDisplay', trackSnapshot: { pinned: true } },
  ])
  expect(trackIds).toEqual(['syn'])
  expect(view.tracks[0]?.pinned).toBe(true)
  expect(messages).toEqual([])
})

test('an object entry reports an unknown trackId, setting and modifier', async () => {
  const { trackIds, messages } = await open([
    { trackId: 'nope', height: 5 },
    { trackId: 'syn', bogus: 1, modifiers: ['color:strand'] },
  ])
  expect(trackIds).toEqual(['syn'])
  expect(messages).toEqual([
    expect.stringContaining('Could not resolve identifier "nope"'),
    expect.stringContaining('"syn" color:strand: track options apply'),
    expect.stringContaining('bogus'),
  ])
})

test('an inline track config opens without joining the session', async () => {
  const { session, trackIds, messages } = await open([track('mine')])
  expect(trackIds).toEqual(['mine'])
  expect(session.getTrackById('mine')).toBeUndefined()
  expect(messages).toEqual([])
})
