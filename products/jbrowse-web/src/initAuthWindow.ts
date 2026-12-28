const MARKER = 'JBrowseAuthWindow'

/** the `state` of a login that `@jbrowse/plugin-authentication` started */
function loginState() {
  const { search, hash } = window.location
  const state =
    new URLSearchParams(search).get('state') ??
    new URLSearchParams(hash.replace('#', '')).get('state')
  return state?.startsWith(MARKER) ? state : undefined
}

/**
 * Hands the page's url to the JBrowse that opened it, if this page is a login
 * window coming back from its provider. A provider's
 * `Cross-Origin-Opener-Policy` empties both `window.name` and `window.opener`,
 * which leaves the `state` and a channel named after it. The opener stays the
 * way to a JBrowse framed by another site, and to an account a plugin defines.
 */
export function initAuthWindow() {
  const state = loginState()
  if (state || window.name.startsWith(MARKER)) {
    const message = { name: window.name, redirectUri: window.location.href }
    window.opener?.postMessage(message)
    if (state) {
      new BroadcastChannel(state).postMessage(message)
    }
    window.close()
  }
}
