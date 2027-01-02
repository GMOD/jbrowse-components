import {
  ConfigurationReference,
  readConfObject,
} from '@jbrowse/core/configuration'
import { InternetAccount } from '@jbrowse/core/pluggableElementTypes/models'
import {
  isElectron,
  localStorageGetItem,
  localStorageRemoveItem,
  localStorageSetItem,
  sha256Base64Url,
  toBase64Url,
} from '@jbrowse/core/util'
import { invokeElectronMain } from '@jbrowse/core/util/electron'
import { isWebUrl } from '@jbrowse/core/util/jbrowseProtocol'
import { types } from '@jbrowse/mobx-state-tree'

import { OAuthLoginPrompt } from '../lazyLoginForms.ts'
import { askInDialog } from '../util.ts'
import { TokenRequestError, requestToken } from './tokenEndpoint.ts'
import {
  AUTH_STATE_PREFIX,
  finishOAuthRedirect,
  listenForRedirect,
} from './util.ts'

import type {
  OAuthInternetAccountConfig,
  OAuthInternetAccountConfigModel,
} from './configSchema.ts'
import type { BaseInternetAccountModel } from '@jbrowse/core/pluggableElementTypes/models'
import type { Instance } from '@jbrowse/mobx-state-tree'

function randomBytes(length: number) {
  return globalThis.crypto.getRandomValues(new Uint8Array(length))
}

/**
 * Two tabs trading one refresh token at once would cost one of them a login,
 * and a provider that reads the second trade as theft ends the login of both.
 * Browsers have no locks on plain http, where each tab goes ahead.
 */
function oneTabAtATime<T>(lockName: string, run: () => Promise<T>) {
  const { locks } = navigator as { locks?: LockManager }
  return locks ? locks.request(lockName, run) : run()
}

type OAuthAccount = BaseInternetAccountModel & { tokenEndpoint: string }

function promptProps(account: OAuthAccount, loginHost: string) {
  const { tokenEndpoint } = account
  // resolved as the token request's fetch resolves it
  const tokenHost =
    tokenEndpoint && URL.canParse(tokenEndpoint, document.baseURI)
      ? new URL(tokenEndpoint, document.baseURI).host
      : undefined
  return {
    accountName: account.name || account.internetAccountId,
    loginHost,
    domains: account.domains,
    tokenHost: tokenHost === loginHost ? undefined : tokenHost,
  }
}

/**
 * The URL the provider returned to, from a login window the user opens in a
 * dialog. Rejects if they cancel, and `getToken` drops the cached promise on a
 * rejection so a later read asks again.
 */
async function loginInPopup(account: OAuthAccount, url: URL, state: string) {
  let popup: Window | null = null
  let stopListening = () => {}
  try {
    return await askInDialog<string>(account, (resolve, reject) => {
      stopListening = listenForRedirect(state, resolve)
      return [
        OAuthLoginPrompt,
        {
          ...promptProps(account, url.host),
          openLoginWindow: () => {
            popup = window.open(
              url,
              `JBrowseAuthWindow-${account.internetAccountId}`,
              'width=500,height=600,left=0,top=0',
            )
            return popup !== null
          },
          handleClose: () => {
            popup?.close()
            reject(new Error('OAuth flow was cancelled'))
          },
        },
      ]
    })
  } finally {
    stopListening()
  }
}

/**
 * The same for Desktop, whose main process opens the window. Undefined if the
 * user closes it.
 */
async function loginInDesktopWindow(
  account: OAuthAccount,
  url: URL,
  redirectUri: string,
) {
  await askInDialog<undefined>(account, (resolve, reject) => [
    OAuthLoginPrompt,
    {
      ...promptProps(account, url.host),
      openLoginWindow: () => {
        resolve(undefined)
        return true
      },
      handleClose: () => {
        reject(new Error('OAuth flow was cancelled'))
      },
    },
  ])
  return invokeElectronMain('openAuthWindow', {
    internetAccountId: account.internetAccountId,
    data: { redirect_uri: redirectUri },
    url: url.toString(),
  })
}

/**
 * #stateModel OAuthInternetAccount
 * Gets an OAuth 2.0 access token from the provider's login window, and renews
 * it with a refresh token kept in `localStorage`.
 */
const stateModelFactory = (configSchema: OAuthInternetAccountConfigModel) => {
  return InternetAccount.named('OAuthInternetAccount')
    .props({
      /**
       * #property
       */
      type: types.literal('OAuthInternetAccount'),
      /**
       * #property
       */
      configuration: ConfigurationReference(configSchema),
    })
    .views(self => ({
      /**
       * #getter
       * The config typed off the concrete schema. `ConfigurationReference`
       * erases `self.configuration` to `any` (the reference's MST instance brand
       * doesn't include the schema's slot definitions), so reads go through this
       * getter to recover per-slot types and slot-name validation.
       */
      get conf(): OAuthInternetAccountConfig {
        return self.configuration
      },
    }))
    .views(self => ({
      /**
       * #getter
       */
      get authEndpoint() {
        return readConfObject(self.conf, 'authEndpoint')
      },
      /**
       * #getter
       */
      get tokenEndpoint() {
        return readConfObject(self.conf, 'tokenEndpoint')
      },
      /**
       * #getter
       */
      get clientId() {
        return readConfObject(self.conf, 'clientId')
      },
      /**
       * #getter
       */
      get scopes() {
        return readConfObject(self.conf, 'scopes')
      },
      /**
       * #getter
       */
      get responseType() {
        return readConfObject(self.conf, 'responseType')
      },
      /**
       * #getter
       */
      get refreshTokenKey() {
        return `${self.internetAccountId}-refreshToken`
      },
      /**
       * #getter
       * Extra parameters to add to the authorization request. Empty here;
       * a provider that needs extra parameters overrides this.
       */
      get authFlowParams(): Record<string, string> {
        return {}
      },
    }))

    .actions(self => ({
      /**
       * #action
       */
      // through the guarded helpers rather than `localStorage` directly: this
      // runs on someone else's page in the embedded products, where reading the
      // global at all throws if third-party storage is blocked. A refresh token
      // that cannot be cached only costs an extra auth prompt; a throw here
      // takes down the whole auth flow.
      storeRefreshToken(refreshToken: string) {
        localStorageSetItem(
          self.refreshTokenKey,
          self.bindCredential(refreshToken),
        )
      },
      /**
       * #action
       */
      removeRefreshToken() {
        localStorageRemoveItem(self.refreshTokenKey)
      },
      /**
       * #method
       */
      retrieveRefreshToken() {
        return self.unbindCredential(localStorageGetItem(self.refreshTokenKey))
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Trades a grant for an access token, storing the refresh token that may
       * come with it. Every token request goes through here, so a provider that
       * needs more in one overrides this.
       *
       * @param grant - the grant's own parameters; `client_id` is added
       */
      async postTokenGrant(grant: Record<string, string>) {
        const { accessToken, refreshToken } = await requestToken(
          self.tokenEndpoint,
          { client_id: self.clientId, ...grant },
        )
        // Either grant may rotate the refresh token, and a provider that does
        // so invalidates the old one
        if (refreshToken) {
          self.storeRefreshToken(refreshToken)
        }
        return accessToken
      },
    }))
    .actions(self => ({
      /**
       * #action
       * An access token from the stored refresh token, or undefined if there
       * is none.
       */
      async renewFromRefreshToken() {
        return oneTabAtATime(self.refreshTokenKey, async () => {
          const refreshToken = self.retrieveRefreshToken()
          if (!refreshToken) {
            return undefined
          }
          try {
            return await self.postTokenGrant({
              grant_type: 'refresh_token',
              refresh_token: refreshToken,
            })
          } catch (e) {
            // An invalid_grant means the refresh token sent is spent; without a
            // lock another tab may have traded it and stored the one it got.
            // Not a removeToken(): that would clear the getToken promise this
            // runs inside, so a read during the login would open a second one.
            if (
              e instanceof TokenRequestError &&
              e.code === 'invalid_grant' &&
              self.retrieveRefreshToken() === refreshToken
            ) {
              self.removeRefreshToken()
            }
            throw e
          }
        })
      },
      /**
       * #action
       * Says in a dialog where the login is sent, opens the provider's login
       * page from it, and resolves to the resulting token. The page is in a
       * window of the main process on Desktop, and in a popup on the web.
       */
      async getTokenViaAuthFlow(): Promise<string> {
        // the slot defaults to '', and the login window opens what it holds
        if (!isWebUrl(self.authEndpoint)) {
          throw new Error(
            `Internet account ${self.internetAccountId} has no http(s) authEndpoint configured: "${self.authEndpoint}"`,
          )
        }
        const redirectUri = isElectron
          ? 'http://localhost/auth'
          : window.location.origin + window.location.pathname
        // RFC 6749 §10.12: the state ties the redirect back to the request
        // this window started, so a page that can post to us cannot hand us
        // its own authorization. A nonce per flow, because a constant is
        // guessable; providers are required to echo it back.
        const state = `${AUTH_STATE_PREFIX}${toBase64Url(randomBytes(16))}`
        // RFC 7636 §4.1: one verifier per authorization request, as with state.
        // Sent to every provider, since one without PKCE ignores it (RFC 6749
        // §3.1).
        const codeVerifier =
          self.responseType === 'code'
            ? toBase64Url(randomBytes(32))
            : undefined
        const url = new URL(self.authEndpoint)
        for (const [key, value] of Object.entries({
          client_id: self.clientId,
          redirect_uri: redirectUri,
          response_type: self.responseType,
          ...self.authFlowParams,
          ...(self.scopes ? { scope: self.scopes } : {}),
          ...(codeVerifier
            ? {
                code_challenge: await sha256Base64Url(codeVerifier),
                code_challenge_method: 'S256',
              }
            : {}),
          state,
        })) {
          url.searchParams.set(key, value)
        }

        const returnedUri = isElectron
          ? await loginInDesktopWindow(self, url, redirectUri)
          : await loginInPopup(self, url, state)
        // the main process resolves undefined when the user closes the auth
        // window without completing the flow
        if (returnedUri === undefined) {
          throw new Error('OAuth flow was cancelled')
        }
        return finishOAuthRedirect(returnedUri, {
          expectedState: state,
          exchangeAuthorizationCode: (code, uri) =>
            self.postTokenGrant({
              grant_type: 'authorization_code',
              code,
              redirect_uri: uri,
              ...(codeVerifier ? { code_verifier: codeVerifier } : {}),
            }),
        })
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      async getTokenFromUser(
        resolve: (token: string) => void,
        reject: (error: Error) => void,
      ) {
        try {
          const renewed = await self
            .renewFromRefreshToken()
            .catch((error: unknown) => {
              console.error(error)
              return undefined
            })
          resolve(renewed ?? (await self.getTokenViaAuthFlow()))
        } catch (e) {
          reject(e instanceof Error ? e : new Error(String(e)))
        }
      },
    }))
}

export default stateModelFactory
export type OAuthStateModel = ReturnType<typeof stateModelFactory>
export type OAuthModel = Instance<OAuthStateModel>
