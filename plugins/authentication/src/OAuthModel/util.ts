/**
 * What the `state` of a login starts with, so that the page the provider
 * returns to knows it is one. `products/jbrowse-web/src/initAuthWindow.ts`
 * looks for it.
 */
export const AUTH_STATE_PREFIX = 'JBrowseAuthWindow-'

export interface OAuthRedirectParams {
  expectedState: string
  exchangeAuthorizationCode: (
    code: string,
    redirectUri: string,
  ) => Promise<string>
}

function redirectParams(redirectUrl: URL) {
  // Both halves: the code flow answers in the query string, the implicit flow
  // in the fragment. Read as a union rather than by rewriting the '#' into a
  // '?', which produced a second '?' — and so one unsplittable parameter — for
  // any redirect that carried both.
  const urlParams = new URLSearchParams(redirectUrl.search)
  for (const [key, value] of new URLSearchParams(
    redirectUrl.hash.replace('#', ''),
  )) {
    if (!urlParams.has(key)) {
      urlParams.set(key, value)
    }
  }
  return urlParams
}

/**
 * The token, from the URL the provider redirected back to. Throws on any OAuth
 * error, and for a redirect with neither a token nor a code.
 */
export async function finishOAuthRedirect(
  redirectUri: string,
  params: OAuthRedirectParams,
): Promise<string> {
  const redirectUrl = new URL(redirectUri)
  const urlParams = redirectParams(redirectUrl)
  if (urlParams.get('state') !== params.expectedState) {
    throw new Error('OAuth state mismatch — possible CSRF attack')
  }
  const accessToken = urlParams.get('access_token')
  if (accessToken) {
    return accessToken
  }
  const code = urlParams.get('code')
  if (code) {
    return params.exchangeAuthorizationCode(
      code,
      redirectUrl.origin + redirectUrl.pathname,
    )
  }
  const error = urlParams.get('error')
  if (error === 'access_denied') {
    throw new Error('OAuth flow was cancelled')
  }
  throw new Error(
    `OAuth flow error: ${
      urlParams.get('error_description') ??
      error ??
      'the login page returned no token'
    }`,
  )
}

// Another page can post to this window, in any shape, so nothing about the
// message is taken as given.
function messageRedirectUri(data: unknown, state: string) {
  if (
    typeof data === 'object' &&
    data !== null &&
    'redirectUri' in data &&
    typeof data.redirectUri === 'string' &&
    URL.canParse(data.redirectUri) &&
    redirectParams(new URL(data.redirectUri)).get('state') === state
  ) {
    return data.redirectUri
  }
  return undefined
}

/**
 * Hands `onRedirect` the URL the login window came back to, once. Returns a
 * function that stops listening.
 *
 * It arrives two ways, and neither always works. A login page that sends
 * `Cross-Origin-Opener-Policy` leaves its window with no `opener` to post to,
 * and a BroadcastChannel does not reach a JBrowse framed by another site. A
 * code can be traded only once, so the first to arrive ends both.
 */
export function listenForRedirect(
  state: string,
  onRedirect: (redirectUri: string) => void,
) {
  const channel = new BroadcastChannel(state)
  const stop = () => {
    window.removeEventListener('message', onMessage)
    channel.close()
  }
  const receive = (data: unknown) => {
    const redirectUri = messageRedirectUri(data, state)
    if (redirectUri !== undefined) {
      stop()
      onRedirect(redirectUri)
    }
  }
  const onMessage = (event: MessageEvent) => {
    if (event.origin === window.location.origin) {
      receive(event.data)
    }
  }
  window.addEventListener('message', onMessage)
  channel.onmessage = event => {
    receive(event.data)
  }
  return stop
}
