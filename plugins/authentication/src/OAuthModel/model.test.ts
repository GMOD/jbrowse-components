import { sha256Base64Url } from '@jbrowse/core/util'
import { types } from '@jbrowse/mobx-state-tree'

import configSchema from './configSchema.ts'
import stateModelFactory from './model.tsx'

let mockIsElectron = false
jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  get isElectron() {
    return mockIsElectron
  },
}))

function accountSnapshot(extraConf: Record<string, unknown> = {}) {
  return {
    type: 'OAuthInternetAccount' as const,
    // a snapshot, not configSchema.create: ConfigurationReference stores an
    // instance by identifier, which nothing in this bare tree can resolve
    configuration: {
      type: 'OAuthInternetAccount',
      internetAccountId: 'testOAuth',
      clientId: 'test-client',
      authEndpoint: 'https://provider.example.com/authorize',
      tokenEndpoint: 'https://provider.example.com/token',
      domains: ['data.example.com'],
      ...extraConf,
    },
  }
}

function makeAccount(extraConf: Record<string, unknown> = {}) {
  return stateModelFactory(configSchema).create(accountSnapshot(extraConf))
}

interface QueuedPrompt {
  accountName: string
  loginHost: string
  domains: string[]
  tokenHost?: string
  openLoginWindow: () => boolean
  handleClose: () => void
}

let queuedPrompts: QueuedPrompt[] = []

const fakeSession = {
  queueDialog: (
    callback: (doneCallback: () => void) => [unknown, QueuedPrompt],
  ) => {
    const [, props] = callback(() => {})
    queuedPrompts.push(props)
  },
}

// internet accounts live on the root model beside the session, which is where
// the login prompt is queued — a bare account has nothing to queue it on
function makeAccountInSession(extraConf: Record<string, unknown> = {}) {
  const root = types
    .model({ internetAccounts: types.array(stateModelFactory(configSchema)) })
    .volatile(() => ({ session: fakeSession }))
    .create({ internetAccounts: [accountSnapshot(extraConf)] })
  return root.internetAccounts[0]!
}

const tick = () =>
  new Promise(resolve => {
    setTimeout(resolve, 0)
  })

/** jsdom has none */
class FakeBroadcastChannel {
  static open = new Set<FakeBroadcastChannel>()
  onmessage?: (event: { data: unknown }) => void
  name: string
  constructor(name: string) {
    this.name = name
    FakeBroadcastChannel.open.add(this)
  }
  close() {
    FakeBroadcastChannel.open.delete(this)
  }
}

function postFromOpener(redirectUri: string, origin = window.location.origin) {
  window.dispatchEvent(
    new MessageEvent('message', { origin, data: { redirectUri } }),
  )
}

function postOnChannel(name: string, redirectUri: string) {
  for (const channel of FakeBroadcastChannel.open) {
    if (channel.name === name) {
      channel.onmessage?.({ data: { redirectUri } })
    }
  }
}

async function nextPrompt() {
  // a real WebCrypto digest runs before the dialog is queued
  for (let i = 0; i < 100 && queuedPrompts.length === 0; i++) {
    await tick()
  }
  return queuedPrompts.pop()!
}

/** Starts a login and answers its dialog, up to the open login window. */
async function openLogin(account: ReturnType<typeof makeAccountInSession>) {
  const token = account.getTokenViaAuthFlow()
  const prompt = await nextPrompt()
  const popup = { close: jest.fn() }
  window.open = jest.fn(() => popup as unknown as Window)
  expect(prompt.openLoginWindow()).toBe(true)
  const url = new URL(String(jest.mocked(window.open).mock.calls[0]![0]))
  return { token, prompt, popup, url, state: url.searchParams.get('state')! }
}

const location = {
  locationType: 'UriLocation' as const,
  uri: 'https://data.example.com/file.bw',
}

let fetchMock: jest.Mock<Promise<Response>, [RequestInfo, RequestInit?]>

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  queuedPrompts = []
  fetchMock = jest.fn()
  globalThis.fetch = fetchMock as unknown as typeof fetch
  FakeBroadcastChannel.open.clear()
  Object.assign(globalThis, { BroadcastChannel: FakeBroadcastChannel })
})

afterEach(() => {
  Reflect.deleteProperty(navigator, 'locks')
  Reflect.deleteProperty(window, 'require')
  mockIsElectron = false
})

test('a working token is not re-proven on every request', async () => {
  makeAccount().storeToken('good-token')
  fetchMock.mockResolvedValue(new Response('data'))
  const fetcher = makeAccount().getFetcher(location)

  for (let i = 0; i < 3; i++) {
    await fetcher(location.uri)
  }

  // three reads, three requests — no validation round trip in between
  expect(fetchMock).toHaveBeenCalledTimes(3)
  for (const [, init] of fetchMock.mock.calls) {
    expect(new Headers(init?.headers).get('Authorization')).toBe(
      'Bearer good-token',
    )
  }
})

test('a 401 refreshes the token once and retries the request', async () => {
  const account = makeAccount()
  account.storeToken('expired-token')
  account.storeRefreshToken('refresh-token')
  fetchMock
    .mockResolvedValueOnce(new Response('', { status: 401 }))
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: 'fresh-token' })),
    )
    .mockResolvedValue(new Response('data'))

  const response = await account.getFetcher(location)(location.uri)

  expect(await response.text()).toBe('data')
  expect(
    new Headers(fetchMock.mock.calls[2]?.[1]?.headers).get('Authorization'),
  ).toBe('Bearer fresh-token')

  // and the next read starts with it
  await account.getFetcher(location)(location.uri)
  expect(fetchMock).toHaveBeenCalledTimes(4)
})

test('staggered 401s on one expired token spend one refresh grant and leave every caller one token', async () => {
  makeAccount().storeToken('expired-token')
  makeAccount().storeRefreshToken('refresh-0')
  const refreshTokensSent: string[] = []
  let staggered = 0
  fetchMock.mockImplementation(async (input, init) => {
    if (String(input).includes('/token')) {
      refreshTokensSent.push(
        new URLSearchParams(String(init?.body)).get('refresh_token') ?? '',
      )
      const grant = refreshTokensSent.length
      await new Promise(r => setTimeout(r, 5))
      return new Response(
        JSON.stringify({
          access_token: `fresh-${grant}`,
          refresh_token: `refresh-${grant}`,
        }),
      )
    }
    if (
      new Headers(init?.headers).get('Authorization') === 'Bearer expired-token'
    ) {
      const delay = 20 * staggered++
      await new Promise(r => setTimeout(r, delay))
      return new Response('', { status: 401 })
    }
    await new Promise(r => setTimeout(r, 30))
    return new Response('')
  })

  const account = makeAccount()
  const results = await Promise.all(
    [0, 1, 2, 3, 4].map(() => account.getFetcher(location)(location.uri)),
  )

  expect(refreshTokensSent).toEqual(['refresh-0'])
  expect(results.map(r => r.status)).toEqual([200, 200, 200, 200, 200])
  expect(account.retrieveToken()).toBe('fresh-1')
  expect(account.retrieveRefreshToken()).toBe('refresh-1')
})

test('the login url keeps the query of the endpoint and adds a state of its own', async () => {
  const { url, token } = await openLogin(
    makeAccountInSession({
      authEndpoint: 'https://provider.example.com/authorize?tenant=lab',
      responseType: 'token',
    }),
  )
  expect(url.searchParams.get('tenant')).toBe('lab')
  expect(url.searchParams.get('state')).toMatch(
    /^JBrowseAuthWindow-[\w-]{16,}$/,
  )
  expect(url.searchParams.has('code_challenge')).toBe(false)

  postFromOpener(
    `http://localhost/#access_token=granted&state=${url.searchParams.get('state')}`,
  )
  expect(await token).toBe('granted')
})

test.each(['', 'javascript:void(0)//', 'data:text/html,x', 'file:///x'])(
  'an authEndpoint of "%s" opens nothing and asks nothing',
  async authEndpoint => {
    await expect(
      makeAccountInSession({ authEndpoint }).getTokenViaAuthFlow(),
    ).rejects.toThrow('Internet account testOAuth has no http(s) authEndpoint')
    expect(queuedPrompts).toEqual([])
  },
)

test('a login with no session to ask in fails instead of hanging', async () => {
  await expect(makeAccount().getTokenViaAuthFlow()).rejects.toThrow(
    'has no session',
  )
})

test('a login finishes from the channel when the login page cut the opener off', async () => {
  const { token, state } = await openLogin(
    makeAccountInSession({ responseType: 'token' }),
  )
  postOnChannel(state, `http://localhost/#access_token=granted&state=${state}`)
  expect(await token).toBe('granted')
})

test('a login that comes back both ways trades its code once', async () => {
  fetchMock.mockImplementation(
    async () => new Response('{"access_token":"granted"}'),
  )
  const removed = jest.spyOn(window, 'removeEventListener')
  const { token, state } = await openLogin(makeAccountInSession())
  const returned = `http://localhost/?code=c&state=${state}`
  postFromOpener(returned)
  postOnChannel(state, returned)
  postFromOpener(returned)

  expect(await token).toBe('granted')
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(FakeBroadcastChannel.open.size).toBe(0)
  expect(removed).toHaveBeenCalledWith('message', expect.any(Function))
})

test('a message from another origin, another login or in another shape is ignored', async () => {
  const { token, state } = await openLogin(
    makeAccountInSession({ responseType: 'token' }),
  )
  const mine = `http://localhost/#access_token=injected&state=${state}`
  postFromOpener(mine, 'https://evil.example.com')
  postFromOpener('http://localhost/#access_token=other&state=other')
  postFromOpener('not a url')
  for (const data of [null, 'a string', 42, { redirectUri: 42 }]) {
    window.dispatchEvent(
      new MessageEvent('message', { origin: window.location.origin, data }),
    )
  }
  postFromOpener(`http://localhost/#access_token=granted&state=${state}`)
  expect(await token).toBe('granted')
})

test('cancelling fails the login, closes its window and stops listening', async () => {
  const { token, prompt, popup } = await openLogin(makeAccountInSession())
  prompt.handleClose()
  await expect(token).rejects.toThrow('OAuth flow was cancelled')
  expect(popup.close).toHaveBeenCalled()
  expect(FakeBroadcastChannel.open.size).toBe(0)
})

test('a blocked login window is reported to the dialog, which can try again', async () => {
  const { token, prompt } = await openLogin(makeAccountInSession())
  window.open = jest.fn(() => null)
  expect(prompt.openLoginWindow()).toBe(false)
  prompt.handleClose()
  await expect(token).rejects.toThrow('OAuth flow was cancelled')
})

test('a session replaced during a login fails it, and the next read asks again', async () => {
  const session = types
    .model({})
    .actions(() => ({ queueDialog: fakeSession.queueDialog }))
  const root = types
    .model({
      session: types.maybe(session),
      internetAccounts: types.array(stateModelFactory(configSchema)),
    })
    .actions(self => ({
      setSession() {
        self.session = session.create({})
      },
    }))
    .create({ session: {}, internetAccounts: [accountSnapshot()] })
  const account = root.internetAccounts[0]!
  const { token } = await openLogin(account)
  root.setSession()
  await expect(token).rejects.toThrow('The session was closed')
  const again = await openLogin(account)
  again.prompt.handleClose()
  await expect(again.token).rejects.toThrow('OAuth flow was cancelled')
})

test('the login dialog names the account, or its id when it has no name, and the login page', async () => {
  const named = await openLogin(makeAccountInSession({ name: 'Lab data' }))
  const unnamed = await openLogin(makeAccountInSession())
  expect(named.prompt.accountName).toBe('Lab data')
  expect(named.prompt.loginHost).toBe('provider.example.com')
  expect(unnamed.prompt.accountName).toBe('testOAuth')
  for (const { prompt, token } of [named, unnamed]) {
    prompt.handleClose()
    await expect(token).rejects.toThrow()
  }
})

test.each([
  ['https://provider.example.com/token', undefined],
  ['https://token.example.org:8443/token', 'token.example.org:8443'],
  ['/token', 'localhost'],
  ['', undefined],
])(
  'the login dialog is given the domains, and for a token endpoint of "%s" the host %s',
  async (tokenEndpoint, tokenHost) => {
    const { prompt, token } = await openLogin(
      makeAccountInSession({ tokenEndpoint }),
    )
    expect(prompt.domains).toEqual(['data.example.com'])
    expect(prompt.tokenHost).toBe(tokenHost)
    prompt.handleClose()
    await expect(token).rejects.toThrow('OAuth flow was cancelled')
  },
)

describe('on Desktop', () => {
  let invoke: jest.Mock<Promise<string | undefined>, [string, { url: string }]>

  beforeEach(() => {
    mockIsElectron = true
    invoke = jest.fn(async (_channel, { url }) => {
      const state = new URL(url).searchParams.get('state')
      return `http://localhost/auth#access_token=granted&state=${state}`
    })
    Object.assign(window, { require: () => ({ ipcRenderer: { invoke } }) })
  })

  test('the login window opens once the dialog is answered, for two reads at once', async () => {
    const account = makeAccountInSession({
      tokenEndpoint: 'https://token.example.org/token',
    })
    const reads = [account.getToken(location), account.getToken(location)]
    const prompt = await nextPrompt()
    await tick()
    expect(queuedPrompts).toEqual([])
    expect(invoke).not.toHaveBeenCalled()
    expect(prompt.domains).toEqual(['data.example.com'])
    expect(prompt.tokenHost).toBe('token.example.org')

    expect(prompt.openLoginWindow()).toBe(true)
    expect(await Promise.all(reads)).toEqual(['granted', 'granted'])
    expect(invoke).toHaveBeenCalledTimes(1)
  })

  test('cancelling the dialog opens no window', async () => {
    const token = makeAccountInSession().getTokenViaAuthFlow()
    const prompt = await nextPrompt()
    prompt.handleClose()
    await expect(token).rejects.toThrow('OAuth flow was cancelled')
    expect(invoke).not.toHaveBeenCalled()
  })

  test('closing the login window cancels the login', async () => {
    invoke.mockResolvedValue(undefined)
    const token = makeAccountInSession().getTokenViaAuthFlow()
    const prompt = await nextPrompt()
    prompt.openLoginWindow()
    await expect(token).rejects.toThrow('OAuth flow was cancelled')
  })

  test('a stored refresh token renews without a dialog', async () => {
    const account = makeAccountInSession()
    account.storeRefreshToken('refresh-token')
    fetchMock.mockResolvedValue(new Response('{"access_token":"renewed"}'))
    expect(await account.getToken(location)).toBe('renewed')
    expect(queuedPrompts).toEqual([])
    expect(invoke).not.toHaveBeenCalled()
  })
})

test('a read arriving after a failed refresh waits on the same login', async () => {
  makeAccount().storeRefreshToken('refresh-token')
  fetchMock.mockImplementation(
    async () => new Response('{"error":"server_error"}', { status: 500 }),
  )
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  const account = makeAccountInSession()

  const first = account.getToken(location)
  while (queuedPrompts.length === 0) {
    await tick()
  }
  const second = account.getToken(location)
  await tick()

  expect(queuedPrompts.length).toBe(1)
  expect(consoleError).toHaveBeenCalledTimes(1)
  queuedPrompts[0]!.handleClose()
  await expect(first).rejects.toThrow('OAuth flow was cancelled')
  await expect(second).rejects.toThrow('OAuth flow was cancelled')
  consoleError.mockRestore()
})

test('a refresh that lost a race with another tab leaves that tab its new token', async () => {
  const [winner, loser] = [makeAccount(), makeAccount()]
  winner.storeRefreshToken('refresh-0')
  const refused = () =>
    new Response('{"error":"invalid_grant"}', { status: 400 })
  fetchMock.mockImplementationOnce(async () => {
    winner.storeRefreshToken('refresh-1')
    return refused()
  })
  await expect(loser.renewFromRefreshToken()).rejects.toThrow('invalid_grant')
  expect(winner.retrieveRefreshToken()).toBe('refresh-1')

  fetchMock.mockImplementation(async () => refused())
  await expect(loser.renewFromRefreshToken()).rejects.toThrow('invalid_grant')
  expect(winner.retrieveRefreshToken()).toBeUndefined()
})

test('with locks, a second tab renews with the token the first one was given', async () => {
  let last: Promise<unknown> = Promise.resolve()
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: (_name: string, run: () => Promise<unknown>) => {
        last = last.then(run, run)
        return last
      },
    },
  })
  makeAccount().storeRefreshToken('refresh-0')
  const sent: (string | null)[] = []
  fetchMock.mockImplementation(async (_url, init) => {
    sent.push(new URLSearchParams(String(init?.body)).get('refresh_token'))
    await tick()
    return new Response(
      `{"access_token":"a","refresh_token":"refresh-${sent.length}"}`,
    )
  })
  await Promise.all([
    makeAccount().renewFromRefreshToken(),
    makeAccount().renewFromRefreshToken(),
  ])
  expect(sent).toEqual(['refresh-0', 'refresh-1'])
})

test.each([
  [
    200,
    '{"error":"bad_code","error_description":"The code has expired."}',
    'HTTP 200 - Failed to obtain token - The code has expired.',
  ],
  [400, '{"error":"invalid_client"}', 'token - invalid_client'],
  [502, 'Bad gateway', 'token - Bad gateway'],
  [400, '{"error":{"message":"No such app"}}', 'No such app'],
  [200, 'access_token=secret', 'token - no access_token in the answer'],
])('a token refused with a %s says why', async (status, body, message) => {
  fetchMock.mockResolvedValue(new Response(body, { status }))
  await expect(makeAccount().postTokenGrant({})).rejects.toThrow(message)
})

test('a refreshed token is kept when the resource then fails for another reason', async () => {
  makeAccount().storeToken('expired-token')
  makeAccount().storeRefreshToken('refresh-token')
  fetchMock
    .mockResolvedValueOnce(new Response('', { status: 401 }))
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: 'fresh-token' })),
    )
    .mockResolvedValueOnce(new Response('missing', { status: 404 }))

  const response = await makeAccount().getFetcher(location)(location.uri)

  expect(response.status).toBe(404)
  expect(makeAccount().retrieveToken()).toBe('fresh-token')
})

test('each login proves its own PKCE verifier', async () => {
  fetchMock.mockImplementation(async () => new Response('{"access_token":"a"}'))
  const challenges = new Set<string | null>()
  for (const code of ['one', 'two']) {
    const { url, token, state } = await openLogin(makeAccountInSession())
    postFromOpener(`http://localhost/?code=${code}&state=${state}`)
    await token
    const sent = new URLSearchParams(
      String(fetchMock.mock.calls.at(-1)![1]?.body),
    )
    const challenge = url.searchParams.get('code_challenge')
    expect(sent.get('code')).toBe(code)
    // the provider rejects an exchange whose verifier is not the preimage
    expect(await sha256Base64Url(sent.get('code_verifier')!)).toBe(challenge)
    challenges.add(challenge)
  }
  expect(challenges.size).toBe(2)
})

describe('a stored refresh token is bound to the config of the account that stored it', () => {
  test('an account with the same id but another token endpoint gets none', () => {
    makeAccount().storeRefreshToken('refresh-token')

    expect(
      makeAccount({
        tokenEndpoint: 'https://other.example.org/token',
      }).retrieveRefreshToken(),
    ).toBeUndefined()
  })

  test('an account with the same id but other domains gets none', () => {
    makeAccount().storeRefreshToken('refresh-token')

    expect(
      makeAccount({ domains: ['other.example.org'] }).retrieveRefreshToken(),
    ).toBeUndefined()
  })

  test('a refresh token stored as a plain string is not read', () => {
    localStorage.setItem('testOAuth-refreshToken', 'refresh-token')

    expect(makeAccount().retrieveRefreshToken()).toBeUndefined()
  })

  test('an account whose name changed keeps the refresh token', () => {
    makeAccount().storeRefreshToken('refresh-token')

    expect(makeAccount({ name: 'Renamed' }).retrieveRefreshToken()).toBe(
      'refresh-token',
    )
  })
})
