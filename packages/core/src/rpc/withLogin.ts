import { lastTokenIssue } from '../pluggableElementTypes/models/InternetAccountModel.ts'
import { isAppRootModel, isAuthNeededException } from '../util/types/index.ts'

import type PluginManager from '../PluginManager.ts'
import type { AppRootModel } from '../util/types/index.ts'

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
 * The HTTP Basic account for a url's whole origin, made if absent, so the many
 * calls of one track that fail together share one prompt.
 */
function originAccount(rootModel: AppRootModel, url: string) {
  try {
    const internetAccountId = `HTTPBasicInternetAccount-${new URL(url).origin}`
    return (
      rootModel.internetAccounts.find(
        account => account.internetAccountId === internetAccountId,
      ) ?? rootModel.createEphemeralInternetAccount(internetAccountId, {}, url)
    )
  } catch {
    // a url with no origin, or no HTTPBasicInternetAccount type registered
    return undefined
  }
}

let failedLogins = 0

/**
 * Each account's last login that failed here, most often one the user
 * cancelled: its number, and the account's `tokenIssue` then.
 */
const failedLogin = new WeakMap<object, { nth: number; issue: number }>()

/**
 * Run `run`, and again after each login it turns out to need: an account whose
 * token was refused renews it, and a server answering 401 to no credential gets
 * an account for its origin. A login the user gave since the call began is not
 * asked for again: refused, it surfaces the error, through every call this one
 * is nested in, and the next call asks. Nor is one the user cancelled since,
 * unless they have logged in after that.
 */
export async function withLogin<T>(
  pluginManager: PluginManager,
  run: () => Promise<T>,
): Promise<T> {
  const began = lastTokenIssue()
  const beganFailures = failedLogins
  const asked = new Set<string>()
  for (;;) {
    try {
      return await run()
    } catch (error) {
      const needed = authNeededCause(error)
      const { rootModel } = pluginManager
      if (!needed || !isAppRootModel(rootModel)) {
        throw error
      }
      const { url, refused } = needed
      const account = refused
        ? rootModel.internetAccounts.find(
            a => a.internetAccountId === refused.internetAccountId,
          )
        : originAccount(rootModel, url)
      const key = `${account?.internetAccountId} ${refused?.issue}`
      if (!account || asked.has(key) || (refused && refused.issue > began)) {
        throw error
      }
      const failed = failedLogin.get(account)
      if (
        failed &&
        failed.nth > beganFailures &&
        failed.issue === account.tokenIssue
      ) {
        throw error
      }
      asked.add(key)
      // awaited here, since a prompt opened by the rerun could sit inside a
      // file read, which gives up after 30 seconds
      try {
        await (refused ? account.renewToken(refused.issue) : account.getToken())
      } catch (loginError) {
        failedLogin.set(account, {
          nth: ++failedLogins,
          issue: account.tokenIssue,
        })
        throw loginError
      }
    }
  }
}
