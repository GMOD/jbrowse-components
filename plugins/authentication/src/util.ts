import { getRoot } from '@jbrowse/mobx-state-tree'

import type { DialogHost } from '@jbrowse/core/util/types'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * The session an account queues its credential dialogs on, if the root has
 * one. Accounts live on the root model beside the session rather than under
 * it, so `getSession` cannot reach it, and an embedded root need not have one.
 */
export function getAccountSession(account: IAnyStateTreeNode) {
  const { session } = getRoot<{ session?: Partial<DialogHost> }>(account)
  return typeof session?.queueDialog === 'function'
    ? (session as DialogHost)
    : undefined
}

export async function getResponseError({
  response,
  reason,
  statusText,
}: {
  response: Response
  reason?: string
  statusText?: string
}) {
  return [
    `HTTP ${response.status}`,
    reason,
    statusText ?? (await getError(response)),
  ]
    .filter(Boolean)
    .join(' - ')
}

export async function getError(response: Response) {
  try {
    return await response.text()
  } catch {
    return response.statusText
  }
}
