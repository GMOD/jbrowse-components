import list from '../../../../../demos/moved-files.json' with { type: 'json' }
import {
  MOVED_FILES_URL,
  followMovedFiles,
  readMovedFiles,
} from './movedFiles.ts'

const bucket = 'https://genome-browser.s3.amazonaws.com/'
const upstream = 'https://hgdownload.soe.ucsc.edu/'
const moved = [{ from: bucket, to: upstream }]

beforeEach(() => {
  localStorage.clear()
  fetchMock.resetMocks()
})

test('every file of a session on a closed host is read from the new one', () => {
  const at = (host: string) => ({
    assemblies: [
      {
        name: 'hg38',
        sequence: {
          adapter: {
            twoBitLocation: { uri: `${host}hg38.2bit`, baseUri: 'https://a/' },
          },
        },
      },
    ],
    tracks: [
      { trackId: 'a', adapter: { bigWigs: [`${host}a.bw`, 'https://b/b.bw'] } },
      { trackId: 'b', adapter: { vcfGzLocation: { uri: `${host}b.vcf.gz` } } },
    ],
    defaultSession: {
      sessionTracks: [{ trackId: 'c', adapter: { uri: `${host}c.bb` } }],
      trackConfigDeltas: { a: { adapter: { uri: `${host}d.bw` } } },
    },
  })
  expect(followMovedFiles(at(bucket), moved)).toEqual(at(upstream))
})

test('a relative address moves by where its config was served from', () => {
  const baseUri = 'https://jbrowse.org/ucsc/hg38/config.json'
  const node = { uri: 'trix/hg38.ix', baseUri }
  expect(
    followMovedFiles(node, [
      { from: 'https://jbrowse.org/ucsc/', to: 'https://new.org/' },
    ]),
  ).toEqual({ uri: 'https://new.org/hg38/trix/hg38.ix', baseUri })
  expect(followMovedFiles(node, moved)).toEqual(node)
})

test('the most exact move wins', () => {
  const file = `${bucket}hs1.sizes`
  expect(
    followMovedFiles({ uri: file }, [
      { from: file, to: 'https://x/hs1.sizes.txt' },
      ...moved,
    ]),
  ).toEqual({ uri: 'https://x/hs1.sizes.txt' })
})

test('a file behind a login, a link to read and a plugin stay as they are', () => {
  const session = {
    plugins: [{ name: 'P', url: `${bucket}p.js` }],
    tracks: [
      { metadata: { source: `${bucket}readme.html` } },
      { adapter: { uri: `${bucket}a.bam`, internetAccountId: 'lab' } },
    ],
  }
  expect(followMovedFiles(session, moved)).toEqual(session)
})

test('the last list read is used when jbrowse.org cannot be reached', async () => {
  fetchMock.mockResponseOnce(JSON.stringify({ moved }))
  expect(await readMovedFiles()).toEqual(moved)
  expect(fetchMock.mock.calls[0]![0]).toBe(MOVED_FILES_URL)

  fetchMock.mockRejectOnce(new Error('offline'))
  expect(await readMovedFiles()).toEqual(moved)
})

test.each(['<html>', '[]', '{"moved":{}}', 'null'])(
  'a broken list moves nothing: %s',
  async body => {
    fetchMock.mockResponseOnce(body)
    expect(await readMovedFiles()).toEqual([])
  },
)

test('an entry that would move everything, or to an open connection, is skipped', async () => {
  fetchMock.mockResponseOnce(
    JSON.stringify({
      moved: [
        { from: '', to: upstream },
        { from: 'https://', to: upstream },
        { from: bucket, to: 'http://plain.example/' },
        null,
        ...moved,
      ],
    }),
  )
  expect(await readMovedFiles()).toEqual(moved)
})

test('the published list names whole hosts, folders or files, each moved once', () => {
  const { moved } = list
  for (const { from, to } of moved) {
    expect(from).toMatch(/^https?:\/\/[^/]+\//)
    expect(to).toMatch(/^https:\/\/[^/]+\//)
    expect(from.endsWith('/')).toBe(to.endsWith('/'))
    expect(moved.filter(m => to.startsWith(m.from))).toEqual([])
  }
  expect(new Set(moved.map(m => m.from)).size).toBe(moved.length)
})
