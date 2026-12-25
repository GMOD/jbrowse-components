import { InternetAccount } from '../pluggableElementTypes/models/InternetAccountModel.ts'
import { AuthNeededError } from '../util/types/index.ts'
import { withLogin } from './withLogin.ts'

import type PluginManager from '../PluginManager.ts'
import type { UriLocation } from '../util/types/index.ts'

const uri = 'https://data.example.com/a.bam'
const location: UriLocation = { locationType: 'UriLocation', uri }

let events: string[]
let answer: string

beforeEach(() => {
  sessionStorage.clear()
  events = []
  answer = 'right'
})

const PromptingAccount = InternetAccount.actions(() => ({
  getTokenFromUser(
    resolve: (token: string) => void,
    _reject: (error: Error) => void,
  ) {
    events.push('prompt')
    setTimeout(() => {
      events.push('answer')
      resolve(answer)
    }, 25)
  },
}))

const CancelledAccount = InternetAccount.actions(() => ({
  getTokenFromUser(
    _resolve: (token: string) => void,
    reject: (error: Error) => void,
  ) {
    events.push('prompt')
    setTimeout(() => {
      reject(new Error('cancelled'))
    }, 25)
  },
}))

// as jbrowse-plugin-apollo overrides them, with a token promise of its own
const ApolloLikeAccount = PromptingAccount.volatile(() => ({
  ownPromise: undefined as Promise<string> | undefined,
}))
  .actions(self => ({
    removeToken() {
      sessionStorage.removeItem(self.tokenKey)
      self.ownPromise = undefined
    },
  }))
  .actions(self => ({
    async getToken() {
      const stored = self.retrieveToken()
      self.ownPromise ??= stored
        ? Promise.resolve(stored)
        : new Promise((resolve, reject) => {
            self.getTokenFromUser(token => {
              self.storeToken(token)
              resolve(token)
            }, reject)
          })
      return self.ownPromise
    },
  }))

function setup(accountType: typeof PromptingAccount, stored?: string) {
  const internetAccounts: ReturnType<typeof makeAccount>[] = []
  function makeAccount(internetAccountId: string) {
    return accountType.create({
      type: 'InternetAccount',
      configuration: { type: 'InternetAccount', internetAccountId },
    })
  }
  if (stored) {
    const account = makeAccount('lab')
    account.storeToken(stored)
    internetAccounts.push(account)
  }
  const rootModel = {
    internetAccounts,
    findAppropriateInternetAccount: () => internetAccounts[0],
    createEphemeralInternetAccount(internetAccountId: string) {
      const account = makeAccount(internetAccountId)
      internetAccounts.push(account)
      return account
    },
  }
  const pluginManager = { rootModel } as unknown as PluginManager

  /** what an RPC does: authorize the location here, read it in a worker */
  async function read(latency = 0) {
    events.push('run')
    const [account] = internetAccounts
    const sent = await account?.getPreAuthorizationInformation(location)
    await new Promise(resolve => {
      setTimeout(resolve, latency)
    })
    if (sent?.authInfo.token === 'right') {
      return 'ok'
    }
    throw new AuthNeededError(
      'refused',
      uri,
      account && {
        internetAccountId: account.internetAccountId,
        issue: sent!.authInfo.issue,
      },
    )
  }
  return { pluginManager, internetAccounts, makeAccount, read }
}

function prompts() {
  return events.filter(e => e === 'prompt').length
}

// nested, because a refName map loads through a call of its own, made while the
// outer call serializes
test.each([
  ['no account', undefined],
  ['an expired token', 'expired'],
])(
  'starting from %s, a login refused every time is asked for once a call',
  async (_, stored) => {
    const { pluginManager, read } = setup(PromptingAccount, stored)
    const call = () =>
      withLogin(pluginManager, () => withLogin(pluginManager, () => read()))

    answer = 'wrong'
    await expect(call()).rejects.toThrow('refused')
    expect(prompts()).toBe(1)
    await expect(call()).rejects.toThrow('refused')
    expect(prompts()).toBe(2)
    answer = 'right'
    await expect(call()).resolves.toBe('ok')
  },
)

test.each([
  ['an account', PromptingAccount],
  [
    'one overriding removeToken and getToken',
    ApolloLikeAccount as unknown as typeof PromptingAccount,
  ],
])('five calls refused in turn open one prompt, for %s', async (_, type) => {
  const { pluginManager, read } = setup(type, 'expired')
  const calls = [0, 1, 2, 3, 4].map(i =>
    withLogin(pluginManager, () => read(i * 10)),
  )
  await expect(Promise.all(calls)).resolves.toEqual(calls.map(() => 'ok'))
  expect(prompts()).toBe(1)
})

describe.each([
  ['no account', undefined],
  ['an expired token', 'expired'],
])('a prompt the user cancels, starting from %s', (_, stored) => {
  test('is not opened again by a call already out, and is by the next one', async () => {
    const { pluginManager, read } = setup(CancelledAccount, stored)
    const call = (latency = 0) => withLogin(pluginManager, () => read(latency))
    const calls = [0, 5, 100, 150].map(call)
    for (const { status } of await Promise.allSettled(calls)) {
      expect(status).toBe('rejected')
    }
    expect(prompts()).toBe(1)
    await expect(call()).rejects.toThrow('cancelled')
    expect(prompts()).toBe(2)
  })

  test('is not opened again because another account logged in', async () => {
    const { pluginManager, makeAccount, read } = setup(CancelledAccount, stored)
    const late = withLogin(pluginManager, () => read(100))
    await expect(withLogin(pluginManager, () => read())).rejects.toThrow(
      'cancelled',
    )
    makeAccount('another').storeToken('right')
    await expect(late).rejects.toThrow('refused')
    expect(prompts()).toBe(1)
  })

  test('leaves a call already out to use a login given since', async () => {
    const { pluginManager, internetAccounts, read } = setup(
      CancelledAccount,
      stored,
    )
    const late = withLogin(pluginManager, () => read(100))
    await expect(withLogin(pluginManager, () => read())).rejects.toThrow(
      'cancelled',
    )
    internetAccounts[0]!.storeToken('right')
    await expect(late).resolves.toBe('ok')
  })
})

test('a server that was sent no login is logged in to before the rerun', async () => {
  const { pluginManager, read } = setup(PromptingAccount)
  await expect(withLogin(pluginManager, () => read())).resolves.toBe('ok')
  expect(events).toEqual(['run', 'prompt', 'answer', 'run'])
})

test('a wrong password still stored when the page reloads is asked for again', async () => {
  const { pluginManager, makeAccount, read } = setup(PromptingAccount)
  makeAccount('HTTPBasicInternetAccount-https://data.example.com').storeToken(
    'wrong',
  )
  await expect(withLogin(pluginManager, () => read())).resolves.toBe('ok')
  expect(prompts()).toBe(1)
})

test('a login the rerun does not send is asked for once', async () => {
  const { pluginManager } = setup(PromptingAccount)
  let runs = 0
  await expect(
    withLogin(pluginManager, async () => {
      runs++
      throw runs < 5
        ? new AuthNeededError('needs a login', uri)
        : new Error('ran on and on')
    }),
  ).rejects.toThrow('needs a login')
  expect(runs).toBe(2)
})

test('a url with no origin to log in to keeps the error that named it', async () => {
  const { pluginManager } = setup(PromptingAccount)
  await expect(
    withLogin(pluginManager, async () => {
      throw new AuthNeededError('needs a login', 'data/a.bam')
    }),
  ).rejects.toThrow('needs a login')
})
