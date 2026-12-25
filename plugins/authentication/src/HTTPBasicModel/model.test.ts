import { types } from '@jbrowse/mobx-state-tree'

import configSchema from './configSchema.ts'
import stateModelFactory from './model.tsx'

function accountSnapshot(name?: string) {
  return {
    type: 'HTTPBasicInternetAccount' as const,
    // a snapshot, not configSchema.create: ConfigurationReference stores an
    // instance by identifier, which nothing in this bare tree can resolve
    configuration: {
      type: 'HTTPBasicInternetAccount',
      internetAccountId: 'testBasic',
      domains: ['data.example.com'],
      name,
    },
  }
}

function makeAccount() {
  return stateModelFactory(configSchema).create(accountSnapshot())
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

test('an account with no session to prompt in says so, before a login and after a refused one', async () => {
  const account = makeAccount()
  const noSession =
    'Internet account testBasic has no session to ask for a credential in'
  await expect(account.getToken(location)).rejects.toThrow(noSession)

  account.storeToken('d3Jvbmc=')
  fetchMock.mockResolvedValue(new Response('', { status: 401 }))
  await expect(account.getFetcher(location)(location.uri)).rejects.toThrow(
    noSession,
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
      internetAccounts: [accountSnapshot('Lab server'), accountSnapshot()],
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
