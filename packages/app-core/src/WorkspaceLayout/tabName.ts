import { viewName } from '../ui/App/viewTitle.ts'

import type { TabNode } from './tree.ts'
import type {
  AbstractSessionModel,
  AbstractViewModel,
} from '@jbrowse/core/util'

/** A tab's name: the user's title if it has one, else derived from its views */
export function tabDisplayName(
  tab: TabNode,
  views: AbstractViewModel[],
  session: AbstractSessionModel,
) {
  if (tab.title) {
    return tab.title
  }
  if (views.length === 0) {
    return 'Empty'
  }
  if (views.length === 1) {
    return viewName(views[0]!, session)
  }
  return `${views.length} views`
}
