import { validateConfig } from '@jbrowse/config-validator'
import Plugin from '@jbrowse/core/Plugin'
import PluginManager from '@jbrowse/core/PluginManager'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import {
  AdapterType,
  DisplayType,
  TrackType,
  createBaseTrackConfig,
  createBaseTrackModel,
} from '@jbrowse/core/pluggableElementTypes'
import { getEnv } from '@jbrowse/core/util'
import { addAdapterGuesser, getFileName } from '@jbrowse/core/util/tracks'
import { types } from '@jbrowse/mobx-state-tree'
import { createTestSession } from '@jbrowse/web/testUtils'

import { checkPastedTracks } from './checkPastedTracks.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// the first check compiles the schema, which a loaded machine takes longer over
// than a test may
beforeAll(() => {
  validateConfig({})
}, 60_000)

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
  expect(problem?.message).toBe(
    'unknown setting "heigth". Did you mean "height"?',
  )
})

test('names a misspelled adapter key', async () => {
  const problems = await check([
    { ...genes, adapter: { type: 'Gff3TabixAdapter', urii: 'a.gff.gz' } },
  ])
  expect(problems.find(p => p.where === 'adapter.urii')?.message).toBe(
    'unknown setting "urii". Did you mean "uri"?',
  )
})

test('names an adapter type and an assembly the session lacks', async () => {
  const problems = await check([
    {
      ...genes,
      adapter: { type: 'Gff3TabixAdaptr' },
      assemblyNames: ['volMt1'],
    },
  ])
  expect(problems).toEqual([
    {
      where: 'assemblyNames',
      message:
        'assembly "volMt1" is not in this session. Did you mean "volMyt1"?',
    },
    {
      where: 'adapter.type',
      message:
        'adapter type "Gff3TabixAdaptr" is not known. Did you mean "Gff3TabixAdapter"?',
    },
  ])
})

test('names a track type nothing registers', async () => {
  expect(await check([{ ...genes, type: 'FeaturesTrack' }])).toEqual([
    {
      where: 'type',
      message:
        'track type "FeaturesTrack" is not known. Did you mean "FeatureTrack"?',
    },
  ])
})

test('lists what the type takes only where nothing is near', async () => {
  const problems = await check([
    { ...genes, adapter: { ...genes.adapter, somethingElse: 1 } },
  ])
  expect(problems).toEqual([
    {
      where: 'adapter.somethingElse',
      message: expect.stringMatching(
        /^unknown setting "somethingElse"\. It takes type, .* and \w+$/,
      ),
    },
  ])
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
            aliases: ['OldScoreAdapter'],
            configSchema: ConfigurationSchema('ScoreAdapter', {}),
            getAdapterClass: () => Promise.reject(new Error('unused')),
          }),
      )
      addAdapterGuesser(pluginManager, file =>
        getFileName(file).endsWith('.score')
          ? { type: 'ScoreAdapter' }
          : undefined,
      )
    }
  }
  const pluginManager = new PluginManager([new ScorePlugin()])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const track = { ...genes, adapter: { type: 'ScoreAdapter', anything: 1 } }
  expect(await check([track], pluginManager)).toEqual([])
  expect((await check([track])).map(p => p.where)).toEqual(['adapter.type'])

  const byAlias = { ...genes, adapter: { type: 'OldScoreAdapter' } }
  expect(await check([byAlias], pluginManager)).toEqual([])

  const bare = {
    trackId: 'bare',
    uri: 'https://example.com/a.score',
    assemblyNames: ['volMyt1'],
  }
  expect(await check([bare], pluginManager)).toEqual([])
  expect((await check([bare])).map(p => p.where)).toEqual(['uri'])
})

test('an assembly is not missing where a plugin or a connection may supply it', async () => {
  const track = { ...genes, assemblyNames: ['hg38'] }
  expect((await check([track])).map(p => p.where)).toEqual(['assemblyNames'])

  const pluginManager = new PluginManager([])
  pluginManager.listenToExtensionPoint(
    'Core-handleUnrecognizedAssembly',
    () => undefined,
  )
  const withAdapter = { ...track, adapter: genes.adapter }
  expect(await check([withAdapter], pluginManager)).toEqual([])

  const session = setup()
  session.addConnectionConf({
    type: 'JBrowse1Connection',
    connectionId: 'hub',
    name: 'hub',
  })
  expect(
    await checkPastedTracks({
      confs: [track],
      session,
      pluginManager: getEnv(session).pluginManager,
    }),
  ).toEqual([])
})

test('an old setting that still loads is listed only beside a real problem', async () => {
  const old = {
    ...genes,
    adapter: {
      type: 'BamAdapter',
      uri: 'https://example.com/a.bam',
      sequenceAdapter: { type: 'TwoBitAdapter', uri: 'https://x.org/a.2bit' },
    },
  }
  expect(await check([old])).toEqual([])
  expect(
    (await check([{ ...old, descriptionn: 'x' }])).map(p => p.where).toSorted(),
  ).toEqual(['adapter.sequenceAdapter', 'descriptionn'])
})

test("a plugin's display on a core track type may read any displayDefaults", async () => {
  class GlyphPlugin extends Plugin {
    name = 'GlyphPlugin'
    install(pluginManager: PluginManager) {
      const configSchema = createBaseTrackConfig(pluginManager)
      // what reads the bare file below
      pluginManager.addAdapterType(
        () =>
          new AdapterType({
            name: 'BigBedAdapter',
            configSchema: ConfigurationSchema('BigBedAdapter', {}),
            getAdapterClass: () => Promise.reject(new Error('unused')),
          }),
      )
      for (const name of ['FeatureTrack', 'VariantTrack']) {
        pluginManager.addTrackType(
          () =>
            new TrackType({
              name,
              configSchema,
              stateModel: createBaseTrackModel(
                pluginManager,
                name,
                configSchema,
              ),
            }),
        )
      }
      pluginManager.addDisplayType(
        () =>
          new DisplayType({
            name: 'GlyphDisplay',
            configSchema: ConfigurationSchema('GlyphDisplay', {}),
            stateModel: types.model({}),
            trackType: 'FeatureTrack',
            viewType: 'LinearGenomeView',
            ReactComponent: () => null,
          }),
      )
    }
  }
  const pluginManager = new PluginManager([new GlyphPlugin()])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const placesOf = async (track: unknown, pm?: PluginManager) =>
    (await check([track], pm)).map(p => p.where)

  const unknown = { ...genes, displayDefaults: { glyph: 'x', height: 'tall' } }
  const bare = {
    trackId: 'bare',
    uri: 'https://example.com/a.bb',
    assemblyNames: ['volMyt1'],
    displayDefaults: { glyph: 'x' },
  }
  const named = {
    ...genes,
    displayDefaults: { type: 'GlyphDisplay', height: 'tall' },
  }
  expect(await placesOf(unknown, pluginManager)).toEqual([
    'displayDefaults.height',
  ])
  expect(await placesOf(bare, pluginManager)).toEqual([])
  expect(await placesOf(named, pluginManager)).toEqual([])

  expect(await placesOf(unknown)).toEqual([
    'displayDefaults.glyph',
    'displayDefaults.height',
  ])
  expect(await placesOf(bare)).toEqual(['displayDefaults.glyph'])
  expect(await placesOf(named)).toContain('displayDefaults.type')
  // another core type gains nothing from it
  expect(
    await placesOf(
      { ...unknown, type: 'VariantTrack', displayDefaults: { glyph: 'x' } },
      pluginManager,
    ),
  ).toEqual(['displayDefaults.glyph'])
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
