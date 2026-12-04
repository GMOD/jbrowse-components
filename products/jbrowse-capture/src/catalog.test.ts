/**
 * @jest-environment node
 */

import http from 'node:http'

import {
  resolveAgainstConfig,
  resolveAssemblyName,
  sessionAgainstConfig,
} from './catalog.ts'
import { assemblyFromSession } from './session.ts'
import { jbrowseUrl } from './url.ts'

import type { Catalog } from './catalog.ts'
import type { AddressInfo } from 'node:net'

const tracks = [
  {
    trackId: 'hg38-ncbiRefSeqCurated',
    name: 'NCBI RefSeq Curated',
    aliases: ['refseq-old-id'],
  },
  { trackId: 'hg38-clinvarMain', name: 'ClinVar Main' },
  { trackId: 'hg38-clinvarCnv', name: 'ClinVar CNVs' },
  { trackId: 'hg38-phyloP100way', name: 'phyloP 100way' },
]

const catalog: Catalog = {
  assemblies: [
    {
      name: 'hg38',
      aliases: ['GRCh38'],
      sequence: { trackId: 'hg38-ReferenceSequenceTrack' },
    },
  ],
  tracks,
}

// test_data/volvox/config.json's shape: the asked assembly names its sequence
// track, and the others leave theirs to the app's default id
const multiAssembly: Catalog = {
  assemblies: [
    { name: 'volvox', sequence: { trackId: 'volvox_refseq' } },
    { name: 'volvox_del' },
    { name: 'volvox-rev-del' },
  ],
  tracks: [],
}

test('an alias resolves to the name the census publishes', () => {
  expect(resolveAssemblyName(catalog, 'grch38')).toBe('hg38')
})

test('an exact name wins over an earlier one matching ignoring case, and two of those are an error', () => {
  const cased: Catalog = {
    assemblies: [{ name: 'Mm39' }, { name: 'mm39' }],
  }
  expect(resolveAssemblyName(cased, 'mm39')).toBe('mm39')
  expect(() => resolveAssemblyName(cased, 'MM39')).toThrow(
    'assembly "MM39" matches Mm39 and mm39 ignoring case; give its exact name',
  )
})

test('an assembly the config lacks names the ones it has', () => {
  expect(() => resolveAssemblyName(catalog, 'mm39')).toThrow(
    'assembly "mm39" is not in the config, which has hg38',
  )
  expect(() => resolveAssemblyName({}, 'mm39')).toThrow(
    'assembly "mm39" is not in the config, which has none',
  )
})

describe('against a served config', () => {
  let server: http.Server
  let base: string

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === '/data/config.json') {
        res.end(JSON.stringify(catalog))
      } else if (req.url === '/data/multi.json') {
        res.end(JSON.stringify(multiAssembly))
      } else {
        res.statusCode = 404
        res.end()
      }
    })
    await new Promise<void>(resolve => server.listen(0, resolve))
    base = `http://localhost:${(server.address() as AddressInfo).port}/`
  })

  afterAll(async () => {
    await new Promise(resolve => server.close(resolve))
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  // relative, the way the app resolves it: against the instance
  test('tracks and assembly come back spelled the way the config spells them', async () => {
    await expect(
      resolveAgainstConfig({
        instance: base,
        config: 'data/config.json',
        assembly: 'GRCh38',
        tracks: ['clinvarMain', 'phyloP 100way'],
      }),
    ).resolves.toMatchObject({
      assembly: 'hg38',
      tracks: ['hg38-clinvarMain', 'hg38-phyloP100way'],
    })
  })

  // the app applies URL tracks only beside an assembly or loc
  test('tracks alone open on the URL beside the assembly they resolved against', async () => {
    const url = jbrowseUrl(
      await resolveAgainstConfig({
        instance: base,
        config: 'data/config.json',
        tracks: ['clinvarMain'],
      }),
    )
    const params = new URLSearchParams(new URL(url).hash.slice(1))
    expect(params.get('assembly')).toBe('hg38')
    expect(params.get('tracks')).toBe('hg38-clinvarMain')
  })

  test('two sources for the config fail before either is fetched', async () => {
    const fetched = jest.spyOn(globalThis, 'fetch')
    await expect(
      resolveAgainstConfig({ genome: 'hg38', config: 'data/config.json' }),
    ).rejects.toThrow('pass a hosted genome or a config URL, not both')
    expect(fetched).not.toHaveBeenCalled()
  })

  test('a typo fails before any browser launches', async () => {
    await expect(
      resolveAgainstConfig({
        instance: base,
        config: 'data/config.json',
        tracks: ['clinvr'],
      }),
    ).rejects.toThrow('--track "clinvr" not found in the config')
  })

  test('a track with settings keeps them, and the spec they need gets the assembly', async () => {
    await expect(
      resolveAgainstConfig({
        instance: base,
        config: 'data/config.json',
        tracks: [{ trackId: 'clinvarMain', height: 200 }, 'phyloP 100way'],
      }),
    ).resolves.toMatchObject({
      assembly: 'hg38',
      tracks: [
        { trackId: 'hg38-clinvarMain', height: 200 },
        'hg38-phyloP100way',
      ],
    })
  })

  test('view settings alone get the assembly a spec names', async () => {
    await expect(
      resolveAgainstConfig({
        instance: base,
        config: 'data/config.json',
        view: { axis: { grid: false } },
      }),
    ).resolves.toMatchObject({ assembly: 'hg38' })
  })

  test('a config it cannot fetch leaves the options for the app to judge', async () => {
    const options = {
      instance: base,
      config: 'missing.json',
      tracks: ['whatever'],
    }
    await expect(resolveAgainstConfig(options)).resolves.toBe(options)
  })

  const lgv = (assembly: string, tracks: unknown[] = []) => ({
    views: [{ type: 'LinearGenomeView', assembly, tracks }],
  })

  test('a spec names the assembly by alias and the census by its canonical name', async () => {
    const options = { instance: base, config: 'data/config.json' }
    await expect(
      sessionAgainstConfig(options, lgv('GRCh38')),
    ).resolves.toMatchObject({ assembly: 'hg38' })
    await expect(
      sessionAgainstConfig(options, lgv('mine')),
    ).resolves.toMatchObject({ assembly: 'mine' })
    // the app reads a session's name exactly, so another case is another name
    await expect(
      sessionAgainstConfig(options, lgv('HG38')),
    ).resolves.toMatchObject({ assembly: 'HG38' })
    await expect(
      sessionAgainstConfig(
        { ...options, config: 'missing.json' },
        lgv('GRCh38'),
      ),
    ).resolves.toMatchObject({ assembly: 'GRCh38' })
  })

  test('a spec opens an assembly sequence and a track alias, and the gate waits on the ids the census publishes', async () => {
    const spec = {
      ...lgv('hg38', [
        'hg38-ReferenceSequenceTrack',
        'refseq-old-id',
        'mine-alias',
        'mm39-ReferenceSequenceTrack',
      ]),
      sessionAssemblies: [{ name: 'mm39' }],
      sessionTracks: [{ trackId: 'mine', aliases: ['mine-alias'] }],
    }
    await expect(
      sessionAgainstConfig(
        { instance: base, config: 'data/config.json', spec },
        spec,
      ),
    ).resolves.toEqual({
      assembly: 'hg38',
      trackIds: [
        'hg38-ReferenceSequenceTrack',
        'hg38-ncbiRefSeqCurated',
        'mine',
        'mm39-ReferenceSequenceTrack',
      ],
    })
  })

  test('--track names an assembly sequence', async () => {
    await expect(
      resolveAgainstConfig({
        instance: base,
        config: 'data/config.json',
        tracks: ['ReferenceSequenceTrack', 'refseq-old-id'],
      }),
    ).resolves.toMatchObject({
      tracks: ['hg38-ReferenceSequenceTrack', 'hg38-ncbiRefSeqCurated'],
    })
  })

  test.each(['ReferenceSequenceTrack', 'volvox-ReferenceSequenceTrack'])(
    "--track %s names the asked assembly's own sequence track, not another assembly's",
    async token => {
      await expect(
        resolveAgainstConfig({
          instance: base,
          config: 'data/multi.json',
          assembly: 'volvox',
          tracks: [token],
        }),
      ).resolves.toMatchObject({ tracks: ['volvox_refseq'] })
    },
  )

  test("--track for another assembly's sequence suggests none of its ids", async () => {
    await expect(
      resolveAgainstConfig({
        instance: base,
        config: 'data/multi.json',
        assembly: 'volvox',
        tracks: ['volvox_del-ReferenceSequenceTrack'],
      }),
    ).rejects.toThrow(
      /^--track "volvox_del-ReferenceSequenceTrack" not found in the config$/,
    )
  })

  test('a spec track the config lacks fails before launch, naming the near match', async () => {
    const spec = lgv('hg38', ['hg38-clinvarMain', 'ncbiRefSeqCurated'])
    await expect(
      sessionAgainstConfig(
        { instance: base, config: 'data/config.json', spec },
        spec,
      ),
    ).rejects.toThrow(
      'neither the config nor its sessionTracks define: "ncbiRefSeqCurated" (did you mean "hg38-ncbiRefSeqCurated"?)',
    )
  })

  test("a spec's sessionTracks, inline tracks and connections bring their own", async () => {
    const options = { instance: base, config: 'data/config.json' }
    const own = {
      ...lgv('hg38', [
        'mine',
        { trackId: 'inline', uri: 'https://example.org/x.bw' },
      ]),
      sessionTracks: [{ trackId: 'mine' }],
    }
    await expect(
      sessionAgainstConfig({ ...options, spec: own }, own),
    ).resolves.toMatchObject({ assembly: 'hg38' })
    const connected = {
      ...lgv('hg38', ['from-a-hub']),
      sessionConnections: [{ type: 'UCSCTrackHubConnection' }],
    }
    await expect(
      sessionAgainstConfig({ ...options, spec: connected }, connected),
    ).resolves.toMatchObject({ assembly: 'hg38' })
  })

  test('a hosted genome that does not exist fails before any browser launches', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('', { status: 404 }))
    await expect(
      resolveAgainstConfig({ genome: 'hg39zz', loc: 'x' }),
    ).rejects.toThrow('genome "hg39zz" not found (HTTP 404')
  })

  test('a spec passes through unread', async () => {
    const options = {
      instance: base,
      config: 'data/config.json',
      spec: { views: [] },
    }
    await expect(resolveAgainstConfig(options)).resolves.toEqual(options)
  })

  test.each([
    ['a linear view', { type: 'LinearGenomeView', assembly: 'hg38' }],
    [
      'a synteny view, whose rows are its views',
      {
        type: 'LinearSyntenyView',
        views: [{ assembly: 'hg38' }, { assembly: 'mm39' }],
      },
    ],
  ])('a bare view object as the spec is its only view: %s', async (_, view) => {
    const resolved = await resolveAgainstConfig({
      instance: base,
      config: 'data/config.json',
      spec: view,
    })
    expect(resolved.spec).toEqual({ views: [view] })
    expect(assemblyFromSession(resolved.spec ?? {})).toBe('hg38')
  })
})
