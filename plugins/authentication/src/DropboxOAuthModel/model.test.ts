import configSchema from './configSchema.ts'
import stateModelFactory from './model.tsx'

function makeAccount() {
  return stateModelFactory(configSchema).create({
    type: 'DropboxOAuthInternetAccount',
    configuration: {
      type: 'DropboxOAuthInternetAccount',
      internetAccountId: 'testDropbox',
      clientId: 'test-client',
    },
  })
}

test('the authorization request asks Dropbox for offline access', () => {
  const account = makeAccount()
  // without this Dropbox issues no refresh token at all, so the account can
  // only ever last as long as its first access token
  expect(account.authFlowParams).toEqual({ token_access_type: 'offline' })
})

test('a 416 for a read past the end of the file comes back empty, not thrown', async () => {
  sessionStorage.clear()
  makeAccount().storeToken('good-token')
  globalThis.fetch = jest.fn(async () => new Response('', { status: 416 }))
  const location = {
    locationType: 'UriLocation' as const,
    uri: 'https://www.dropbox.com/s/past-eof/reads.bam',
  }

  const bytes = await makeAccount().openLocation(location).read(100, 5000)

  expect(bytes).toHaveLength(0)
})
