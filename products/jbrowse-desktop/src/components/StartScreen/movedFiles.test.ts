import list from '../../../../../demos/moved-files.json' with { type: 'json' }
import {
  MOVED_FILES_URL,
  followMovedFiles,
  readMovedFiles,
} from './movedFiles.ts'

import type { MovedFile } from './movedFiles.ts'
import type { JBrowseConfigInput } from './types.ts'

const bucket = 'https://genome-browser.s3.amazonaws.com/'
const upstream = 'https://hgdownload.soe.ucsc.edu/'
const moved = [{ from: bucket, to: upstream }]

function config(input: Record<string, unknown>) {
  return input as JBrowseConfigInput
}

// where one file ends up after a session is opened, saved and opened again
function openTwice(uri: string, moves: MovedFile[], baseUri?: string) {
  const once = followMovedFiles(config({ tracks: [{ uri, baseUri }] }), moves)
  const twice = followMovedFiles(once, moves)
  expect(twice).toEqual(once)
  return (twice.tracks as unknown as { uri: string }[])[0]!.uri
}

beforeEach(() => {
  fetchMock.resetMocks()
})

test('every file of a session on a closed host is read from the new one', () => {
  const at = (host: string) =>
    config({
      assemblies: [
        {
          name: 'hg38',
          refNameAliases: `${host}hg38.chromAlias.txt`,
          sequence: {
            adapter: { uri: `${host}hg38.2bit`, chromSizes: `${host}sizes` },
          },
        },
      ],
      tracks: [
        { adapter: { bigWigs: [`${host}a.bw`, 'https://b/b.bw'] } },
        { adapter: { uri: `${host}b.maf.gz`, tree: `${host}b.nh` } },
      ],
      connections: [{ hubTxtLocation: { uri: `${host}hub.txt` } }],
      aggregateTextSearchAdapters: [`${host}trix.ix`],
      defaultSession: {
        sessionTracks: [{ adapter: { uri: `${host}c.bb` } }],
        trackConfigDeltas: { a: { adapter: { uri: `${host}d.bw` } } },
      },
    })
  expect(followMovedFiles(at(bucket), moved)).toEqual(at(upstream))
})

test('plugins, logins, the share server and links to read stay as they are', () => {
  const session = config({
    plugins: [
      { name: 'A', url: `${bucket}a.js` },
      { name: 'B', umdLoc: { uri: `${bucket}b.js` } },
      { esmLoc: { uri: `${bucket}c.js` } },
    ],
    internetAccounts: [{ tokenEndpoint: `${bucket}token` }],
    configuration: { shareURL: `${bucket}share` },
    tracks: [{ metadata: { source: `${bucket}readme.html` } }],
  })
  expect(followMovedFiles(session, moved)).toEqual(session)
})

test('a relative address moves by where its config was served from', () => {
  const baseUri = 'https://jbrowse.org/ucsc/hg38/config.json'
  const folder = { from: 'https://jbrowse.org/ucsc/', to: 'https://new.org/' }
  expect(openTwice('trix/hg38.ix', [folder], baseUri)).toBe(
    'https://new.org/hg38/trix/hg38.ix',
  )
  const configAlone = { from: baseUri, to: 'https://new.org/config.json' }
  expect(openTwice('trix/hg38.ix', [configAlone], baseUri)).toBe('trix/hg38.ix')
})

test('a rename that keeps the start of the address happens once', () => {
  const sizes = { from: 'https://a/x.sizes', to: 'https://a/x.sizes.txt' }
  expect(openTwice('https://a/x.sizes', [sizes])).toBe('https://a/x.sizes.txt')
  const down = { from: 'https://a/', to: 'https://a/archive/' }
  expect(openTwice('https://a/x.bw', [down])).toBe('https://a/archive/x.bw')
  const up = { from: 'https://a/archive/', to: 'https://a/' }
  expect(openTwice('https://a/archive/x.bw', [up])).toBe('https://a/x.bw')
})

test('the most exact move wins, and one to itself keeps a file where it is', () => {
  const renamed = { from: `${bucket}hs1`, to: `${upstream}hs1.txt` }
  const kept = { from: `${bucket}kept.bw`, to: `${bucket}kept.bw` }
  const moves = [renamed, kept, ...moved]
  expect(openTwice(`${bucket}hs1`, moves)).toBe(`${upstream}hs1.txt`)
  expect(openTwice(`${bucket}kept.bw`, moves)).toBe(`${bucket}kept.bw`)
  expect(openTwice(`${bucket}other.bw`, moves)).toBe(`${upstream}other.bw`)
})

test('entries and fields this version does not know are passed over', async () => {
  fetchMock.mockResponseOnce(
    JSON.stringify({
      version: 2,
      moved: [
        { from: '', to: upstream },
        { from: 'https://', to: upstream },
        { from: bucket, to: 'http://plain.example/' },
        { pattern: '.*', to: upstream },
        null,
        { ...moved[0], note: 'closed in 2027' },
      ],
    }),
  )
  expect(await readMovedFiles()).toMatchObject(moved)
  expect(fetchMock.mock.calls[0]![0]).toBe(MOVED_FILES_URL)
})

test.each(['<html>', '[]', '{"moved":{}}', 'null'])(
  'a broken list moves nothing: %s',
  async body => {
    fetchMock.mockResponseOnce(body)
    expect(await readMovedFiles()).toEqual([])
  },
)

test('a session opens as saved when jbrowse.org cannot be reached', async () => {
  fetchMock.mockRejectOnce(new Error('offline'))
  expect(await readMovedFiles()).toEqual([])
})

test('the published list names whole hosts, folders or files, each moved once', () => {
  const { moved } = list
  for (const { from, to } of moved) {
    expect(from).toMatch(/^https?:\/\/[^/]+\//)
    expect(to).toMatch(/^https:\/\/[^/]+\//)
    expect(from.endsWith('/')).toBe(to.endsWith('/'))
    expect(moved.filter(m => m.from !== from && to.startsWith(m.from))).toEqual(
      [],
    )
  }
  expect(new Set(moved.map(m => m.from)).size).toBe(moved.length)
})
