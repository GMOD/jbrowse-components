import { sequenceAssembly } from '@jbrowse/display-test-utils'

import createViewState, { createViewStateAsync } from './createViewState.ts'
import { decodeSession, encodeSession } from './sessionUrl.ts'

jest.mock('./makeWorkerInstance', () => () => {})

const assembly = sequenceAssembly('volvox', { ctgA: 'cattgttgcg' })

const tracks = [
  {
    type: 'FeatureTrack',
    trackId: 't1',
    name: 't1',
    assemblyNames: ['volvox'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  },
]

test('a session round-trips through the url form', async () => {
  const state = createViewState({ assembly, tracks })
  state.session.setName('my session')
  await state.session.view.launchTrack('t1')

  const decoded = await decodeSession(await encodeSession(state))

  expect(decoded.name).toBe('my session')
  // the open track is part of what travels, not just the session name.
  // `session` (not `defaultSession`) is the slot for a snapshot whose shape is
  // only known at runtime
  // the async twin: a restored session names the display types that were open,
  // and their state models load before the tree can be built
  const restored = await createViewStateAsync({
    assembly,
    tracks,
    session: decoded,
  })
  expect(
    restored.session.view.tracks.map(t => t.configuration.trackId),
  ).toEqual(['t1'])
})

test('the encoded form is url-safe and carries jbrowse-web`s prefix', async () => {
  const encoded = await encodeSession(createViewState({ assembly, tracks }))

  // the value can be dropped into jbrowse-web's `?session=` unchanged
  expect(encoded.startsWith('encoded-')).toBe(true)
  // base64url alphabet only: nothing a URL would have to percent-escape
  expect(encoded.slice('encoded-'.length)).toMatch(/^[\w-]+$/)
})

test('decodeSession rejects something that is not a session', async () => {
  await expect(decodeSession('encoded-@@@not-base64@@@')).rejects.toThrow()
})

test('an app session opens its first LinearGenomeView, and names the views left out', async () => {
  const state = createViewState({
    assembly,
    session: {
      name: 'from the app',
      views: [
        { id: 'other', type: 'SomeOtherView' },
        { id: 'first', type: 'LinearGenomeView' },
        { id: 'second', type: 'LinearGenomeView' },
      ],
    },
  })

  expect(state.session.view.id).toBe('first')
  expect(state.session.snackbarMessages.map(m => m.message)).toEqual([
    'This page shows one view, so it left out 2 others in this session: SomeOtherView, LinearGenomeView',
  ])
})

test('an app session with no LinearGenomeView is refused by name', async () => {
  await expect(
    (async () =>
      createViewState({
        assembly,
        session: {
          name: 'from the app',
          views: [{ id: 'other', type: 'SomeOtherView' }],
        },
      }))(),
  ).rejects.toThrow(
    'This session has no LinearGenomeView, the only view this page can show. It has: SomeOtherView',
  )
})

test('a track selector on a view an embed leaves out does not open', () => {
  const selector = (id: string, view: string) => ({
    id,
    type: 'HierarchicalTrackSelectorWidget',
    view,
  })
  const state = createViewState({
    assembly,
    session: {
      name: 'from the app',
      views: [
        { id: 'first', type: 'LinearGenomeView' },
        { id: 'second', type: 'LinearGenomeView' },
      ],
      widgets: {
        kept: selector('kept', 'first'),
        leftOut: selector('leftOut', 'second'),
      },
      activeWidgets: { kept: 'kept', leftOut: 'leftOut' },
    },
  })

  expect([...state.session.widgets.keys()]).toEqual(['kept'])
  expect(state.session.visibleWidget?.id).toBe('kept')
})
