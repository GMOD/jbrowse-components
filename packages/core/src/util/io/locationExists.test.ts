import { InternetAccount } from '../../pluggableElementTypes/models/InternetAccountModel.ts'
import { locationExists } from './index.ts'

import type PluginManager from '../../PluginManager.ts'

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

// a server can answer 401 for a file that is not there, and Add Track asks for
// several names an index might have
test('a login refused for one is not asked for again', async () => {
  const getTokenFromUser = jest.fn()
  const account = InternetAccount.actions(() => ({ getTokenFromUser })).create({
    type: 'InternetAccount',
    configuration: { type: 'InternetAccount', internetAccountId: 'lab' },
  })
  account.storeToken('T')
  globalThis.fetch = jest.fn(async () => new Response(null, { status: 401 }))

  expect(
    await locationExists(location, {
      rootModel: {
        internetAccounts: [account],
        findAppropriateInternetAccount: () => account,
      },
    } as unknown as PluginManager),
  ).toBe(false)
  expect(getTokenFromUser).not.toHaveBeenCalled()
  expect(account.retrieveToken()).toBe('T')
})
