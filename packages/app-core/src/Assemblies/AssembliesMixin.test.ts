import { types } from '@jbrowse/mobx-state-tree'

import { AssembliesMixin } from './AssembliesMixin.ts'

import type { BaseAssemblyConfigSchema } from '@jbrowse/core/assemblyManager'

// what the mixin reads of an assembly
const Assembly = types.model('Assembly', {
  name: types.identifier,
  aliases: types.array(types.string),
  sequence: types.frozen({ trackId: '', adapter: {} }),
})
const assemblySchema = Assembly as unknown as BaseAssemblyConfigSchema

function makeSession(adminMode: boolean) {
  const removeAssemblyConf = jest.fn()
  const dereferenceTrack = jest.fn()
  const jbrowse = {
    assemblies: types.array(Assembly).create([
      {
        name: 'volvox',
        sequence: { trackId: 'volvox_seq', adapter: {} },
      },
    ]),
    tracks: [],
    removeAssemblyConf,
    addTrackConf: jest.fn(),
    updateTrackConf: jest.fn(),
  }
  const session = types
    .compose(
      types.model({}).views(() => ({
        get adminMode() {
          return adminMode
        },
        get jbrowse() {
          return jbrowse
        },
        get root() {
          return {}
        },
        getReferring: (trackId: string) => [`shows ${trackId}`],
        dereferenceTrack,
      })),
      AssembliesMixin(assemblySchema),
    )
    .create()
  session.addSessionAssembly({
    name: 'fromSpec',
    sequence: { trackId: 'spec_seq', adapter: {} },
  })
  return { session, removeAssemblyConf, dereferenceTrack }
}

test.each([true, false])(
  'a session assembly is deleted from the session (adminMode %s)',
  adminMode => {
    const { session, removeAssemblyConf } = makeSession(adminMode)
    session.removeAssembly('fromSpec')
    expect(session.sessionAssemblies).toHaveLength(0)
    expect(removeAssemblyConf).not.toHaveBeenCalled()
  },
)

test('an admin deleting a config assembly edits the config', () => {
  const { session, removeAssemblyConf } = makeSession(true)
  session.removeAssembly('volvox')
  expect(removeAssemblyConf).toHaveBeenCalledWith('volvox')
})

test.each([
  ['fromSpec', 'spec_seq'],
  ['volvox', 'volvox_seq'],
])('deleting %s hides its sequence track first', (name, trackId) => {
  const { session, dereferenceTrack } = makeSession(true)
  session.removeAssembly(name)
  expect(dereferenceTrack.mock.calls).toEqual([[trackId, [`shows ${trackId}`]]])
})

test('a non-admin cannot delete a config assembly', () => {
  const { session, removeAssemblyConf } = makeSession(false)
  session.removeAssembly('volvox')
  expect(removeAssemblyConf).not.toHaveBeenCalled()
})

test.each([
  [true, 'volvox', true],
  [false, 'volvox', false],
  [false, 'fromSpec', true],
])('canEditAssembly (adminMode %s, %s) is %s', (adminMode, name, expected) => {
  expect(makeSession(adminMode).session.canEditAssembly(name)).toBe(expected)
})
