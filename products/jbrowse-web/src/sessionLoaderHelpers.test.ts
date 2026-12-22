import { buildLgvInit, fetchRemoteConfig } from './sessionLoaderHelpers.ts'
import { configNeedsNoPrompt } from './trustedPlugins.ts'

test('buildLgvInit splits the regions param into a list', () => {
  expect(
    buildLgvInit({ assembly: 'hg38', regions: 'chr1,chr2,chr3' }).regions,
  ).toEqual(['chr1', 'chr2', 'chr3'])
})

test('buildLgvInit leaves regions undefined without a regions param', () => {
  expect(
    buildLgvInit({ assembly: 'hg38', loc: 'chr1:1-100' }).regions,
  ).toBeUndefined()
})

// jsdom serves the suite from http://localhost/
function serveConfigFrom(url: string) {
  jest.spyOn(global, 'fetch').mockImplementation(async () => {
    const response = Response.json({
      assemblies: [
        {
          name: 'volvox',
          sequence: {
            adapter: {
              type: 'TwoBitAdapter',
              twoBitLocation: {
                uri: 'volvox.2bit',
                locationType: 'UriLocation',
              },
            },
          },
        },
      ],
    })
    Object.defineProperty(response, 'url', { value: url })
    return response
  })
}

function stampedBaseUri(config: Record<string, unknown>) {
  return /"baseUri":"([^"]+)"/.exec(JSON.stringify(config))?.[1]
}

afterEach(() => {
  jest.restoreAllMocks()
})

test('a config redirected to another origin is judged and resolved by where it was served from', async () => {
  serveConfigFrom('https://elsewhere.example/data/config.json')
  const { config, configUri } = await fetchRemoteConfig('config.json')

  expect(configUri.href).toBe('https://elsewhere.example/data/config.json')
  expect(configNeedsNoPrompt(configUri, window.location)).toBe(false)
  expect(stampedBaseUri(config)).toBe(
    'https://elsewhere.example/data/config.json',
  )
})

test('a config that cannot be reached is named in the error', async () => {
  jest
    .spyOn(global, 'fetch')
    .mockRejectedValue(new TypeError('Failed to fetch'))
  await expect(fetchRemoteConfig('data/config.json')).rejects.toThrow(
    'Failed to fetch fetching data/config.json',
  )
})

test('a config served from where it was requested keeps the requested url', async () => {
  serveConfigFrom('http://localhost/data/config.json?rand=0.5')
  const { config, configUri } = await fetchRemoteConfig('data/config.json')

  expect(configUri.href).toBe('http://localhost/data/config.json')
  expect(configNeedsNoPrompt(configUri, window.location)).toBe(true)
  expect(stampedBaseUri(config)).toBe('http://localhost/data/config.json')
})

test('the cache-buster joins the query a config url already has', async () => {
  serveConfigFrom('https://h.example/config.json')
  window.__jbrowseCacheBuster = true
  try {
    await fetchRemoteConfig('https://h.example/config.json?token=abc')
  } finally {
    window.__jbrowseCacheBuster = undefined
  }
  expect(fetch).toHaveBeenCalledWith(
    expect.stringMatching(/config\.json\?token=abc&rand=[\d.]+$/),
  )
})
