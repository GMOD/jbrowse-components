import { getEnv } from '@jbrowse/core/util'
import { createTestSession } from '@jbrowse/web/testUtils'
import { runInAction } from 'mobx'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const sequenceConf = (name: string) => ({
  trackId: `${name}-ref`,
  type: 'ReferenceSequenceTrack',
  adapter: {
    type: 'FromConfigSequenceAdapter',
    features: [
      { refName: 'ctgA', uniqueId: 'ctgA', start: 0, end: 10, seq: 'acgt' },
    ],
  },
})

function setup() {
  const session = createTestSession()
  session.addAssemblyConf({
    name: 'volvox',
    aliases: ['vvx'],
    sequence: sequenceConf('volvox'),
  })
  const reported: string[] = []
  getEnv(session).pluginManager.listenToExtensionPoint(
    'Core-handleUnrecognizedAssembly',
    ({ assemblyName }) => {
      reported.push(assemblyName)
    },
  )
  return { session, reported }
}

test('has() answers for the canonical name and for an alias', () => {
  const { session } = setup()
  expect(session.assemblyManager.has('volvox')).toBe(true)
  expect(session.assemblyManager.has('vvx')).toBe(true)
  expect(session.assemblyManager.has('nonexistent')).toBe(false)
})

test('a config just added answers inside the action that added it', () => {
  const { session } = setup()
  const { assemblyManager } = session
  runInAction(() => {
    session.addAssemblyConf({
      name: 'other',
      aliases: ['oth'],
      sequence: sequenceConf('other'),
    })
    expect(assemblyManager.get('oth')?.name).toBe('other')
    expect(assemblyManager.has('other')).toBe(true)
    expect(assemblyManager.has('oth')).toBe(true)
  })
})

// The reason has() exists. A caller probing with get() tells every installed
// plugin to go resolve a name — on genomes.jbrowse.org, a connection to a
// config that 404s — even when it is about to supply the assembly itself.
test('has() never reports to Core-handleUnrecognizedAssembly, get() does', () => {
  const { session, reported } = setup()
  session.assemblyManager.has('nonexistent')
  session.assemblyManager.has('volvox')
  expect(reported).toEqual([])

  session.assemblyManager.get('volvox')
  expect(reported).toEqual([])

  session.assemblyManager.get('nonexistent')
  expect(reported).toEqual(['nonexistent'])
})
