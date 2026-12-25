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
import { getAccountSession, getResponseError } from '../util.ts'
import {
  finishOAuthRedirect,
  parseOAuthError,
  waitForOAuthMessage,
} from './util.ts'

import type {
  OAuthInternetAccountConfig,
  OAuthInternetAccountConfigModel,
} from './configSchema.ts'
import type { OAuthRedirectParams } from './util.ts'
import type { DialogHost } from '@jbrowse/core/util/types'
import type { Instance } from '@jbrowse/mobx-state-tree'

function randomBytes(length: number) {
  return globalThis.crypto.getRandomValues(new Uint8Array(length))
}

// Whether a popup opened right now would be one the browser lets through.
// `in`, because the property is typed as always present but Firefox has no
// implementation — and a browser that cannot answer gets the attempt.
const hasTransientActivation = () =>
  'userActivation' in navigator ? navigator.userActivation.isActive : true

/**
 * Puts the login window behind a click, for the flow that has no user
 * activation to open one with — a session loading a track of an authenticated
 * resource, which is every share link to one. Rejects if the user dismisses
 * the prompt, and `getToken` drops the cached promise on a rejection so a
 * later read asks again.
 */
function promptForLoginWindow({
  accountName,
  session,
  openLoginWindow,
  waitForToken,
}: {
  accountName: string
  session: DialogHost | undefined
  openLoginWindow: () => Window | null
  waitForToken: (popup: Window) => Promise<string>
}) {
  const blocked = new Error(
    `Could not open the ${accountName} login window. Allow popups for this site and try again.`,
  )
  // a popup that never opens would leave this promise pending forever, and
  // `getToken` caches it, wedging the account with nothing shown to the user
  if (!session) {
    throw blocked
  }
  return new Promise<string>((resolve, reject) => {
    session.queueDialog(doneCallback => [
      OAuthLoginPrompt,
      {
        accountName,
        handleClose: (proceed: boolean) => {
          // opened before doneCallback, so the open still runs inside the
          // click whose activation it is spending
          const popup = proceed ? openLoginWindow() : null
          doneCallback()
          if (popup) {
            resolve(waitForToken(popup))
          } else {
            reject(
              proceed ? blocked : new Error('OAuth login prompt was dismissed'),
            )
          }
        },
      },
    ])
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
      get needsPKCE() {
        return readConfObject(self.conf, 'needsPKCE')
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
       * POST a grant to the token endpoint and read the access token out of the
       * answer. Both grants this account makes — trading the authorization code
       * on the way in, trading the refresh token when the access token expires
       * — are the same form-encoded request to the same endpoint answered by
       * the same body, as OAuth 2 specifies (RFC 6749 §4.1.3, §6). They differ
       * in the grant's parameters and in what a failure means, which is
       * what stays at the call sites.
       *
       * @param grant - the grant-specific parameters; `client_id` is added
       * @param describeError - turns a failed exchange into a message, and is
       * where a grant does whatever invalidating its failure implies
       */
      async postTokenGrant(
        grant: Record<string, string>,
        describeError: (response: Response) => Promise<string>,
      ) {
        const response = await fetch(self.tokenEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: self.clientId,
            ...grant,
          }).toString(),
        })
        if (!response.ok) {
          throw new Error(await describeError(response))
        }
        const data = (await response.json()) as {
          refresh_token?: string
          access_token: string
        }
        // Either grant may rotate the refresh token, and a provider that does
        // so invalidates the old one — so this is not specific to the code
        // exchange even though that is where one first arrives.
        if (data.refresh_token) {
          self.storeRefreshToken(data.refresh_token)
        }
        return data.access_token
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      async exchangeAuthorizationForAccessToken(
        code: string,
        redirectUri: string,
        // required, not optional: an omitted verifier is a silently
        // PKCE-less exchange, and the caller running the flow is the only
        // thing that knows whether this one used PKCE
        codeVerifier: string | undefined,
      ) {
        return self.postTokenGrant(
          {
            grant_type: 'authorization_code',
            code,
            redirect_uri: redirectUri,
            ...(codeVerifier ? { code_verifier: codeVerifier } : {}),
          },
          response =>
            getResponseError({ response, reason: 'Failed to obtain token' }),
        )
      },
      /**
       * #action
       */
      async exchangeRefreshForAccessToken(refreshToken: string) {
        return self.postTokenGrant(
          { grant_type: 'refresh_token', refresh_token: refreshToken },
          async response => {
            // An invalid_grant means the refresh token sent is spent; another
            // tab may have traded it and stored the one it got. Not a
            // removeToken(): that would clear the getToken promise this
            // exchange runs inside, so a read during the login would open a
            // second one.
            const { isInvalidGrant, statusText } = parseOAuthError(
              await response.text(),
            )
            if (
              isInvalidGrant &&
              self.retrieveRefreshToken() === refreshToken
            ) {
              self.removeRefreshToken()
            }
            return getResponseError({ response, statusText })
          },
        )
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Opens the provider's auth page and returns a promise for the resulting
       * token. For Electron, drives the flow directly via IPC; for web, opens a
       * popup and waits for the redirect message.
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
        const state = toBase64Url(randomBytes(16))
        // RFC 7636 §4.1: one verifier per authorization request, as with state
        const codeVerifier = self.needsPKCE
          ? toBase64Url(randomBytes(32))
          : undefined
        const codeChallenge = codeVerifier
          ? await sha256Base64Url(codeVerifier)
          : undefined
        const data: Record<string, string> & { redirect_uri: string } = {
          client_id: self.clientId,
          redirect_uri: redirectUri,
          response_type: self.responseType,
          state,
          ...self.authFlowParams,
          ...(self.scopes ? { scope: self.scopes } : {}),
          ...(codeChallenge
            ? { code_challenge: codeChallenge, code_challenge_method: 'S256' }
            : {}),
        }

        const url = new URL(self.authEndpoint)
        url.search = new URLSearchParams(data).toString()
        const oauthParams: OAuthRedirectParams = {
          expectedState: state,
          exchangeAuthorizationCode: async (code, uri) =>
            self.exchangeAuthorizationForAccessToken(code, uri, codeVerifier),
        }

        if (isElectron) {
          const electronRedirectUri = await invokeElectronMain(
            'openAuthWindow',
            {
              internetAccountId: self.internetAccountId,
              data,
              url: url.toString(),
            },
          )
          // the main process resolves undefined when the user closes the auth
          // window without completing the flow
          if (electronRedirectUri === undefined) {
            throw new Error('OAuth flow was cancelled')
          }
          const token = await finishOAuthRedirect(
            electronRedirectUri,
            oauthParams,
          )
          if (token === undefined) {
            throw new Error('Electron OAuth flow returned no token')
          }
          return token
        } else {
          const openLoginWindow = () =>
            window.open(
              url,
              `JBrowseAuthWindow-${self.internetAccountId}`,
              'width=500,height=600,left=0,top=0',
            )
          // no await between the open and this listener, so the redirect
          // message cannot be delivered before we are listening
          const waitForToken = (popup: Window) =>
            waitForOAuthMessage({
              popup,
              internetAccountId: self.internetAccountId,
              finish: redirectUri =>
                finishOAuthRedirect(redirectUri, oauthParams),
            })
          // A popup only opens while the page holds transient activation, and
          // a session that loads an authenticated track has none — so the open
          // is what trips the pop-up blocker, on a share link the user did
          // nothing else to. Ask for the click that carries the activation
          // instead, and don't spend the blocked attempt first where the
          // browser will tell us there is no activation to spend.
          const popup = hasTransientActivation() ? openLoginWindow() : null
          return popup
            ? waitForToken(popup)
            : promptForLoginWindow({
                accountName: self.name || self.internetAccountId,
                session: getAccountSession(self),
                openLoginWindow,
                waitForToken,
              })
        }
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
          const refreshToken = self.retrieveRefreshToken()
          const refreshed = refreshToken
            ? await self
                .exchangeRefreshForAccessToken(refreshToken)
                .catch((error: unknown) => {
                  console.error(error)
                  return undefined
                })
            : undefined
          resolve(refreshed ?? (await self.getTokenViaAuthFlow()))
        } catch (e) {
          reject(e instanceof Error ? e : new Error(String(e)))
        }
      },
    }))
}

export default stateModelFactory
export type OAuthStateModel = ReturnType<typeof stateModelFactory>
export type OAuthModel = Instance<OAuthStateModel>
