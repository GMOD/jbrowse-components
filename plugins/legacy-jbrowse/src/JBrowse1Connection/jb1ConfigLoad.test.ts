import path from 'node:path'

import PluginManager from '@jbrowse/core/PluginManager'

import { fetchJb1 } from './jb1ConfigLoad.ts'

import type { Track } from './types.ts'

const files: Record<string, string> = {}

beforeEach(() => {
  for (const k of Object.keys(files)) {
    delete files[k]
  }
  global.fetch = jest.fn(async (url: unknown) => {
    const body = files[`${url}`]
    return body === undefined
      ? new Response('not found', { status: 404 })
      : new Response(body, { status: 200 })
  }) as typeof fetch
})

const dataDir = {
  uri: 'https://example.com/data/',
  locationType: 'UriLocation',
} as const

const pluginManager = new PluginManager()

const labels = (tracks: Track[]) => tracks.map(t => t.label)

test('reads tracks out of trackList.json', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    tracks: [{ label: 'genes', key: 'Genes', urlTemplate: 'g.bam' }],
  })
  const config = await fetchJb1(dataDir, pluginManager)
  expect(labels(config.tracks)).toEqual(['genes'])
  expect(config.dataDir).toEqual({
    uri: 'https://example.com/data',
    locationType: 'UriLocation',
  })
})

test('a data directory with no tracks.conf still loads', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    tracks: [{ label: 'genes', urlTemplate: 'g.bam' }],
  })
  const { tracks } = await fetchJb1(dataDir, pluginManager)
  expect(labels(tracks)).toEqual(['genes'])
})

test('a data directory with neither file fails, naming both', async () => {
  await expect(fetchJb1(dataDir, pluginManager)).rejects.toThrow(
    /could not read trackList.json or tracks.conf in https:\/\/example.com\/data: .*404/,
  )
})

test('reads the object-keyed tracks form', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    tracks: { genes: { key: 'Genes', urlTemplate: 'g.bam' } },
  })
  const { tracks } = await fetchJb1(dataDir, pluginManager)
  expect(labels(tracks)).toEqual(['genes'])
})

test('reads tracks.conf sections and merges them with trackList.json', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    tracks: [{ label: 'genes', urlTemplate: 'g.bam' }],
  })
  files['https://example.com/data/tracks.conf'] = [
    '[tracks.coverage]',
    'key = Coverage',
    'urlTemplate = cov.bw',
    'storeClass = JBrowse/Store/SeqFeature/BigWig',
  ].join('\n')
  const { tracks } = await fetchJb1(dataDir, pluginManager)
  expect(labels(tracks)).toEqual(['genes', 'coverage'])
  expect(tracks[1]!.storeClass).toBe('JBrowse/Store/SeqFeature/BigWig')
})

test('follows an include, once', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    include: ['more.json', 'more.json'],
    tracks: [{ label: 'genes', urlTemplate: 'g.bam' }],
  })
  files['https://example.com/data/more.json'] = JSON.stringify({
    tracks: [{ label: 'extra', urlTemplate: 'e.bam' }],
  })
  const { tracks } = await fetchJb1(dataDir, pluginManager)
  expect(labels(tracks)).toEqual(['genes', 'extra'])
})

test('an include cycle terminates', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    include: 'more.json',
    tracks: [{ label: 'genes', urlTemplate: 'g.bam' }],
  })
  files['https://example.com/data/more.json'] = JSON.stringify({
    include: 'trackList.json',
    tracks: [{ label: 'extra', urlTemplate: 'e.bam' }],
  })
  const { tracks } = await fetchJb1(dataDir, pluginManager)
  expect(labels(tracks)).toEqual(['genes', 'extra'])
})

test('fills {dataRoot} in track values', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    tracks: [{ label: 'genes', urlTemplate: '{dataRoot}/sub/g.bam' }],
  })
  const { tracks } = await fetchJb1(dataDir, pluginManager)
  expect(tracks[0]!.urlTemplate).toBe('https://example.com/data/sub/g.bam')
})

test('hoists a track config subobject, with the outer keys winning', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    tracks: [
      {
        label: 'genes',
        key: 'Outer',
        config: { key: 'Inner', urlTemplate: 'g.bam' },
      },
    ],
  })
  const { tracks } = await fetchJb1(dataDir, pluginManager)
  expect(tracks[0]).toEqual({
    label: 'genes',
    key: 'Outer',
    urlTemplate: 'g.bam',
  })
})

test('merges the tracks of one label, the file read later winning', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    include: 'more.json',
    tracks: [
      {
        label: 'genes',
        key: 'Old',
        urlTemplate: 'g.bam',
        metadata: { category: 'A', description: 'kept' },
      },
    ],
  })
  files['https://example.com/data/more.json'] = JSON.stringify({
    tracks: [{ label: 'genes', metadata: { category: 'B' } }],
  })
  files['https://example.com/data/tracks.conf'] =
    '[tracks.genes]\nkey = New name\n'
  const { tracks } = await fetchJb1(dataDir, pluginManager)
  expect(tracks).toEqual([
    {
      label: 'genes',
      key: 'New name',
      urlTemplate: 'g.bam',
      metadata: { category: 'B', description: 'kept' },
    },
  ])
})

test('a file is relative to its baseUrl, or else to the config file naming it', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    include: [{ url: '{dataRoot}/sub/more.json' }],
    tracks: [
      { label: 'here', urlTemplate: 'g.bam' },
      {
        label: 'elsewhere',
        baseUrl: 'https://other.org/d/',
        urlTemplate: 'e.bam',
        baiUrlTemplate: 'idx/e.bai',
      },
    ],
  })
  files['https://example.com/data/sub/more.json'] = JSON.stringify({
    tracks: [{ label: 'nclist', urlTemplate: 'n/{refseq}/trackData.json' }],
  })
  const { tracks } = await fetchJb1(dataDir, pluginManager)
  expect(tracks.map(t => t.urlTemplate)).toEqual([
    'g.bam',
    'https://other.org/d/e.bam',
    'https://example.com/data/sub/n/{refseq}/trackData.json',
  ])
  expect(tracks[1]!.baiUrlTemplate).toBe('https://other.org/d/idx/e.bai')
})

test('lists every track of one file, whatever their labels', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    tracks: [
      { key: 'A', urlTemplate: 'a.bam', baiUrlTemplate: 'odd.bai' },
      { key: 'B', urlTemplate: 'b.bam' },
      { label: 'x', urlTemplate: 'c.bam' },
      { label: 'x', urlTemplate: 'd.bam' },
    ],
  })
  const { tracks } = await fetchJb1(dataDir, pluginManager)
  expect(tracks.map(t => t.urlTemplate)).toEqual([
    'a.bam',
    'b.bam',
    'c.bam',
    'd.bam',
  ])
  expect(tracks[1]!.baiUrlTemplate).toBeUndefined()
})

test('a track given a new file drops the old store and index', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    tracks: [
      {
        label: 'g',
        key: 'Reads',
        storeClass: 'JBrowse/Store/SeqFeature/BAM',
        urlTemplate: 'old.bam',
        baiUrlTemplate: 'odd.bai',
      },
    ],
  })
  files['https://example.com/data/tracks.conf'] =
    '[tracks.g]\nurlTemplate = new.cram\n'
  const { tracks } = await fetchJb1(dataDir, pluginManager)
  expect(tracks).toEqual([
    { label: 'g', key: 'Reads', urlTemplate: 'new.cram' },
  ])
})

test('ignores a baseUrl that is relative, null or malformed', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    baseUrl: 'data/',
    tracks: [
      { label: 'a', urlTemplate: 'a.bam' },
      { label: 'b', baseUrl: null, urlTemplate: 'b.bam' },
      { label: 'c', baseUrl: 'http://[bad', urlTemplate: 'c.bam' },
    ],
  })
  const { tracks } = await fetchJb1(dataDir, pluginManager)
  expect(tracks.slice(0, 2).map(t => t.urlTemplate)).toEqual(['a.bam', 'b.bam'])
  expect(labels(tracks)).toEqual(['a', 'b', 'c'])
})

test('names the includes it cannot read or parse, and loads the rest', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    include: ['gone.json', 'bad.json', 5, { format: 'JB_json' }, 'good.json'],
  })
  files['https://example.com/data/bad.json'] = '{ "tracks": [ }'
  files['https://example.com/data/good.json'] = JSON.stringify({
    tracks: [{ label: 'genes', urlTemplate: 'g.bam' }],
  })
  const { tracks, unreadIncludes } = await fetchJb1(dataDir, pluginManager)
  expect(labels(tracks)).toEqual(['genes'])
  expect(unreadIncludes.map(u => u.path)).toEqual([
    'https://example.com/data/gone.json',
    'https://example.com/data/bad.json',
    '5',
    '{"format":"JB_json"}',
  ])
})

test('does not read an include on this computer from a data directory on the web', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    include: 'file:///etc/more.json',
  })
  const { unreadIncludes } = await fetchJb1(dataDir, pluginManager)
  expect(unreadIncludes).toEqual([
    {
      path: 'file:///etc/more.json',
      error: expect.objectContaining({
        message: expect.stringContaining('names a file on this computer'),
      }),
    },
  ])
})

test('does not read an include on this computer that a file on the web names', async () => {
  const dir = path.join(__dirname, '../../test_data/jb1_web_include')
  files['https://example.com/more.json'] = JSON.stringify({
    include: 'file:///etc/more.json',
    tracks: [{ label: 'genes', urlTemplate: 'g.bam' }],
  })
  const { tracks, unreadIncludes } = await fetchJb1(
    { uri: `file://${dir}`, locationType: 'UriLocation' },
    pluginManager,
  )
  expect(labels(tracks)).toEqual(['genes'])
  expect(unreadIncludes.map(u => u.path)).toEqual(['file:///etc/more.json'])
  expect(`${unreadIncludes[0]!.error}`).toMatch(/file on this computer/)
})

test('leaves NCList {refseq} alone', async () => {
  files['https://example.com/data/trackList.json'] = JSON.stringify({
    tracks: [{ label: 'genes', urlTemplate: 'tracks/g/{refseq}/t.json' }],
  })
  const { tracks } = await fetchJb1(dataDir, pluginManager)
  expect(tracks[0]!.urlTemplate).toBe('tracks/g/{refseq}/t.json')
})

test('resolves a relative data directory against its baseUri, keeping its account', async () => {
  files['https://cfg.example.org/hub/jb1data/trackList.json'] = JSON.stringify({
    include: '../shared/more.json',
    tracks: [{ label: 'genes', urlTemplate: 'g.bam' }],
  })
  files['https://cfg.example.org/hub/shared/more.json'] = JSON.stringify({
    tracks: [{ label: 'extra', urlTemplate: 'e.bam' }],
  })
  const config = await fetchJb1(
    {
      uri: 'jb1data/',
      baseUri: 'https://cfg.example.org/hub/config.json',
      internetAccountId: 'hubAccount',
      locationType: 'UriLocation',
    },
    pluginManager,
  )
  expect(labels(config.tracks)).toEqual(['genes', 'extra'])
  expect(config.dataDir).toEqual({
    uri: 'https://cfg.example.org/hub/jb1data',
    baseUri: 'https://cfg.example.org/hub/config.json',
    internetAccountId: 'hubAccount',
    locationType: 'UriLocation',
  })
})

test('reads a local data directory', async () => {
  const dir = path.join(__dirname, '../../test_data/jb1_local')
  const config = await fetchJb1(
    { localPath: `${dir}/`, locationType: 'LocalPathLocation' },
    pluginManager,
  )
  expect(labels(config.tracks)).toEqual(['genes'])
  expect(config.tracks[0]!.urlTemplate).toBe(`${dir}/tracks/genes.bam`)
  expect(config.dataDir).toEqual({
    localPath: dir,
    locationType: 'LocalPathLocation',
  })
})
