import {
  formatHubLoadSummary,
  htmlLink,
  htmlPage,
  hubBaseUrl,
  makeLoc,
  makeLocFromUri,
} from './util.ts'

import type { HubLocation } from './util.ts'

function uri(s: string, baseUri?: string): HubLocation {
  return { uri: s, baseUri, locationType: 'UriLocation' }
}
function local(localPath: string): HubLocation {
  return { localPath, locationType: 'LocalPathLocation' }
}

test('hubBaseUrl resolves uri against baseUri', () => {
  expect(hubBaseUrl(uri('hub.txt', 'https://x.org/a/'))).toBe(
    'https://x.org/a/hub.txt',
  )
})

test('hubBaseUrl turns a posix local path into a file:// url', () => {
  expect(hubBaseUrl(local('/home/u/hub.txt'))).toBe('file:///home/u/hub.txt')
})

test('hubBaseUrl turns a windows local path into a file:// url', () => {
  expect(hubBaseUrl(local('C:\\Users\\u\\hub.txt'))).toBe(
    'file:///C:/Users/u/hub.txt',
  )
})

test('makeLocFromUri resolves a remote sibling path', () => {
  expect(makeLocFromUri('genomes.txt', 'https://x.org/a/hub.txt')).toEqual({
    uri: 'https://x.org/a/genomes.txt',
    locationType: 'UriLocation',
  })
})

test('makeLocFromUri resolves a local sibling path back to a local path', () => {
  expect(
    makeLocFromUri('genomes.txt', hubBaseUrl(local('/home/u/hub.txt'))),
  ).toEqual({
    localPath: '/home/u/genomes.txt',
    locationType: 'LocalPathLocation',
  })
})

test('makeLocFromUri resolves a local subdir + windows base', () => {
  expect(
    makeLocFromUri(
      'volvox/trackDb.txt',
      hubBaseUrl(local('C:\\Users\\u\\hub.txt')),
    ),
  ).toEqual({
    localPath: 'C:/Users/u/volvox/trackDb.txt',
    locationType: 'LocalPathLocation',
  })
})

test('makeLocFromUri decodes spaces in local paths', () => {
  expect(
    makeLocFromUri('my file.bam', hubBaseUrl(local('/home/u/trackDb.txt'))),
  ).toEqual({
    localPath: '/home/u/my file.bam',
    locationType: 'LocalPathLocation',
  })
})

test('makeLoc resolves remote track data against its trackDb', () => {
  expect(makeLoc('tiny.bam', uri('https://x.org/volvox/trackDb.txt'))).toEqual({
    uri: 'https://x.org/volvox/tiny.bam',
    locationType: 'UriLocation',
  })
})

test('makeLoc resolves local track data against its trackDb', () => {
  expect(makeLoc('tiny.bam', local('/home/u/volvox/trackDb.txt'))).toEqual({
    localPath: '/home/u/volvox/tiny.bam',
    locationType: 'LocalPathLocation',
  })
})

test('makeLoc resolves .. segments', () => {
  expect(makeLoc('../data/x.bw', local('/home/u/sub/trackDb.txt'))).toEqual({
    localPath: '/home/u/data/x.bw',
    locationType: 'LocalPathLocation',
  })
})

test('makeLoc uses the fallback when the path is empty', () => {
  expect(
    makeLoc('', local('/home/u/volvox/trackDb.txt'), 'tiny.bam.bai'),
  ).toEqual({
    localPath: '/home/u/volvox/tiny.bam.bai',
    locationType: 'LocalPathLocation',
  })
  expect(
    makeLoc('', uri('https://x.org/volvox/trackDb.txt'), 'tiny.bam.bai'),
  ).toEqual({
    uri: 'https://x.org/volvox/tiny.bam.bai',
    locationType: 'UriLocation',
  })
})

test.each([
  'file:///etc/hosts',
  'file://fileserver/share/x.bam',
  'ftp://x.org/x.bam',
])('a hub on the web cannot name a file that is not on the web: %s', path => {
  expect(() => makeLoc(path, uri('https://x.org/hub/trackDb.txt'))).toThrow(
    'a hub on the web can only name files served over http or https',
  )
})

test('a hub on the web can name files on another web host', () => {
  expect(
    makeLoc('http://y.org/x.bam', uri('https://x.org/hub/trackDb.txt')),
  ).toEqual({ uri: 'http://y.org/x.bam', locationType: 'UriLocation' })
})

test('a hub opened from this computer can name an absolute local file', () => {
  expect(
    makeLoc('file:///data/x.bam', local('/home/u/hub/trackDb.txt')),
  ).toEqual({ localPath: '/data/x.bam', locationType: 'LocalPathLocation' })
})

// `html`/`htmlPath` are hub-controlled text going into markup, and the anchor
// is stored in metadata rather than rendered through the sanitizer every
// current reader happens to sit behind. The label side is the one `new URL`
// does not already percent-encode, so it is the side that carries the risk.
test('htmlLink escapes hub-controlled text on both sides of the tag', () => {
  const link = htmlLink('"><img src=x onerror=alert(1)>', 'https://x.org/hub/')
  const label = link.slice(link.indexOf('>') + 1, link.lastIndexOf('</a>'))
  expect(label).toBe('&quot;&gt;&lt;img src=x onerror=alert(1)&gt;')
  expect(link).not.toContain('<img')
  expect(link.match(/"/g)).toHaveLength(2)
})

// the first is how the human GenArk hub names its gap track's page
test('htmlPage ends a relative page a hub names without .html', () => {
  expect(htmlPage('html/GCF_000001405.40_GRCh38.p14.gap')).toBe(
    'html/GCF_000001405.40_GRCh38.p14.gap.html',
  )
  expect(htmlPage('html/gap.html')).toBe('html/gap.html')
  expect(htmlPage('https://lab.org/about')).toBe('https://lab.org/about')
})

test('formatHubLoadSummary says what was wrong with the tracks left out', () => {
  const errors = [new Error('Track a is missing x'), new Error('other')]
  expect(
    formatHubLoadSummary({ hg38: 5 }, [], [], [], errors.slice(0, 1)),
  ).toBe(
    'Loaded data from these assemblies: hg38 (5 tracks). Left out 1 track because: Track a is missing x',
  )
  expect(formatHubLoadSummary({}, [], [], [], errors)).toBe(
    'Left out 2 tracks, the first because: Track a is missing x',
  )
})
