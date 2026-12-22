import { getContainingView } from '@jbrowse/core/util'

import type { LinearGenomeViewModel } from './model.ts'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

export function containingLgv(self: IStateTreeNode) {
  const view = getContainingView(self)
  return (view.regionHost ?? view) as LinearGenomeViewModel
}
