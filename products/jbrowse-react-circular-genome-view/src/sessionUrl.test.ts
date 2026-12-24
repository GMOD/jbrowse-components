import { sequenceAssembly } from '@jbrowse/display-test-utils'

import createViewState from './createViewState.ts'
import { decodeSession, encodeSession } from './sessionUrl.ts'

const assembly = sequenceAssembly('volvox', { ctgA: 'cattgttgcg' })

const tracks = [
  {
    type: 'VariantTrack',
    trackId: 'volvox_sv',
    name: 'volvox_sv',
    assemblyNames: ['volvox'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  },
]

test('a session round-trips through the url form', async () => {
  const state = await createViewState({ assembly, tracks })
  state.session.setName('my session')
  await state.session.view.launchTrack('volvox_sv')

  const decoded = await decodeSession(await encodeSession(state))

  expect(decoded.name).toBe('my session')
  // the open track travels too, not just the session name. `session` (not
  // `defaultSession`) is the slot for a snapshot whose shape is only known at
  // runtime
  const restored = await createViewState({ assembly, tracks, session: decoded })
  expect(restored.session.view.tracks).toHaveLength(1)
})

test('the encoded form is url-safe and carries jbrowse-web`s prefix', async () => {
  const encoded = await encodeSession(
    await createViewState({ assembly, tracks }),
  )

  // the value can be dropped into jbrowse-web's `?session=` unchanged
  expect(encoded.startsWith('encoded-')).toBe(true)
  // base64url alphabet only: nothing a URL would have to percent-escape
  expect(encoded.slice('encoded-'.length)).toMatch(/^[\w-]+$/)
})

test('decodeSession rejects something that is not a session', async () => {
  await expect(decodeSession('encoded-@@@not-base64@@@')).rejects.toThrow()
})

test('an app session opens its first CircularView, and names the views left out', async () => {
  const state = await createViewState({
    assembly,
    session: {
      name: 'from the app',
      views: [
        { id: 'other', type: 'SomeOtherView' },
        { id: 'first', type: 'CircularView' },
        { id: 'second', type: 'CircularView' },
      ],
    },
  })

  expect(state.session.view.id).toBe('first')
  expect(state.session.snackbarMessages.map(m => m.message)).toEqual([
    'This page shows one view, so it left out 2 others in this session: SomeOtherView, CircularView',
  ])
})

test('an app session with no CircularView is refused by name', async () => {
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
    'This session has no CircularView, the only view this page can show. It has: SomeOtherView',
  )
})
