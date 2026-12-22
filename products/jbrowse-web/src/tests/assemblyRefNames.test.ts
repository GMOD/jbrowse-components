import { canonicalRefNameOn } from '@jbrowse/core/util'
import { createTestSession } from '@jbrowse/web/testUtils'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// the alias file names chrUn, which the assembly has no sequence for
function setup() {
  const session = createTestSession()
  session.addAssemblyConf({
    name: 'test',
    aliases: ['alias'],
    geneticCodes: { MT: 2 },
    sequence: {
      type: 'ReferenceSequenceTrack',
      trackId: 'test-ref',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: ['chr1', 'chrM'].map(refName => ({
          refName,
          uniqueId: refName,
          start: 0,
          end: 1000,
          seq: '',
        })),
      },
    },
    refNameAliases: {
      adapter: {
        type: 'FromConfigAdapter',
        features: [
          { refName: 'chr1', uniqueId: 'a1', aliases: ['1'] },
          { refName: 'chrM', uniqueId: 'a2', aliases: ['MT'] },
          { refName: 'chrUn', uniqueId: 'a3', aliases: ['Un'] },
        ],
      },
    },
  })
  return session.assemblyManager
}

test('a name only the alias file has is no sequence of the assembly', async () => {
  const assembly = (await setup().waitForAssembly('test'))!
  expect(
    ['chr1', '1', 'CHR1', 'chrUn', 'Un', 'nope'].filter(name =>
      assembly.isValidRefName(name),
    ),
  ).toEqual(['chr1', '1', 'CHR1'])
})

test('a genetic code is found for any spelling of its contig', async () => {
  const assembly = (await setup().waitForAssembly('test'))!
  expect(
    ['chrM', 'CHRM', 'MT', 'mt', 'chr1'].map(assembly.getGeneticCodeId),
  ).toEqual([2, 2, 2, 2, 1])
})

test('canonicalRefNameOn answers with the input where it can resolve nothing', async () => {
  const assemblyManager = setup()
  expect(canonicalRefNameOn('test', '1', assemblyManager)).toBe('1')
  await assemblyManager.waitForAssembly('test')
  expect(canonicalRefNameOn('test', '1', assemblyManager)).toBe('chr1')
  expect(canonicalRefNameOn('alias', '1', assemblyManager)).toBe('chr1')
  expect(canonicalRefNameOn('test', 'nope', assemblyManager)).toBe('nope')
  expect(canonicalRefNameOn('ghost', '1', assemblyManager)).toBe('1')
  expect(canonicalRefNameOn(undefined, '1', assemblyManager)).toBe('1')
})
