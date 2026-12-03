import { locationExists } from './index.ts'

const location = {
  uri: 'reads.bam.csi',
  baseUri: 'https://data.mylab.org/run/',
  locationType: 'UriLocation' as const,
}

test.each([
  [200, true],
  [404, false],
])('a URL answering %s to a HEAD exists: %s', async (status, exists) => {
  const fetch = jest.fn(async () => new Response(null, { status }))
  globalThis.fetch = fetch

  expect(await locationExists(location)).toBe(exists)
  expect(fetch.mock.calls).toEqual([
    [
      'https://data.mylab.org/run/reads.bam.csi',
      { method: 'HEAD', cache: 'no-store' },
    ],
  ])
})

test('a request that fails is a file that is not there', async () => {
  globalThis.fetch = jest.fn(async () => {
    throw new TypeError('Failed to fetch')
  })

  expect(await locationExists(location)).toBe(false)
})
