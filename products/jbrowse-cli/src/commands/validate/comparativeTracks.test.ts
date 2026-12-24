/**
 * @jest-environment node
 */
import { validateConfig } from './validateConfig.ts'

const synteny = {
  type: 'SyntenyTrack',
  trackId: 'syn',
  name: 'syn',
  assemblyNames: ['a', 'b'],
  adapter: {
    type: 'PAFAdapter',
    uri: 'x.paf',
    queryAssembly: 'a',
    targetAssembly: 'b',
  },
}

const assembly = (name: string) => ({
  name,
  sequence: {
    type: 'ReferenceSequenceTrack',
    trackId: `${name}-ref`,
    adapter: { type: 'BgzipFastaAdapter', uri: `${name}.fa.gz` },
  },
})

const problems = (type: string, tracks: unknown[]) =>
  validateConfig({
    assemblies: [assembly('a'), assembly('b')],
    tracks: [synteny],
    defaultSession: {
      name: 'demo',
      views: [{ type, views: [{ assembly: 'a' }, { assembly: 'b' }], tracks }],
    },
  }).problems.map(p => p.message)

const settings = { trackId: 'syn', trackSnapshot: { pinned: true } }
const config = { ...synteny, trackId: 'mine' }

test.each([
  ['LinearSyntenyView', [settings, config]],
  ['LinearSyntenyView', [[settings, config]]],
  ['DotplotView', [settings, config]],
])('a %s opens a track by settings object or whole config', (type, tracks) => {
  expect(problems(type, tracks)).toEqual([])
})

test.each(['LinearSyntenyView', 'DotplotView'])(
  'a %s entry with an unknown trackId or setting is reported',
  type => {
    expect(problems(type, [{ trackId: 'nope' }])).toEqual([
      expect.stringContaining('trackId "nope" is not defined'),
    ])
    expect(problems(type, [{ trackId: 'syn', bogus: 1 }])).toEqual([
      expect.stringContaining('"bogus":1'),
    ])
  },
)

test('a linear genome view opens no whole config', () => {
  expect(problems('LinearGenomeView', [config])).toContainEqual(
    expect.stringContaining('trackId "mine" is not defined'),
  )
})
