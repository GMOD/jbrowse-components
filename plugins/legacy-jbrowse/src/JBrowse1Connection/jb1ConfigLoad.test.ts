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
    'could not read trackList.json or tracks.conf in https://example.com/data',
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
