import { getConf } from '@jbrowse/core/configuration'
import { getRoot } from '@jbrowse/mobx-state-tree'
import { createTestSession } from '@jbrowse/web/testUtils'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const sequence = (trackId: string, refName: string) => ({
  trackId,
  type: 'ReferenceSequenceTrack',
  adapter: {
    type: 'FromConfigSequenceAdapter',
    features: [
      { refName, uniqueId: refName, start: 0, end: 10, seq: 'acgtacgtac' },
    ],
  },
})

const assembly = (name: string, refName: string) => ({
  name,
  sequence: sequence(`${name}-ref`, refName),
})

type TestSession = ReturnType<typeof createTestSession>

async function refNamesOf(session: TestSession, name: string) {
  const asm = await session.assemblyManager.waitForAssembly(name)
  return asm?.refNames
}

test('a loaded assembly survives another one coming and going', async () => {
  const session = createTestSession()
  session.addSessionAssembly(assembly('a', 'ctgA'))
  const a = await session.assemblyManager.waitForAssembly('a')

  session.addSessionAssembly(assembly('b', 'ctgB'))
  expect(session.assemblyManager.get('a')).toBe(a)
  session.removeSessionAssembly('b')
  expect(session.assemblyManager.get('a')).toBe(a)
  expect(a?.initialized).toBe(true)
  // as a plugin reads one
  expect(getConf(a!, 'name')).toBe('a')
})

test('a genome removed and added again under its name loads anew', async () => {
  const session = createTestSession()
  session.addSessionAssembly(assembly('a', 'old'))
  expect(await refNamesOf(session, 'a')).toEqual(['old'])

  session.removeSessionAssembly('a')
  session.addSessionAssembly(assembly('a', 'new'))
  expect(await refNamesOf(session, 'a')).toEqual(['new'])
})

test("another session's genome of the same name loads anew", async () => {
  const session = createTestSession()
  session.addSessionAssembly(assembly('a', 'old'))
  expect(await refNamesOf(session, 'a')).toEqual(['old'])

  const root = getRoot<{
    session: TestSession
    setSession: (snapshot: Record<string, unknown>) => void
  }>(session)
  root.setSession({ name: 's', sessionAssemblies: [assembly('a', 'new')] })
  expect(await refNamesOf(root.session, 'a')).toEqual(['new'])
})

test('a config that names one assembly twice opens on the first', async () => {
  const session = createTestSession({
    jbrowseConfig: {
      configuration: {},
      assemblies: [assembly('a', 'first'), assembly('a', 'second')],
    },
  })
  expect(await refNamesOf(session, 'a')).toEqual(['first'])
  expect(session.getTrackById('a-ref')).toMatchObject({
    adapter: { features: [{ refName: 'first' }] },
  })
})

test('sequence tracks are listed in the order of their assemblies', () => {
  const session = createTestSession()
  for (const name of ['a', 'b', 'c']) {
    session.addSessionAssembly(assembly(name, 'ctgA'))
  }
  expect(Object.keys(session.getTracksById())).toEqual([
    'a-ref',
    'b-ref',
    'c-ref',
  ])
})

// callers here and in plugins hand these to a function without their assembly
test('every lookup works off its assembly', async () => {
  const session = createTestSession()
  session.addSessionAssembly(assembly('a', 'ctgA'))
  const asm = await session.assemblyManager.waitForAssembly('a')
  const {
    hasName,
    getCanonicalRefName,
    getCanonicalRefName2,
    getRefNameColor,
    getRegionForRefName,
    getGeneticCodeId,
    getSeqAdapterRefName,
    isValidRefName,
    isCircularRefName,
    getRefNamePosition,
    getAliasesForRefName,
    getRefNameMismatch,
    getContigLengthMismatch,
  } = asm!
  expect(hasName('a')).toBe(true)
  expect(getCanonicalRefName('ctgA')).toBe('ctgA')
  expect(getCanonicalRefName2('ctgA')).toBe('ctgA')
  expect(getRefNameColor('ctgA')).toBeTruthy()
  expect(getRegionForRefName('ctgA')?.end).toBe(10)
  expect(getGeneticCodeId('ctgA')).toBe(1)
  expect(getSeqAdapterRefName('ctgA')).toBe('ctgA')
  expect(isValidRefName('ctgA')).toBe(true)
  expect(isCircularRefName('ctgA')).toBe(false)
  expect(getRefNamePosition('ctgA')).toBe(0)
  expect(getAliasesForRefName('ctgA')).toEqual([])
  expect(getRefNameMismatch('x')).toBeUndefined()
  expect(getContigLengthMismatch('x')).toBeUndefined()
})
