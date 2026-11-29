import { types } from '@jbrowse/mobx-state-tree'

import configSchema from './configSchema.ts'
import stateModelFactory from './model.tsx'

function accountSnapshot(validateWithHEAD = true, name?: string) {
  return {
    type: 'HTTPBasicInternetAccount' as const,
    // a snapshot, not configSchema.create: ConfigurationReference stores an
    // instance by identifier, which nothing in this bare tree can resolve
    configuration: {
      type: 'HTTPBasicInternetAccount',
      internetAccountId: 'testBasic',
      domains: ['data.example.com'],
      validateWithHEAD,
      name,
    },
  }
}

function makeAccount(validateWithHEAD = true) {
  return stateModelFactory(configSchema).create(
    accountSnapshot(validateWithHEAD),
  )
}

const location = {
  locationType: 'UriLocation' as const,
  uri: 'https://data.example.com/file.bw',
}

let fetchMock: jest.Mock<Promise<Response>, [RequestInfo, RequestInit?]>

beforeEach(() => {
  sessionStorage.clear()
  fetchMock = jest.fn()
  globalThis.fetch = fetchMock as unknown as typeof fetch
})

test('a stored credential is sent as a Basic header and not re-proven per request', async () => {
  makeAccount().storeToken('dXNlcjpwdw==')
  fetchMock.mockResolvedValue(new Response('data'))
  const fetcher = makeAccount().getFetcher(location)

  await fetcher(location.uri)
  await fetcher(location.uri)

  expect(fetchMock).toHaveBeenCalledTimes(2)
  expect(
    new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('Authorization'),
  ).toBe('Basic dXNlcjpwdw==')
})

// The same latch the OAuth accounts had: nothing can renew a password but the
// user, so a credential the server rejects has to leave the cache or the dialog
// is never reopened and every later read throws the identical error.
test('a credential the server rejects is dropped, so the next read can prompt again', async () => {
  makeAccount().storeToken('d3Jvbmc=')
  fetchMock.mockResolvedValue(new Response('nope', { status: 401 }))

  await expect(
    makeAccount().getFetcher(location)(location.uri),
  ).rejects.toThrow('HTTP 401 - Error validating token - nope')

  // the read, then validateToken's HEAD confirming the credential is the problem
  expect(fetchMock).toHaveBeenCalledTimes(2)
  expect(makeAccount().retrieveToken()).toBeUndefined()
})

// validateToken hands the same credential straight back when the HEAD check is
// off, and re-running the request with a token that just failed only buys a
// second identical 401
test('with validateWithHEAD off a 401 comes back as-is, with no extra request', async () => {
  makeAccount(false).storeToken('d3Jvbmc=')
  fetchMock.mockResolvedValue(new Response('nope', { status: 401 }))

  const response = await makeAccount(false).getFetcher(location)(location.uri)

  expect(response.status).toBe(401)
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

// A 404 is no fault of the password; dropping the password on one re-opens the
// login dialog on every read of a URL that never works
test('a HEAD failing for a reason other than a 401 keeps the credential', async () => {
  makeAccount().storeToken('dXNlcjpwdw==')
  fetchMock.mockResolvedValue(new Response('missing', { status: 404 }))

  await expect(
    makeAccount().getPreAuthorizationInformation(location),
  ).rejects.toThrow('HTTP 404 - missing')

  expect(makeAccount().retrieveToken()).toBe('dXNlcjpwdw==')
})

test('an account with no session to prompt in says so', async () => {
  await expect(makeAccount().getToken(location)).rejects.toThrow(
    'Internet account testBasic has no session to ask for a credential in',
  )
})

test('the login form names the account, or its id when it has no name', async () => {
  const forms: { accountName: string; handleClose: () => void }[] = []
  const root = types
    .model({ internetAccounts: types.array(stateModelFactory(configSchema)) })
    .volatile(() => ({
      session: {
        queueDialog: (
          callback: (
            doneCallback: () => void,
          ) => [unknown, { accountName: string; handleClose: () => void }],
        ) => {
          forms.push(callback(() => {})[1])
        },
      },
    }))
    .create({
      internetAccounts: [
        accountSnapshot(true, 'Lab server'),
        accountSnapshot(),
      ],
    })

  const tokens = root.internetAccounts.map(account => account.getToken())

  expect(forms.map(f => f.accountName)).toEqual(['Lab server', 'testBasic'])
  for (const form of forms) {
    form.handleClose()
  }
  for (const token of tokens) {
    await expect(token).rejects.toThrow('User cancelled entry')
  }
})
