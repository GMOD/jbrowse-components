import { findParent } from '@jbrowse/mobx-state-tree'

import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

export type SharedFit =
  | { answered: false }
  | { answered: true; bpPerPx: number }

// duck-typed: importing the comparative views would be circular
export interface SharedScaleContainer {
  sharedFit: SharedFit
}

export function isSharedScaleContainer(
  thing: unknown,
): thing is SharedScaleContainer {
  return typeof thing === 'object' && thing !== null && 'sharedFit' in thing
}

export function sharedScaleContainerOf(node: IAnyStateTreeNode) {
  return findParent(node, isSharedScaleContainer)
}
