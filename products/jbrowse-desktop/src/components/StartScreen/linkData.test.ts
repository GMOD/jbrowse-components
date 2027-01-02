import { assertReadsNoLocalFiles, linkData } from './linkData.ts'

const page = 'https://jbrowse.org/code/jb2/main/'

const track = (location: object) => ({
  sessionTracks: [
    {
      type: 'AlignmentsTrack',
      trackId: 't',
      adapter: { type: 'BamAdapter', bamLocation: location },
    },
  ],
})

test.each([
  ['a localPath', { localPath: '/home/me/.ssh/id_rsa' }],
  ['a file: uri', { uri: 'file:///etc/passwd' }],
  // on Windows, opening this connects to the host and offers it credentials
  ['a network share', { uri: 'file://attacker.example/share/x.bam' }],
  ['a Windows path', { uri: 'C:\\Users\\me\\x.bam' }],
  [
    'a file: base under a relative uri',
    { uri: 'x.bam', baseUri: 'file:///home/me/' },
  ],
])('a link naming %s is refused', (_, location) => {
  expect(() => linkData(track(location), page)).toThrow(
    /names a file on this computer/,
  )
})

test('a bare file: string is refused wherever it sits', () => {
  expect(() => {
    assertReadsNoLocalFiles({
      adapter: { type: 'MultiWiggleAdapter', bigWigs: ['file:///a.bw'] },
    })
  }).toThrow(/this computer \(\/a\.bw\)/)
})

// each is opened as `file:`, whatever the characters around or inside it
test.each([
  ' file://host/share/x.bw',
  '\u0000file://host/share/x.bw',
  'fi\nle://host/share/x.bw',
  '\tFILE:///a.bw',
  'file:\\\\host\\share\\x.bw',
  'file://host/share/%ZZ.bw',
])('an address URL parsing reads as a file is refused: %j', uri => {
  expect(() => linkData({ adapter: { bigWigs: [uri] } }, page)).toThrow(
    /names a file on this computer/,
  )
  expect(() => linkData(track({ uri }), page)).toThrow(
    /names a file on this computer/,
  )
})

test('a string beside an empty baseUri is read as a file with no base', () => {
  expect(() => {
    assertReadsNoLocalFiles({ bigWigs: ['//host/share/x.bw'], baseUri: '' })
  }).toThrow(/\/\/host\/share\/x\.bw/)
})

// with no base of its own, a rooted or relative path is a local one on Desktop
test.each([
  { type: 'MultiWiggleAdapter', bigWigs: ['//host/share/x'], baseUri: '' },
  { type: 'MCScanAnchorsAdapter', bed1: '//host/share/x', bed2: '../x' },
  { type: 'BgzipMafAdapter', mafGzLocation: {}, tree: '/x.nh' },
])("$type's bare paths resolve against the link's page", adapter => {
  expect(linkData({ adapter }, page).adapter.baseUri).toBe(page)
})

test("an htsget server written as a string resolves against the link's page", () => {
  expect(
    linkData({ adapter: { htsgetBase: '//host/share' } }, page).adapter,
  ).toEqual({ htsgetBase: { uri: '//host/share', baseUri: page } })
})

test('a newick tree and text starting with a slash are left alone', () => {
  const data = { name: '/a', rows: { tree: '(a,b);' } }
  expect(linkData(structuredClone(data), page)).toEqual(data)
})

// JBrowse Web resolves a spec's files against its page, so a path that would
// be local with no base is a file on that server
test("a spec's relative and rooted files resolve against the link's page", () => {
  const data = linkData(track({ uri: '/data/x.bam' }), page)
  expect(data.sessionTracks[0]!.adapter.bamLocation).toEqual({
    uri: '/data/x.bam',
    baseUri: page,
  })
})

test('remote data passes', () => {
  expect(() =>
    linkData(track({ uri: 'https://example.com/x.bam' }), page),
  ).not.toThrow()
})
