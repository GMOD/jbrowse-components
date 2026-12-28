import { addDisposer, getRoot, isStateTreeNode } from '@jbrowse/mobx-state-tree'

import type { BaseInternetAccountModel } from '@jbrowse/core/pluggableElementTypes/models'
import type { DialogComponentType, DialogHost } from '@jbrowse/core/util/types'

// `handleClose` by name: the session calls it to dismiss a dialog that failed to
// draw, and the answer waits on it
type DialogEntry = [
  DialogComponentType,
  { handleClose: () => void; [prop: string]: unknown },
]

// Accounts live on the root model beside the session rather than under it, so
// `getSession` cannot reach it, and an embedded root need not have one.
function getAccountSession(account: BaseInternetAccountModel) {
  const { session } = getRoot<{ session?: Partial<DialogHost> }>(account)
  return typeof session?.queueDialog === 'function'
    ? (session as DialogHost)
    : undefined
}

/**
 * Queues a dialog on the account's session and resolves to the user's answer.
 * `getToken` hands one promise to every request, so this one always settles:
 * it rejects with no session to ask in, and when the session goes away with the
 * dialog unanswered.
 */
export function askInDialog<T>(
  account: BaseInternetAccountModel,
  makeDialog: (
    resolve: (answer: T) => void,
    reject: (error: Error) => void,
  ) => DialogEntry,
) {
  return new Promise<T>((resolve, reject) => {
    const session = getAccountSession(account)
    if (!session) {
      throw new Error(
        `Internet account ${account.internetAccountId} has no session to ask for a credential in`,
      )
    }
    session.queueDialog(doneCallback =>
      makeDialog(
        answer => {
          resolve(answer)
          doneCallback()
        },
        error => {
          reject(error)
          doneCallback()
        },
      ),
    )
    if (isStateTreeNode(session)) {
      addDisposer(session, () => {
        reject(new Error('The session was closed before the login finished'))
      })
    }
  })
}
