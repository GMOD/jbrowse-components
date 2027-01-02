import Plugin from '@jbrowse/core/Plugin'
import PluginManager from '@jbrowse/core/PluginManager'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { AdapterType } from '@jbrowse/core/pluggableElementTypes'
import { getEnv } from '@jbrowse/core/util'
import { createTestSession } from '@jbrowse/web/testUtils'

import { checkPastedTracks } from './checkPastedTracks.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

function setup() {
  const session = createTestSession()
  session.addAssemblyConf({
    name: 'volMyt1',
    aliases: ['vol1'],
    sequence: {
      trackId: 'sequenceConfigId',
      type: 'ReferenceSequenceTrack',
      adapter: { type: 'FromConfigSequenceAdapter', features: [] },
    },
  })
  return session
}

function check(confs: unknown[], pluginManager?: PluginManager) {
  const session = setup()
  return checkPastedTracks({
    confs: confs as { trackId: string }[],
    session,
    pluginManager: pluginManager ?? getEnv(session).pluginManager,
  })
}

const genes = {
  trackId: 'genes',
  name: 'genes',
  type: 'FeatureTrack',
  assemblyNames: ['volMyt1'],
  adapter: { type: 'Gff3TabixAdapter', uri: 'https://example.com/a.gff.gz' },
}

test('a correct track has no problems, by an assembly alias too', async () => {
  expect(await check([genes])).toEqual([])
  expect(await check([{ ...genes, assemblyNames: ['vol1'] }])).toEqual([])
})

test('names a misspelled display setting', async () => {
  const [problem, ...rest] = await check([
    { ...genes, displays: [{ type: 'LinearBasicDisplay', heigth: 200 }] },
  ])
  expect(rest).toEqual([])
  expect(problem?.where).toBe('displays[0].heigth')
  expect(problem?.message).toMatch(/did you mean "height"/)
})

test('names a misspelled adapter key', async () => {
  const problems = await check([
    { ...genes, adapter: { type: 'Gff3TabixAdapter', urii: 'a.gff.gz' } },
  ])
  expect(problems.find(p => p.where === 'adapter.urii')?.message).toMatch(
    /did you mean "uri"/,
  )
})

test('names an adapter type and an assembly the session lacks', async () => {
  const problems = await check([
    { ...genes, adapter: { type: 'Gff3TabixAdaptr' }, assemblyNames: ['hg38'] },
  ])
  expect(problems.map(p => p.where)).toEqual(['assemblyNames', 'adapter.type'])
})

test('leads with the trackId where several were pasted', async () => {
  const problems = await check([
    genes,
    { ...genes, trackId: 'other', descriptionn: 'x' },
  ])
  expect(problems.map(p => p.where)).toEqual(['other: descriptionn'])
})

// one assembly is enough to imply it in a config.json, and not in a session
test('a bare file has to name its assembly', async () => {
  const problems = await check([
    { trackId: 'reads', uri: 'https://example.com/reads.bam' },
  ])
  expect(problems.map(p => p.where)).toEqual(['assemblyNames'])
})

test("a loaded plugin's adapter type is known and its settings go unjudged", async () => {
  class ScorePlugin extends Plugin {
    name = 'ScorePlugin'
    install(pluginManager: PluginManager) {
      pluginManager.addAdapterType(
        () =>
          new AdapterType({
            name: 'ScoreAdapter',
            configSchema: ConfigurationSchema('ScoreAdapter', {}),
            getAdapterClass: () => Promise.reject(new Error('unused')),
          }),
      )
    }
  }
  const pluginManager = new PluginManager([new ScorePlugin()])
  pluginManager.createPluggableElements()
  const track = { ...genes, adapter: { type: 'ScoreAdapter', anything: 1 } }
  expect(await check([track], pluginManager)).toEqual([])
  expect((await check([track])).map(p => p.where)).toEqual(['adapter.type'])
})

test('a lane may name a track the session already has', async () => {
  const session = setup()
  session.addSessionTrackConf({ ...genes, trackId: 'inSession' })
  const problems = await checkPastedTracks({
    confs: [
      {
        ...genes,
        trackId: 'lanes',
        type: 'SyntenyTrack',
        displays: [
          {
            type: 'MultiWaySyntenyDisplay',
            laneGeneTracks: ['inSession', 'nowhere'],
          },
        ],
      } as { trackId: string },
    ],
    session,
    pluginManager: getEnv(session).pluginManager,
  })
  expect(
    problems
      .filter(p => p.where.includes('laneGeneTracks'))
      .map(p => p.message),
  ).toEqual(['no track has the id nowhere'])
})
