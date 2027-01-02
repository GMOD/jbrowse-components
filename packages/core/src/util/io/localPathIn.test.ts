import { localFileRefusal, localPathIn } from './index.ts'

import type { FileLocation } from '../types/data.ts'

const file = { uri: 'file:///x.bb' }

test.each([
  { description: 'File: GSM123.bb, called with MACS2' },
  { name: 'T:/A ratio', category: ['C:/lab'] },
  { metadata: { localPath: '/lab/x.bb' } },
  { metadata: { source: 'C:\\lab\\x.bb' } },
  { sequence: { metadata: file } },
  { adapter: { type: 'FromConfigAdapter', features: [{ note: 'File: a' }] } },
  {
    bigBedLocation: {
      uri: 'https://example.com/x.bb',
      baseUri: 'file:///lab/',
      locationType: 'UriLocation',
    },
  },
])('%j names no file on this computer', track => {
  expect(localPathIn({ tracks: [track] })).toBeUndefined()
})

// the last three are keyed by a config's own names, so a file can sit under any
test.each([
  { adapter: { bigBedLocation: file, metadata: {} } },
  { description: 'File: a', adapter: { bigWigs: ['file:///x.bb'] } },
  { adapter: { bigBedLocation: { uri: 'x.bb', baseUri: 'file:///' } } },
  { adapter: { vcfGzLocationMap: { metadata: file } } },
  { trackConfigDeltas: { features: { adapter: file } } },
  { connectionTextSearchAdapters: { category: [file] } },
])('%j names one', value => {
  expect(localPathIn(value)).toBe('/x.bb')
})

test('a page in a browser reads no path on this computer, so none is refused', async () => {
  const source: FileLocation = { uri: 'jb1/data', locationType: 'UriLocation' }
  const rooted = { uri: '/tracks/x.bam' }
  expect(localFileRefusal(rooted, source)).toMatch(/\/tracks\/x\.bam/)

  jest.resetModules()
  jest.doMock('../environment.ts', () => ({
    ...jest.requireActual('../environment.ts'),
    isNode: false,
    isElectron: false,
  }))
  const inBrowser = await import('./index.ts')
  expect(inBrowser.localFileRefusal(rooted, source)).toBeUndefined()
})
