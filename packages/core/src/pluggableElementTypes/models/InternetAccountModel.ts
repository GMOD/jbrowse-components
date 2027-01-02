import { types } from '@jbrowse/mobx-state-tree'

import { ConfigurationReference, getConf } from '../../configuration/index.ts'
import { RemoteFileWithRangeCache } from '../../util/io/RemoteFileWithRangeCache.ts'
import { isWebWorker } from '../../util/isWebWorker.ts'
import {
  sessionStorageGetItem,
  sessionStorageRemoveItem,
  sessionStorageSetItem,
} from '../../util/sessionStorage.ts'
import { AuthNeededError } from '../../util/types/data.ts'
import { ElementId } from '../../util/types/mst.ts'
import { BaseInternetAccountConfig } from './baseInternetAccountConfig.ts'
import {
  bindCredential,
  credentialBinding,
  unbindCredential,
} from './credentialBinding.ts'
import { uriMatchesDomains } from './uriMatchesDomains.ts'

import type { UriLocation } from '../../util/types/index.ts'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type React from 'react'

let lastIssue = 0

/**
 * The number of the last token any account stored or dropped. One issued after
 * a call began is a login the user gave during that call.
 */
export function lastTokenIssue() {
  return lastIssue
}

/** which token an RPC's arguments carry for a location */
function preAuthorizedIssue(location: UriLocation) {
  const authInfo = location.internetAccountPreAuthorization?.authInfo as
    | { issue?: number }
    | undefined
  return authInfo?.issue
}

interface FileAccount {
  type: string
  tokenIssue: number
  getToken: (location: UriLocation) => Promise<string>
  renewToken: (refusedIssue: number) => Promise<string>
  getFetcher: (
    location: UriLocation,
  ) => (input: RequestInfo, init?: RequestInit) => Promise<Response>
}

/** `promise`, unless the read waiting on it is aborted first */
async function unlessAborted<T>(
  promise: Promise<T>,
  signal: AbortSignal | null | undefined,
) {
  if (!signal) {
    return promise
  }
  let stop = () => {}
  const aborted = new Promise<void>(resolve => {
    stop = resolve
    signal.addEventListener('abort', stop)
  })
  if (signal.aborted) {
    stop()
  }
  try {
    await Promise.race([aborted, promise])
    signal.throwIfAborted()
    return await promise
  } finally {
    signal.removeEventListener('abort', stop)
  }
}

// requests sent with an older token that one read can join before its own
const MAX_JOINED_REFUSALS = 20

/**
 * A read gives up after 30 seconds, so one outside an RPC asks for a login
 * before it starts and renews a refused one after it ends. Inside an RPC the
 * refusal is thrown, for `withLogin` to renew.
 *
 * Files on one url share their requests, so a read can join one sent with the
 * token this file's replaced. Refused for that one, it reads again.
 */
class AccountFile extends RemoteFileWithRangeCache {
  private account: FileAccount
  private location: UriLocation
  private inRpc: boolean

  constructor(account: FileAccount, location: UriLocation) {
    const inRpc = !!location.internetAccountPreAuthorization
    // what makes a request throw a refusal where it would prompt
    const sent = inRpc
      ? location
      : {
          ...location,
          internetAccountPreAuthorization: {
            internetAccountType: account.type,
            authInfo: {},
          },
        }
    super(location.uri, { fetch: account.getFetcher(sent) })
    this.account = account
    this.location = location
    this.inRpc = inRpc
  }

  private async withToken<T>(
    signal: AbortSignal | null | undefined,
    read: () => Promise<T>,
  ) {
    const began = lastIssue
    let joined = 0
    for (;;) {
      signal?.throwIfAborted()
      if (!this.inRpc) {
        await unlessAborted(this.account.getToken(this.location), signal)
      }
      // as `fetchWithToken` names the token it sends
      const issue = preAuthorizedIssue(this.location) ?? this.account.tokenIssue
      try {
        return await read()
      } catch (e) {
        if (!(e instanceof AuthNeededError) || !e.refused) {
          throw e
        }
        if (e.refused.issue !== issue) {
          if (++joined > MAX_JOINED_REFUSALS) {
            throw e
          }
        } else if (this.inRpc || issue > began) {
          // a login given since this read began is not asked for again
          throw e
        } else {
          await unlessAborted(this.account.renewToken(issue), signal)
        }
      }
    }
  }

  protected async fetchBytes(
    ...args: Parameters<RemoteFileWithRangeCache['fetchBytes']>
  ): ReturnType<RemoteFileWithRangeCache['fetchBytes']> {
    return this.withToken(args[2].signal, () => super.fetchBytes(...args))
  }

  async fetch(...args: Parameters<RemoteFileWithRangeCache['fetch']>) {
    return this.withToken(args[1]?.signal, () => super.fetch(...args))
  }

  async stat() {
    // eslint-disable-next-line no-restricted-syntax -- passes a caller's on
    return this.withToken(undefined, () => super.stat())
  }
}

/**
 * #stateModel BaseInternetAccountModel
 * #category internetAccount
 * Adds a token header to each request for a file on one of the account's
 * domains, keeping the token in `sessionStorage`. Every internet account type
 * builds on this model.
 */

export const InternetAccount = types
  .model('InternetAccount', {
    /**
     * #property
     */
    id: ElementId,
    /**
     * #property
     */
    type: types.string,
    /**
     * #property
     */
    configuration: ConfigurationReference(BaseInternetAccountConfig),
  })
  .volatile(() => ({
    /**
     * #volatile
     * which token this is, so a refusal can name it without carrying it
     */
    tokenIssue: 0,
  }))
  .views(self => ({
    /**
     * #getter
     */
    get name(): string {
      return getConf(self, 'name')
    },
    /**
     * #getter
     */
    get description(): string {
      return getConf(self, 'description')
    },
    /**
     * #getter
     */
    get internetAccountId(): string {
      return getConf(self, 'internetAccountId') // NOTE: this is the explicitIdentifier of the config schema
    },
    /**
     * #getter
     */
    get authHeader(): string {
      return getConf(self, 'authHeader')
    },
    /**
     * #getter
     */
    get tokenType(): string {
      return getConf(self, 'tokenType')
    },
    /**
     * #getter
     */
    get domains(): string[] {
      return getConf(self, 'domains')
    },
    /**
     * #getter
     * Can use this to customize what is displayed in fileSelector's toggle box
     */
    get toggleContents(): React.ReactNode {
      return null
    },
    /**
     * #getter
     * Can use this to add a label to the UrlChooser
     */
    get selectorLabel(): string | undefined {
      return undefined
    },
    /**
     * #getter
     * Whether the fileSelector offers this account as a source to pick. Turn it
     * off for an account that only ever matches by domain and has nothing
     * for the user to enter — HTTP Basic, whose ephemeral per-origin accounts would
     * otherwise pile up as toggles nobody asked for.
     */
    get showInFileSelector(): boolean {
      return true
    },
    /**
     * #getter
     * The fileSelector's label for a button that opens the provider's own file
     * picker, for an account that has one; see `chooseLocation`
     */
    get browseLabel(): string | undefined {
      return undefined
    },
  }))
  .actions(() => ({
    /**
     * #action
     * Open the provider's file picker and resolve to the chosen file's
     * location, or undefined if the user cancels
     */
    async chooseLocation(): Promise<UriLocation | undefined> {
      return undefined
    },
  }))
  .views(self => ({
    /**
     * #method
     * Determine whether this internetAccount provides credentials for a URL
     * @param location  - UriLocation of resource
     * @returns true or false
     */
    handlesLocation(location: UriLocation) {
      return uriMatchesDomains(location.uri, self.domains)
    },
    /**
     * #getter
     * The sessionStorage key that holds this internetAccount's token
     */
    get tokenKey() {
      return `${self.internetAccountId}-token`
    },
    /**
     * #getter
     * The account's config minus its name and description, as JSON with
     * sorted keys. A stored credential is read back only by an account whose
     * binding is identical to the one that stored it.
     */
    get credentialBinding() {
      return credentialBinding(getConf(self))
    },
  }))
  .views(self => ({
    /**
     * #method
     * The value to put in storage for `token`, tied to this account's config
     */
    bindCredential(token: string) {
      return bindCredential(token, self.credentialBinding)
    },
    /**
     * #method
     * The token in a stored value, if this account's config is the one that
     * stored it
     */
    unbindCredential(stored: string | undefined) {
      return unbindCredential(stored, self.credentialBinding)
    },
  }))
  .actions(self => ({
    /**
     * #action
     * Must be implemented by a model extending or composing this one. Pass the
     * user's token to `resolve`.
     * @param resolve - Pass the token to this function
     * @param reject - If there is an error getting the token, call this function
     */
    getTokenFromUser(
      _resolve: (token: string) => void,
      _reject: (error: Error) => void,
    ): void {
      throw new Error('getTokenFromUser must be implemented by extending model')
    },
    /**
     * #action
     */
    // Through the guarded helpers rather than `sessionStorage` directly: in the
    // embedded products this runs on someone else's page, where reading the
    // global at all throws if third-party storage is blocked. A token that
    // cannot be cached costs one more auth prompt per tab; a throw here takes
    // the auth flow down with it.
    storeToken(token: string) {
      self.tokenIssue = ++lastIssue
      sessionStorageSetItem(self.tokenKey, self.bindCredential(token))
    },
    /**
     * #action
     */
    retrieveToken() {
      return self.unbindCredential(sessionStorageGetItem(self.tokenKey))
    },
  }))
  .actions(self => {
    const superStoreToken = self.storeToken
    let tokenPromise: Promise<string> | undefined = undefined
    function clearToken() {
      sessionStorageRemoveItem(self.tokenKey)
      tokenPromise = undefined
    }
    return {
      // a token the host page stores replaces the one in use
      storeToken(token: string) {
        superStoreToken(token)
        tokenPromise = Promise.resolve(token)
      },
      /**
       * #action
       * Clears the stored token. Also drops the in-memory cached promise so a
       * subsequent `getToken` re-prompts / re-derives rather than handing back
       * the token that was just invalidated.
       */
      removeToken() {
        clearToken()
      },
      /**
       * #action
       * Try to get the token from a previously cached promise, then in a
       * worker from the location's pre-authorization, or on the main thread
       * from session storage. If token is not available, uses
       * `getTokenFromUser`.
       *
       * @param location - UriLocation of the resource
       * @returns A promise for the token
       */
      async getToken(location?: UriLocation): Promise<string> {
        if (tokenPromise) {
          return tokenPromise
        }
        // `isWebWorker()`, not a `typeof sessionStorage` probe: that asks a
        // different question (it is also false on a page where storage is
        // blocked, which is a main thread that CAN prompt) and it throws
        // outright in exactly that case, at module load.
        if (isWebWorker()) {
          const preAuthToken =
            location?.internetAccountPreAuthorization?.authInfo?.token
          if (!preAuthToken) {
            throw new Error(
              'Did not get internet account pre-authorization info in worker',
            )
          }
          tokenPromise = Promise.resolve(preAuthToken)
          return tokenPromise
        }
        const storedToken = self.retrieveToken()
        if (storedToken) {
          tokenPromise = Promise.resolve(storedToken)
          return tokenPromise
        }
        // The catch, rather than a clearToken() in the reject callback: a
        // getTokenFromUser that throws on the way *in* — the token-entry
        // accounts reach for `root.session` to queue their dialog, and an
        // embedded root need not have one — never calls either callback, and
        // the rejected promise it leaves behind would then be handed to every
        // request for the rest of the session. Failing to get a token must
        // never be a state the account stays in.
        // Cleared only if still ours: a removeToken() during the prompt lets a
        // later read start its own, and this failure must not wipe that one
        // or the token it stored.
        const prompt = new Promise<string>((resolve, reject) => {
          self.getTokenFromUser(token => {
            self.storeToken(token)
            resolve(token)
          }, reject)
        }).catch((error: unknown) => {
          if (tokenPromise === prompt) {
            clearToken()
          }
          throw error
        })
        tokenPromise = prompt
        return prompt
      },
    }
  })
  .actions(self => ({
    /**
     * #action
     */
    addAuthHeaderToInit(init?: RequestInit, token?: string) {
      // build from init.headers via the Headers constructor so all HeadersInit
      // shapes are preserved — object-spreading a Headers *instance* yields
      // nothing (no enumerable own props), silently dropping caller headers
      const headers = new Headers(init?.headers)
      if (token) {
        headers.set(
          self.authHeader,
          self.tokenType ? `${self.tokenType} ${token}` : token,
        )
      }
      return { ...init, headers }
    },
    /**
     * #action
     * Drops the refused token and gets another. Parallel requests are refused
     * one after another, so a refusal of a token already dropped waits on its
     * replacement.
     *
     * @param refusedIssue - the `tokenIssue` the refused request was sent with
     */
    async renewToken(refusedIssue: number) {
      if (refusedIssue !== self.tokenIssue) {
        return self.getToken()
      }
      self.tokenIssue = ++lastIssue
      self.removeToken()
      return self.getToken()
    },
  }))
  .actions(self => ({
    /**
     * #action
     * Run a request with the current token. If the server refuses it with a
     * 401, this renews it and runs the request once more, unless the user gave
     * it for this request. Inside an RPC or a file read it throws instead, and
     * `withLogin` or the file renews it and runs again: a worker cannot prompt,
     * and a read gives up after 30 seconds, prompt or no.
     *
     * @param loc - UriLocation of the resource
     * @param run - issues the request with a given token
     */
    async fetchWithToken(
      loc: UriLocation | undefined,
      run: (token: string) => Promise<Response>,
    ) {
      const began = lastIssue
      const token = await self.getToken(loc)
      const { tokenIssue } = self
      const response = await run(token)
      if (response.status !== 401 || !loc || tokenIssue > began) {
        return response
      }
      if (loc.internetAccountPreAuthorization) {
        throw new AuthNeededError(
          `HTTP 401: the server refused the login for ${loc.uri}`,
          loc.uri,
          {
            internetAccountId: self.internetAccountId,
            issue: preAuthorizedIssue(loc) ?? tokenIssue,
          },
        )
      }
      return run(await self.renewToken(tokenIssue))
    },
    /**
     * #action
     * Gets the token and returns it along with the information needed to
     * create a new internetAccount.
     *
     * @param location - UriLocation of the resource
     * @returns
     */
    async getPreAuthorizationInformation(location: UriLocation) {
      const token = await self.getToken(location)
      return {
        internetAccountType: self.type,
        authInfo: {
          token,
          issue: self.tokenIssue,
          configuration: getConf(self),
        },
      }
    },
  }))
  .actions(self => ({
    /**
     * #action
     * Get a fetch method that will add any needed authentication headers to
     * the request before sending it. If location is provided, it will be
     * checked to see if it includes a token in it pre-auth information.
     *
     * @param loc - UriLocation of the resource
     * @returns A function that can be used to fetch
     */
    getFetcher(loc?: UriLocation) {
      return async (input: RequestInfo, init?: RequestInit) => {
        const run = (token: string) =>
          fetch(input, self.addAuthHeaderToInit(init, token))
        // a HEAD asks whether a file is there, and a server can answer 401 for
        // one that is not
        return init?.method === 'HEAD'
          ? run(await self.getToken(loc))
          : self.fetchWithToken(loc, run)
      }
    },
  }))
  .actions(self => ({
    /**
     * #action
     * Gets a filehandle that uses a fetch that adds auth headers
     * @param location - UriLocation of the resource
     * @returns A filehandle
     */
    openLocation(location: UriLocation): RemoteFileWithRangeCache {
      return new AccountFile(self, location)
    },
  }))

export type BaseInternetAccountStateModel = typeof InternetAccount
export type BaseInternetAccountModel = Instance<BaseInternetAccountStateModel>
