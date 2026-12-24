import { isAppRootModel, isAuthNeededException } from '../util/types/index.ts'

import type PluginManager from '../PluginManager.ts'

/**
 * The `AuthNeededError` an error is or was caused by: an adapter over several
 * files wraps one to name the file.
 */
function authNeededCause(error: unknown) {
  const seen = new Set<unknown>()
  let e = error
  while (e instanceof Error && !seen.has(e)) {
    if (isAuthNeededException(e)) {
      return e
    }
    seen.add(e)
    e = e.cause
  }
  return undefined
}

/**
 * Whether what threw `error` is worth running once more: it needed a login,
 * and an ephemeral HTTP-basic internet account now exists for the location's
 * origin, which prompts for one as the retry opens the file. The account id is
 * derived from the origin and reused if already present: when a track first
 * loads, many block RPC calls fail auth near-simultaneously, and a single
 * shared account collapses them into one credential prompt
 * (BaseInternetAccountModel memoizes the token via a per-account promise).
 * False when the root model can't hold accounts or no HTTPBasicInternetAccount
 * type is registered (authentication plugin not loaded).
 */
export function ensureAuthFor(error: unknown, pluginManager: PluginManager) {
  const url = authNeededCause(error)?.url
  const { rootModel } = pluginManager
  let ready = false
  if (url !== undefined && isAppRootModel(rootModel)) {
    try {
      const internetAccountId = `HTTPBasicInternetAccount-${new URL(url).origin}`
      const hasExisting = rootModel.internetAccounts.some(
        account => account.internetAccountId === internetAccountId,
      )
      if (!hasExisting) {
        rootModel.createEphemeralInternetAccount(internetAccountId, {}, url)
      }
      ready = true
    } catch {
      // no HTTPBasicInternetAccount type registered; leave ready=false so the
      // caller surfaces the original auth error instead of retrying
    }
  }
  return ready
}
