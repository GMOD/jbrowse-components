import path from 'node:path'

import first from '../../test_data/names/0.json' with { type: 'json' }
import last from '../../test_data/names/f.json' with { type: 'json' }
import meta from '../../test_data/names/meta.json' with { type: 'json' }
import HttpMap from './HttpMap.ts'

const names = {
  uri: 'https://example.com/names',
  locationType: 'UriLocation',
} as const

beforeEach(() => {
  jest.clearAllMocks()
})

function mockFetch(url: string | Request | URL) {
  let response: object = {}
  if (`${url}`.includes('names/meta.json')) {
    response = meta
  } else if (`${url}`.includes('names/0.json')) {
    response = first
  } else if (`${url}`.includes('names/f.json')) {
    response = last
  }
  return Promise.resolve(new Response(JSON.stringify(response)))
}

test('read from meta', async () => {
  jest.spyOn(global, 'fetch').mockImplementation(mockFetch)
  const hashMap = new HttpMap({ location: names })
  await hashMap.getBucket('apple')

  expect(await hashMap.getHashHexCharacters()).toBe(1)
  expect(await hashMap.getCompress()).toBe(0)
})

test('meta.json is only fetched once across multiple accessors', async () => {
  const spy = jest.spyOn(global, 'fetch').mockImplementation(mockFetch)
  const hashMap = new HttpMap({ location: names })

  await hashMap.getHashHexCharacters()
  await hashMap.getCompress()
  await hashMap.getTrackNames()

  const metaCalls = spy.mock.calls.filter(([url]) =>
    `${url}`.includes('meta.json'),
  )
  expect(metaCalls).toHaveLength(1)
})

test('get bucket contents', async () => {
  const spy = jest.spyOn(global, 'fetch').mockImplementation(mockFetch)
  const hashMap = new HttpMap({ location: names })

  await hashMap.getBucket('apple')
  expect(spy.mock.lastCall?.[0]).toBe('https://example.com/names/0.json')

  await hashMap.getBucket('apple3')
  expect(spy.mock.lastCall?.[0]).toBe('https://example.com/names/f.json')
})

test('a bucket generate-names.pl never wrote is empty, not an error', async () => {
  jest
    .spyOn(global, 'fetch')
    .mockImplementation(async url =>
      `${url}`.includes('meta.json')
        ? new Response(JSON.stringify(meta))
        : new Response('', { status: 404 }),
    )
  const hashMap = new HttpMap({ location: names })
  expect(await hashMap.getBucket('nonexistent')).toEqual({})
})

test('a missing meta.json is still an error', async () => {
  jest
    .spyOn(global, 'fetch')
    .mockImplementation(async () => new Response('', { status: 404 }))
  const hashMap = new HttpMap({ location: names })
  await expect(hashMap.getTrackNames()).rejects.toThrow('HTTP 404')
})

test('a names directory with a trailing slash reads the same files', async () => {
  const spy = jest.spyOn(global, 'fetch').mockImplementation(mockFetch)
  const hashMap = new HttpMap({
    location: { ...names, uri: 'https://example.com/names/' },
  })
  await hashMap.getTrackNames()
  expect(spy.mock.lastCall?.[0]).toBe('https://example.com/names/meta.json')
})

test('resolves a relative names directory against its baseUri', async () => {
  const spy = jest.spyOn(global, 'fetch').mockImplementation(mockFetch)
  const hashMap = new HttpMap({
    location: {
      uri: 'jb1/names/',
      baseUri: 'https://example.com/hub/config.json',
      locationType: 'UriLocation',
    },
  })
  await hashMap.getTrackNames()
  expect(spy.mock.lastCall?.[0]).toBe(
    'https://example.com/hub/jb1/names/meta.json',
  )
})

test('reads a local names directory, a missing bucket empty', async () => {
  const hashMap = new HttpMap({
    location: {
      localPath: path.join(__dirname, '../../test_data/names'),
      locationType: 'LocalPathLocation',
    },
  })
  expect(await hashMap.getBucket('apple')).toEqual(first)
  expect(await hashMap.getBucket('nonexistent')).toEqual({})
})

test('hash returns lowercase hex with no hyphens', () => {
  const map = new HttpMap({ location: names })
  const h = map.hash('test')
  expect(h).toMatch(/^[0-9a-f]+$/)
})
