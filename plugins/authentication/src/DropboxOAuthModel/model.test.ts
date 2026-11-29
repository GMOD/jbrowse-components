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

// The range cache reads a 416 as the end of the file, which a bgzf reader's
// over-read of the last block relies on; thrown here, it never saw one
test('a read past the end of the file comes back empty', async () => {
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
