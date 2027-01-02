// Drives the UCSC and JBrowse 2 hub connections through jbrowse-web's real
// session model: a connection's own connect() against the track union, the
// session's assemblies and its snackbar.
import PluginManager from '@jbrowse/core/PluginManager'
import { getEnv } from '@jbrowse/core/util'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { when } from 'mobx'

import corePlugins from './corePlugins.ts'
import rootModelFactory from './rootModel/rootModel.ts'
import sessionModelFactory from './sessionModel/index.ts'

import type { TrackConfigEntry } from '@jbrowse/core/configuration'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

jest.mock('./makeWorkerInstance', () => () => {})

const files: Record<string, string | Promise<string>> = {}
const mockReads: string[] = []

jest.mock('@jbrowse/core/util/io', () => ({
  ...jest.requireActual('@jbrowse/core/util/io'),
  openLocation: (location: { uri: string; baseUri?: string }) => {
    const readFile = async () => {
      const url = new URL(location.uri, location.baseUri).href
      mockReads.push(url)
      const body = files[url]
      if (body === undefined) {
        throw new Error(`HTTP 404 fetching ${url}`)
      }
      return body
    }
    return {
      readFile,
      read: async (length: number, position: number) =>
        new TextEncoder()
          .encode(await readFile())
          .slice(position, position + length),
    }
  },
}))

const HUB = 'https://example.com/hub/'
const JB2 = 'https://example.com/jb2/config.json'

function uri(location: string) {
  return { uri: location, locationType: 'UriLocation' }
}

function assembly(name: string) {
  return {
    name,
    sequence: {
      type: 'ReferenceSequenceTrack',
      trackId: `${name}-ref`,
      adapter: {
        type: 'TwoBitAdapter',
        twoBitLocation: uri(`https://example.com/${name}.2bit`),
      },
    },
  }
}

function track(trackId: string, assemblyName: string, type = 'FeatureTrack') {
  return {
    type,
    trackId,
    name: `${trackId} name`,
    assemblyNames: [assemblyName],
    adapter: {
      type: 'BigBedAdapter',
      bigBedLocation: uri(`https://example.com/${trackId}.bb`),
    },
  }
}

function trackDb(name: string) {
  return `track ${name}\ntype bigBed 12\nbigDataUrl ${name}.bb\nshortLabel ${name}\nlongLabel ${name}`
}

function serveUcscHub(genomes: string) {
  files[`${HUB}hub.txt`] =
    'hub myHub\nshortLabel My Hub\nlongLabel x\ngenomesFile genomes.txt\nemail hub@example.com'
  files[`${HUB}genomes.txt`] = genomes
}

function setupRoot(
  tracks: ReturnType<typeof track>[] = [],
  assemblies: Record<string, unknown>[] = [],
  aggregateTextSearchAdapters: Record<string, unknown>[] = [],
) {
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
  pluginManager.createPluggableElements()
  const rootModel = rootModelFactory({
    pluginManager,
    sessionModelFactory,
    adminMode: false,
  }).create(
    {
      jbrowse: {
        configuration: { rpc: { defaultDriver: 'MainThreadRpcDriver' } },
        tracks,
        assemblies,
        aggregateTextSearchAdapters,
      },
    },
    { pluginManager },
  )
  pluginManager.setRootModel(rootModel)
  pluginManager.configure()
  rootModel.setSession({ name: 'testSession' })
  return rootModel
}

function setup(...args: Parameters<typeof setupRoot>) {
  return setupRoot(...args).session!
}

type Session = ReturnType<typeof setup>

function settled(session: Session) {
  return when(() => session.connectionInstances.every(c => !c.loading))
}

function addJb2Hub(session: Session, extra: Record<string, unknown> = {}) {
  return session.addConnectionConf({
    type: 'JB2TrackHubConnection',
    connectionId: 'jb2',
    name: 'Other site',
    configJsonLocation: uri(JB2),
    ...extra,
  })
}

function addUcscHub(session: Session) {
  return session.addConnectionConf({
    type: 'UCSCTrackHubConnection',
    connectionId: 'ucsc',
    name: 'My Hub',
    hubTxtLocation: uri(`${HUB}hub.txt`),
  })
}

function trackIds(session: Session) {
  return session.connectionInstances.flatMap(c =>
    c.tracks.map((t: { trackId: string }) => t.trackId),
  )
}

function sessionAssemblyNames(session: Session) {
  return session.sessionAssemblies.map((a: { name: string }) => a.name)
}

function messages(session: Session) {
  return session.snackbarMessages.map(m => m.message)
}

const flush = () => new Promise(resolve => setTimeout(resolve, 0))

async function readStarted(location: string) {
  while (!mockReads.includes(location)) {
    await flush()
  }
}

beforeEach(() => {
  mockReads.length = 0
  for (const k of Object.keys(files)) {
    delete files[k]
  }
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('a JBrowse 2 hub', () => {
  it('loads its other tracks when one has a type this site lacks', async () => {
    files[JB2] = JSON.stringify({
      assemblies: [assembly('asmA')],
      tracks: [
        track('first', 'asmA'),
        track('alien', 'asmA', 'TrackTypeOfAMissingPlugin'),
        track('last', 'asmA'),
      ],
    })
    const session = setup()

    session.makeConnection(addJb2Hub(session))
    await settled(session)

    expect(trackIds(session)).toEqual(['first', 'last'])
    expect(session.snackbarMessages.at(-1)).toMatchObject({
      message:
        'Other site: left out 1 track of a type this JBrowse has no plugin for: TrackTypeOfAMissingPlugin',
      level: 'warning',
    })
  })

  const localAdapter = {
    type: 'MultiWiggleAdapter',
    bigWigs: [' file://host/share/x.bw'],
  }
  const localHub = {
    assemblies: [
      assembly('asmA'),
      { name: 'local', sequence: { adapter: { uri: 'file:///x.2bit' } } },
    ],
    tracks: [
      track('first', 'asmA'),
      {
        ...track('wiggle', 'asmA'),
        category: ['Signal'],
        adapter: localAdapter,
        textSearch: { adapter: 'file:///track.ix' },
      },
    ],
    aggregateTextSearchAdapters: [
      { uri: 'file:///x.ix', assemblyNames: ['asmA'] },
      { uri: 'a.ix', assemblyNames: ['asmA'] },
    ],
  }

  it('leaves out what names a file on this computer and loads the rest', async () => {
    files[JB2] = JSON.stringify(localHub)
    const session = setup()

    session.makeConnection(addJb2Hub(session))
    await settled(session)

    expect(sessionAssemblyNames(session)).toEqual(['asmA'])
    expect(trackIds(session)).toEqual(['first', 'wiggle'])
    expect(session.connectionInstances[0]!.tracks[1]).toMatchObject({
      name: 'wiggle name (Unsupported)',
      category: ['Signal'],
      description: expect.stringContaining('//host/share/x.bw'),
    })
    expect(session.connectionTextSearchAdapters.jb2).toEqual([
      expect.objectContaining({ uri: 'a.ix' }),
    ])
    expect(session.snackbarMessages.at(-1)).toMatchObject({
      message:
        'Other site: left out assembly local, search index file:///x.ix. A config on the web can only name files served over http or https, not files on this computer',
      level: 'warning',
    })
  })

  it('keeps the local paths of a hub opened from disk', async () => {
    const location = 'file:///data/config.json'
    files[location] = JSON.stringify(localHub)
    const session = setup()

    session.makeConnection(
      addJb2Hub(session, { configJsonLocation: uri(location) }),
    )
    await settled(session)

    expect(sessionAssemblyNames(session)).toEqual(['asmA', 'local'])
    expect(session.connectionTextSearchAdapters.jb2).toHaveLength(3)
    expect(messages(session)).toEqual(['Successfully loaded'])
  })

  it('imports only the genomes assemblyNames lists', async () => {
    files[JB2] = JSON.stringify({
      assemblies: [assembly('asmA'), assembly('asmB')],
      tracks: [track('a', 'asmA'), track('b', 'asmB')],
    })
    const session = setup()

    session.makeConnection(addJb2Hub(session, { assemblyNames: ['asmB'] }))
    await settled(session)

    expect(sessionAssemblyNames(session)).toEqual(['asmB'])
    expect(trackIds(session)).toEqual(['b'])
  })

  it('keeps a track that pairs a listed genome with another', async () => {
    files[JB2] = JSON.stringify({
      assemblies: [assembly('asmA'), assembly('asmB')],
      tracks: [
        track('a', 'asmA'),
        track('b', 'asmB'),
        { ...track('pair', 'asmA'), assemblyNames: ['asmA', 'elsewhere'] },
      ],
    })
    const session = setup()

    session.makeConnection(addJb2Hub(session, { assemblyNames: ['asmA'] }))
    await settled(session)

    expect(trackIds(session)).toEqual(['a', 'pair'])
  })

  // the Hubs plugin lists the name a link asked for, which a hosted config
  // carries as an alias of an accession
  it('imports a genome assemblyNames lists by an alias', async () => {
    files[JB2] = JSON.stringify({
      assemblies: [
        { ...assembly('GCF_1'), aliases: ['rn8'] },
        assembly('asmB'),
      ],
      tracks: [track('rat', 'GCF_1'), track('b', 'asmB')],
    })
    const session = setup()

    session.makeConnection(addJb2Hub(session, { assemblyNames: ['rn8'] }))
    await settled(session)

    expect(sessionAssemblyNames(session)).toEqual(['GCF_1'])
    expect(trackIds(session)).toEqual(['rat'])
  })

  it('keeps a track that names a listed genome by its alias', async () => {
    files[JB2] = JSON.stringify({
      assemblies: [{ ...assembly('hg38'), aliases: ['GRCh38'] }],
      tracks: [track('byName', 'hg38'), track('byAlias', 'GRCh38')],
    })
    const session = setup()

    session.makeConnection(addJb2Hub(session, { assemblyNames: ['hg38'] }))
    await settled(session)

    expect(trackIds(session)).toEqual(['byName', 'byAlias'])
  })

  it('keeps the tracks of a listed genome the hub does not itself declare', async () => {
    files[JB2] = JSON.stringify({
      tracks: [track('mine', 'hg38'), track('other', 'mm39')],
    })
    const session = setup()

    session.makeConnection(addJb2Hub(session, { assemblyNames: ['hg38'] }))
    await settled(session)

    expect(trackIds(session)).toEqual(['mine'])
  })

  it('keeps the tracks of a genome assemblyNames lists by the name the site knows it by', async () => {
    files[JB2] = JSON.stringify({
      tracks: [track('mine', 'hg38'), track('other', 'mm39')],
    })
    const session = setup([], [{ ...assembly('GRCh38'), aliases: ['hg38'] }])

    session.makeConnection(addJb2Hub(session, { assemblyNames: ['GRCh38'] }))
    await settled(session)

    expect(trackIds(session)).toEqual(['mine'])
  })

  it('fails when assemblyNames lists none of its genomes', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    files[JB2] = JSON.stringify({
      assemblies: [assembly('asmA')],
      tracks: [track('a', 'asmA')],
    })
    const session = setup()

    session.makeConnection(addJb2Hub(session, { assemblyNames: ['hg38'] }))
    await when(() => session.connectionInstances.length === 0)

    expect(sessionAssemblyNames(session)).toEqual([])
    expect(messages(session)).toContainEqual(
      expect.stringContaining("none of this hub's genomes is named hg38"),
    )
  })

  it('imports every genome when assemblyNames is empty', async () => {
    files[JB2] = JSON.stringify({
      assemblies: [assembly('asmA'), assembly('asmB')],
      tracks: [track('a', 'asmA'), track('b', 'asmB')],
    })
    const session = setup()

    session.makeConnection(addJb2Hub(session))
    await settled(session)

    expect(sessionAssemblyNames(session)).toEqual(['asmA', 'asmB'])
    expect(trackIds(session)).toEqual(['a', 'b'])
  })

  it('adds nothing when it is deleted while its config.json is in flight', async () => {
    let arrive = (_body: string) => {}
    files[JB2] = new Promise<string>(resolve => {
      arrive = resolve
    })
    const session = setup()
    const conf = addJb2Hub(session)
    session.makeConnection(conf)
    await readStarted(JB2)

    session.deleteConnection(conf)
    arrive(
      JSON.stringify({
        assemblies: [assembly('asmA')],
        tracks: [track('a', 'asmA')],
      }),
    )
    await flush()

    expect(sessionAssemblyNames(session)).toEqual([])
    expect(messages(session)).toEqual([])
  })

  it('reports nothing when its config.json fails after it was deleted', async () => {
    let fail = (_error: Error) => {}
    files[JB2] = new Promise<string>((_resolve, reject) => {
      fail = reject
    })
    const session = setup()
    const conf = addJb2Hub(session)
    session.makeConnection(conf)
    await readStarted(JB2)

    session.deleteConnection(conf)
    fail(new Error('HTTP 500'))
    await flush()

    expect(messages(session)).toEqual([])
  })

  it('reads a track written as a trackId and a uri', async () => {
    files[JB2] = JSON.stringify({
      assemblies: [assembly('asmA')],
      tracks: [
        {
          trackId: 'loose',
          uri: 'https://example.com/genes.bb',
          assemblyNames: ['asmA'],
        },
      ],
    })
    const session = setup()

    session.makeConnection(addJb2Hub(session))
    await settled(session)

    expect(session.getTrackById('loose')).toMatchObject({
      type: 'FeatureTrack',
      adapter: { type: 'BigBedAdapter' },
    })
  })

  it("puts a track naming no genome on the hub's one genome, as its own site does", async () => {
    files[JB2] = JSON.stringify({
      assemblies: [assembly('asmA')],
      tracks: [
        { trackId: 'loose', uri: 'https://example.com/loose.bb' },
        { trackId: 'odd', uri: 'https://x.org/odd.xyz', assemblyNames: ['b'] },
      ],
    })
    const session = setup()

    session.makeConnection(addJb2Hub(session, { assemblyNames: ['asmA'] }))
    await settled(session)

    expect(session.connectionInstances[0]!.tracks).toMatchObject([
      { trackId: 'loose', assemblyNames: ['asmA'] },
    ])
  })

  it('leaves an open config track alone when its trackId is also a hub track', async () => {
    files[JB2] = JSON.stringify({
      assemblies: [assembly('asmA')],
      tracks: [track('a', 'asmA'), track('b', 'asmA')],
    })
    const session = setup([{ ...track('a', 'asmA'), name: 'my track' }])
    const conf = addJb2Hub(session)
    session.makeConnection(conf)
    await settled(session)
    const view = session.addView(
      'LinearGenomeView',
      {},
    ) as LinearGenomeViewModel
    view.showTrack('a')
    view.showTrack('b')
    await when(() => view.tracks.length === 2)

    expect(view.tracks.map(t => t.configuration.name)).toEqual([
      'my track',
      'b name',
    ])
    session.deleteConnection(conf)
    expect(view.tracks.map(t => t.configuration.name)).toEqual(['my track'])
  })

  it('loads every track when one holds a value its slot refuses', async () => {
    files[JB2] = JSON.stringify({
      assemblies: [assembly('asmA')],
      tracks: [
        track('good', 'asmA'),
        {
          ...track('bad', 'asmA'),
          displays: [
            {
              type: 'LinearBasicDisplay',
              displayId: 'bad-LinearBasicDisplay',
              heightMode: 'shrink',
            },
          ],
        },
      ],
    })
    const session = setup()

    session.makeConnection(addJb2Hub(session))
    await settled(session)

    expect(trackIds(session)).toEqual(['good', 'bad'])
  })
})

async function reload(session: Session) {
  const snap = JSON.parse(JSON.stringify(getSnapshot(session)))
  const rootModel = setupRoot()
  await getEnv(rootModel).pluginManager.preloadSessionTypes(snap)
  rootModel.setSession(snap)
  return rootModel.session!
}

describe("a JBrowse 2 hub's gene search", () => {
  function serveIndex(name: string, trackId: string) {
    const base = `https://example.com/jb2/trix/${name}`
    files[`${base}.ix`] = `brca1 ["chr1%3A100..200"|"${trackId}"|"BRCA1"],1\n`
    files[`${base}.ixx`] = 'brca10000000000'
  }

  function serveIndexedHub() {
    files[JB2] = JSON.stringify({
      assemblies: [assembly('asmA'), assembly('asmB')],
      tracks: [track('a', 'asmA'), track('b', 'asmB')],
      aggregateTextSearchAdapters: [
        { uri: 'trix/a.ix', assemblyNames: ['asmA'] },
        {
          type: 'TrixTextSearchAdapter',
          uri: 'trix/b.ix',
          assemblyNames: ['asmB'],
        },
      ],
    })
    serveIndex('a', 'a')
    serveIndex('b', 'b')
  }

  async function search(session: Session, assemblyName: string) {
    const { results, indexCount } =
      await session.textSearchManager.searchIndexes(
        { queryString: 'brca1' },
        assemblyName,
      )
    return { hits: results.map(r => r.getTrackId()), indexCount }
  }

  it('answers from connect, through a reload, until the hub is deleted', async () => {
    serveIndexedHub()
    const session = setup()
    const conf = addJb2Hub(session)
    session.makeConnection(conf)
    await settled(session)
    expect(await search(session, 'asmA')).toEqual({
      hits: ['a'],
      indexCount: 1,
    })
    expect(await search(session, 'asmB')).toEqual({
      hits: ['b'],
      indexCount: 1,
    })

    const reloaded = await reload(session)
    expect(reloaded.connectionInstances).toHaveLength(0)
    expect(await search(reloaded, 'asmA')).toEqual({
      hits: ['a'],
      indexCount: 1,
    })

    reloaded.deleteConnection(reloaded.connections[0]!)
    expect(await search(reloaded, 'asmA')).toEqual({ hits: [], indexCount: 0 })
    expect(getSnapshot(reloaded)).not.toHaveProperty(
      'connectionTextSearchAdapters',
    )
  })

  it('keeps only the indexes of the genomes assemblyNames lists', async () => {
    serveIndexedHub()
    const session = setup()
    session.makeConnection(addJb2Hub(session, { assemblyNames: ['asmB'] }))
    await settled(session)

    expect(session.connectionTextSearchAdapters.jb2).toEqual([
      expect.objectContaining({ uri: 'trix/b.ix' }),
    ])
  })

  it("puts an index written as a string on the hub's one genome", async () => {
    files[JB2] = JSON.stringify({
      assemblies: [assembly('asmA')],
      aggregateTextSearchAdapters: ['trix/a.ix'],
    })
    serveIndex('a', 'a')
    const session = setup()
    session.makeConnection(addJb2Hub(session))
    await settled(session)

    expect(await search(session, 'asmA')).toEqual({
      hits: ['a'],
      indexCount: 1,
    })
  })

  it("answers from a track's own index through a reload, the track never opened", async () => {
    files[JB2] = JSON.stringify({
      assemblies: [assembly('asmA')],
      tracks: [
        { ...track('a', 'asmA'), textSearch: { adapter: 'trix/a.ix' } },
        track('b', 'asmA'),
      ],
    })
    serveIndex('a', 'a')
    const session = setup()
    session.makeConnection(addJb2Hub(session))
    await settled(session)
    const answer = { hits: ['a'], indexCount: 1 }
    expect(await search(session, 'asmA')).toEqual(answer)

    expect(await search(await reload(session), 'asmA')).toEqual(answer)
  })

  it('searches an index the config already holds once', async () => {
    serveIndexedHub()
    const session = setup(
      [],
      [assembly('asmA')],
      [
        {
          type: 'TrixTextSearchAdapter',
          uri: 'https://example.com/jb2/trix/a.ix',
          assemblyNames: ['asmA'],
        },
      ],
    )
    session.makeConnection(addJb2Hub(session))
    await settled(session)

    expect(await search(session, 'asmA')).toEqual({
      hits: ['a'],
      indexCount: 1,
    })
    expect(await search(session, 'asmB')).toEqual({
      hits: ['b'],
      indexCount: 1,
    })
  })

  it('answers from its other indexes when one has a type this site lacks', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    serveIndexedHub()
    const hub = JSON.parse(files[JB2] as string)
    hub.aggregateTextSearchAdapters.push({
      type: 'AdapterOfAMissingPlugin',
      assemblyNames: ['asmA'],
    })
    files[JB2] = JSON.stringify(hub)
    const session = setup()
    session.makeConnection(addJb2Hub(session))
    await settled(session)

    expect(await search(session, 'asmA')).toEqual({
      hits: ['a'],
      indexCount: 1,
    })
  })
})

describe('a UCSC hub', () => {
  const searchedGenes =
    'track genes\ntype bigGenePred\nsearchIndex name\nbigDataUrl genes.bb\nshortLabel Genes\nlongLabel Genes'

  const indexedTrackIds = (session: Session) =>
    session.textSearchManager.relevantIndexes('good').map(i => i.trackId)

  it("keeps its gene track's search index through a reload until it is deleted", async () => {
    serveUcscHub(
      'genome good\ntrackDb good/trackDb.txt\ntwoBitPath good/good.2bit',
    )
    files[`${HUB}good/trackDb.txt`] = `${searchedGenes}\n\n${trackDb('other')}`
    const session = setup()
    session.makeConnection(addUcscHub(session))
    await settled(session)
    const [genes] = trackIds(session)
    expect(indexedTrackIds(session)).toEqual([genes])

    const reloaded = await reload(session)
    expect(reloaded.connectionInstances).toHaveLength(0)
    expect(indexedTrackIds(reloaded)).toEqual([genes])

    reloaded.deleteConnection(reloaded.connections[0]!)
    expect(indexedTrackIds(reloaded)).toEqual([])
  })

  it('reads the index the last hub saved for a trackId two share', async () => {
    const session = setup()
    for (const [hub, file] of [
      ['one', 'old'],
      ['two', 'new'],
    ] as const) {
      session.setConnectionTextSearchAdapters(hub, [
        {
          type: 'TrixTextSearchAdapter',
          uri: `https://example.com/${file}.ix`,
          assemblyNames: ['good'],
          trackId: 'genes',
        },
      ])
    }
    expect(
      session.textSearchManager
        .relevantIndexes('good')
        .map(i => getSnapshot(i.conf)),
    ).toEqual([
      expect.objectContaining({
        ixLocation: expect.objectContaining({
          uri: 'https://example.com/new.ix',
        }),
      }),
    ])
  })

  it('loads the genomes whose trackDb it can read and names the one it cannot', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    serveUcscHub(
      [
        'genome good\ntrackDb good/trackDb.txt\ntwoBitPath good/good.2bit',
        'genome broken\ntrackDb broken/trackDb.txt\ntwoBitPath broken/broken.2bit',
      ].join('\n\n'),
    )
    files[`${HUB}good/trackDb.txt`] = trackDb('genes')
    const session = setup()

    session.makeConnection(addUcscHub(session))
    await settled(session)

    expect(session.connectionInstances).toHaveLength(1)
    expect(trackIds(session)).toHaveLength(1)
    expect(sessionAssemblyNames(session)).toEqual(['good', 'broken'])
    expect(session.snackbarMessages).toEqual([
      expect.objectContaining({
        message:
          'Loaded data from these assemblies: good (1 track). Could not read the tracks of these assemblies: broken',
        level: 'warning',
      }),
    ])
  })

  function adapterUris(session: Session) {
    return session.connectionInstances.flatMap(c =>
      c.tracks.map(
        (t: TrackConfigEntry) =>
          (t.adapter as { bigBedLocation: { uri: string } }).bigBedLocation.uri,
      ),
    )
  }

  it("follows a trackDb's includes, each from the file naming it, and finds the data from the trackDb", async () => {
    serveUcscHub(
      'genome good\ntrackDb good/trackDb.txt\ntwoBitPath good/good.2bit',
    )
    files[`${HUB}good/trackDb.txt`] = [
      'include ../shared/genes.txt',
      trackDb('own'),
      '\ninclude "../shared/genes.txt"\ninclude trackDb.txt',
    ].join('\n')
    files[`${HUB}shared/genes.txt`] =
      `# shared\ninclude nested/deep.txt alpha\n${trackDb('genes')}`
    files[`${HUB}shared/nested/deep.txt`] =
      `include ../genes.txt\r\n\r\n${trackDb('deep')}\ninclude notAnInclude.txt`
    const session = setup()

    session.makeConnection(addUcscHub(session))
    await settled(session)

    expect(adapterUris(session)).toEqual([
      `${HUB}good/deep.bb`,
      `${HUB}good/genes.bb`,
      `${HUB}good/own.bb`,
    ])
    expect(messages(session)).toEqual([
      'Loaded data from these assemblies: good (3 tracks)',
    ])
  })

  it('names an include it cannot read and loads the other tracks', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    serveUcscHub(
      'genome good\ntrackDb good/trackDb.txt\ntwoBitPath good/good.2bit',
    )
    files[`${HUB}good/trackDb.txt`] =
      `include missing.txt\ninclude file:///etc/hosts\n\n${trackDb('own')}`
    const session = setup()

    session.makeConnection(addUcscHub(session))
    await settled(session)

    expect(trackIds(session)).toHaveLength(1)
    expect(session.snackbarMessages).toEqual([
      expect.objectContaining({
        message:
          'Loaded data from these assemblies: good (1 track). Could not read these included files: missing.txt, file:///etc/hosts',
        level: 'warning',
      }),
    ])
  })

  const htmlPage =
    '<!DOCTYPE html>\n<html>\n\n<body class="x">\nNot found\n</body>\n</html>'

  it('leaves out an include that holds no tracks, and a track an include repeats', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    serveUcscHub(
      'genome good\ntrackDb good/trackDb.txt\ntwoBitPath good/good.2bit',
    )
    files[`${HUB}good/trackDb.txt`] =
      `include page.txt\ninclude first.txt\ninclude repeat.txt\n\n${trackDb('own')}`
    files[`${HUB}good/page.txt`] = htmlPage
    files[`${HUB}good/first.txt`] = trackDb('first')
    files[`${HUB}good/repeat.txt`] = `${trackDb('first')}\n\n${trackDb('last')}`
    const session = setup()

    session.makeConnection(addUcscHub(session))
    await settled(session)

    expect(adapterUris(session)).toEqual([
      `${HUB}good/first.bb`,
      `${HUB}good/last.bb`,
      `${HUB}good/own.bb`,
    ])
    expect(messages(session)).toEqual([
      'Loaded data from these assemblies: good (3 tracks). Could not read these included files: page.txt. Left out 1 track because: Got duplicate stanza name: first',
    ])
    expect(mockReads).toHaveLength(new Set(mockReads).size)
  })

  it('leaves an include that does not parse out of a single-file hub', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    files[`${HUB}hub.txt`] = [
      'hub myHub\nshortLabel My Hub\nlongLabel x\nuseOneFile on\nemail hub@example.com',
      'genome good\ntwoBitPath good.2bit',
      'include page.txt',
      trackDb('own'),
    ].join('\n\n')
    files[`${HUB}page.txt`] = htmlPage
    const session = setup()

    session.makeConnection(addUcscHub(session), { silent: true })
    await settled(session)

    expect(adapterUris(session)).toEqual([`${HUB}own.bb`])
    expect(messages(session)).toEqual([
      'Loaded data from these assemblies: good (1 track). Could not read these included files: page.txt',
    ])
  })

  it('follows the includes of a single-file hub', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    files[`${HUB}hub.txt`] = [
      'hub myHub\nshortLabel My Hub\nlongLabel x\nuseOneFile on\nemail hub@example.com',
      'genome good\ntwoBitPath good.2bit',
      'include tracks/genes.txt\ninclude missing.txt',
    ].join('\n\n')
    files[`${HUB}tracks/genes.txt`] = trackDb('genes')
    const session = setup()

    session.makeConnection(addUcscHub(session), { silent: true })
    await settled(session)

    expect(adapterUris(session)).toEqual([`${HUB}genes.bb`])
    expect(messages(session)).toEqual([
      'Loaded data from these assemblies: good (1 track). Could not read these included files: missing.txt',
    ])
  })

  it('reads a single-file hub that sets useOneFile with a tab', async () => {
    files[`${HUB}hub.txt`] = [
      'hub myHub\nshortLabel My Hub\nlongLabel x\nuseOneFile\ton\nemail hub@example.com',
      'genome good\ntwoBitPath good.2bit',
      trackDb('genes'),
    ].join('\n\n')
    const session = setup()

    session.makeConnection(addUcscHub(session), { silent: true })
    await settled(session)

    expect(adapterUris(session)).toEqual([`${HUB}genes.bb`])
    expect(messages(session)).toEqual([])
  })

  it('adds nothing when it is deleted while a trackDb is in flight', async () => {
    let arrive = (_body: string) => {}
    serveUcscHub(
      'genome hubAsm\ntrackDb hubAsm/trackDb.txt\ntwoBitPath hubAsm/hubAsm.2bit',
    )
    files[`${HUB}hubAsm/trackDb.txt`] = new Promise<string>(resolve => {
      arrive = resolve
    })
    const session = setup()
    const conf = addUcscHub(session)
    session.makeConnection(conf)
    await readStarted(`${HUB}hubAsm/trackDb.txt`)

    session.deleteConnection(conf)
    arrive(trackDb('genes'))
    await flush()

    expect(sessionAssemblyNames(session)).toEqual([])
    expect(messages(session)).toEqual([])
  })

  it('refuses a single-file hub for a genome the site lacks and the hub does not supply', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    files[`${HUB}hub.txt`] = [
      'hub myHub\nshortLabel My Hub\nlongLabel x\nuseOneFile on\nemail hub@example.com',
      'genome hg38',
      trackDb('genes'),
    ].join('\n\n')
    const session = setup()

    session.makeConnection(addUcscHub(session))
    await when(() => session.connectionInstances.length === 0)

    expect(sessionAssemblyNames(session)).toEqual([])
    expect(messages(session)).toContainEqual(
      expect.stringContaining('the hub supplies no sequence for it'),
    )
  })

  it('keeps the tracks of a genome assemblyNames lists by the name the site knows it by', async () => {
    files[JB2] = JSON.stringify({
      tracks: [track('mine', 'hg38'), track('other', 'mm39')],
    })
    const session = setup([], [{ ...assembly('GRCh38'), aliases: ['hg38'] }])

    session.makeConnection(addJb2Hub(session, { assemblyNames: ['GRCh38'] }))
    await settled(session)

    expect(trackIds(session)).toEqual(['mine'])
  })

  it('fails when assemblyNames lists none of its genomes', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    serveUcscHub('genome good\ntrackDb good/trackDb.txt\ntwoBitPath good.2bit')
    files[`${HUB}good/trackDb.txt`] = trackDb('genes')
    const session = setup()

    session.makeConnection(
      session.addConnectionConf({
        type: 'UCSCTrackHubConnection',
        connectionId: 'ucsc',
        name: 'My Hub',
        assemblyNames: ['hg38'],
        hubTxtLocation: uri(`${HUB}hub.txt`),
      }),
    )
    await when(() => session.connectionInstances.length === 0)

    expect(sessionAssemblyNames(session)).toEqual([])
    expect(messages(session)).toContainEqual(
      expect.stringContaining("none of this hub's genomes is named hg38"),
    )
  })

  it('imports a genome assemblyNames lists by the name the site knows it by', async () => {
    serveUcscHub('genome hg38\ntrackDb hg38/trackDb.txt')
    files[`${HUB}hg38/trackDb.txt`] = trackDb('genes')
    const session = setup([], [{ ...assembly('GRCh38'), aliases: ['hg38'] }])

    session.makeConnection(
      session.addConnectionConf({
        type: 'UCSCTrackHubConnection',
        connectionId: 'ucsc',
        name: 'My Hub',
        assemblyNames: ['GRCh38'],
        hubTxtLocation: uri(`${HUB}hub.txt`),
      }),
    )
    await settled(session)

    expect(trackIds(session)).toHaveLength(1)
    expect(sessionAssemblyNames(session)).toEqual([])
  })

  it('loads the genomes of a hub of many in its order', async () => {
    const names = Array.from({ length: 14 }, (_, i) => `asm${i}`)
    serveUcscHub(
      names
        .map(n => `genome ${n}\ntrackDb ${n}.txt\ntwoBitPath ${n}.2bit`)
        .join('\n\n'),
    )
    for (const [i, n] of names.entries()) {
      files[`${HUB}${n}.txt`] = new Promise(resolve => {
        setTimeout(() => {
          resolve(trackDb(n))
        }, names.length - i)
      })
    }
    const session = setup()

    session.makeConnection(addUcscHub(session))
    await settled(session)

    expect(sessionAssemblyNames(session)).toEqual(names)
    expect(session.connectionInstances[0]!.tracks.map(t => t.name)).toEqual(
      names,
    )
  })

  it('refuses a single-file hub whose genome assemblyNames does not list', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    files[`${HUB}hub.txt`] =
      `hub h\nshortLabel h\nlongLabel x\nuseOneFile on\nemail a@example.com\n\ngenome asmA\ntwoBitPath a.2bit\n\n${trackDb('one')}`
    const session = setup()
    session.makeConnection(
      session.addConnectionConf({
        type: 'UCSCTrackHubConnection',
        connectionId: 'ucsc',
        name: 'My Hub',
        assemblyNames: ['asmZ'],
        hubTxtLocation: uri(`${HUB}hub.txt`),
      }),
    )
    await when(() => session.connectionInstances.length === 0)

    expect(sessionAssemblyNames(session)).toEqual([])
    expect(messages(session)).toEqual([
      expect.stringContaining("none of this hub's genomes is named asmZ"),
    ])
  })

  it('fails as a whole when no trackDb can be read', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    serveUcscHub(
      'genome broken\ntrackDb broken/trackDb.txt\ntwoBitPath broken/broken.2bit',
    )
    const session = setup()

    session.makeConnection(addUcscHub(session))
    await when(() => session.connectionInstances.length === 0)

    expect(messages(session)).toContainEqual(
      expect.stringContaining('HTTP 404'),
    )
  })

  it('skips a genome the site lacks when the hub supplies no sequence for it', async () => {
    serveUcscHub('genome hg38\ntrackDb hg38/trackDb.txt')
    files[`${HUB}hg38/trackDb.txt`] = trackDb('genes')
    const session = setup()

    session.makeConnection(addUcscHub(session))
    await settled(session)

    expect(sessionAssemblyNames(session)).toEqual([])
    expect(trackIds(session)).toEqual([])
    expect(session.snackbarMessages).toEqual([
      expect.objectContaining({
        message: 'Skipped data from these assemblies: hg38',
        level: 'warning',
      }),
    ])
  })

  it('shows a track whose file is not on the web as unsupported and loads the rest', async () => {
    serveUcscHub(
      'genome good\ntrackDb good/trackDb.txt\ntwoBitPath good/good.2bit',
    )
    files[`${HUB}good/trackDb.txt`] = [
      trackDb('genes'),
      'track local\ntype bigBed 12\nbigDataUrl file:///etc/hosts\nshortLabel local',
      'track ftp\ntype bigWig\nbigDataUrl ftp://example.com/x.bw\nshortLabel ftp',
    ].join('\n\n')
    const session = setup()

    session.makeConnection(addUcscHub(session))
    await settled(session)

    const tracks = session.connectionInstances.flatMap(c =>
      c.tracks.map((t: TrackConfigEntry) => ({
        name: t.name,
        adapter: t.adapter,
        description: t.description,
      })),
    )
    expect(tracks).toEqual([
      expect.objectContaining({
        name: 'genes',
        adapter: expect.objectContaining({ type: 'BigBedAdapter' }),
      }),
      expect.objectContaining({
        name: 'local (Unsupported)',
        description: expect.stringContaining(
          'can only name files served over http or https',
        ),
      }),
      expect.objectContaining({ name: 'ftp (Unsupported)' }),
    ])
  })

  it('loads its other genomes when one names a sequence file not on the web', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    serveUcscHub(
      [
        'genome good\ntrackDb good/trackDb.txt\ntwoBitPath good/good.2bit',
        'genome local\ntrackDb local/trackDb.txt\ntwoBitPath file:///data/local.2bit',
        'genome after\ntrackDb after/trackDb.txt\ntwoBitPath after/after.2bit',
      ].join('\n\n'),
    )
    files[`${HUB}good/trackDb.txt`] = trackDb('genes')
    files[`${HUB}local/trackDb.txt`] = trackDb('genes')
    files[`${HUB}after/trackDb.txt`] = trackDb('genes')
    const session = setup()

    session.makeConnection(addUcscHub(session))
    await settled(session)

    expect(sessionAssemblyNames(session)).toEqual(['good', 'after'])
    expect(trackIds(session)).toHaveLength(2)
    expect(messages(session)).toEqual([
      'Loaded data from these assemblies: good (1 track), after (1 track). Could not read the tracks of these assemblies: local',
    ])
  })
})
