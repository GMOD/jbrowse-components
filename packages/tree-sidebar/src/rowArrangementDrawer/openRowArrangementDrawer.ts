import { getSession, isSessionModelWithWidgets } from '@jbrowse/core/util'

import {
  ROW_ARRANGEMENT_WIDGET,
  ROW_ARRANGEMENT_WIDGET_ID,
} from './constants.ts'
import { isRowArrangementWidget } from './types.ts'

import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * Open the one row arrangement drawer on `display`, re-targeting it where it
 * is open on another display once that display's pending hides land: the
 * widget node is reused, so it is never destroyed and never flushes itself.
 */
export function openRowArrangementDrawer(
  display: IAnyStateTreeNode & { id: string },
) {
  const session = getSession(display)
  if (isSessionModelWithWidgets(session)) {
    const open = session.widgets.get(ROW_ARRANGEMENT_WIDGET_ID)
    const drawer = isRowArrangementWidget(open) ? open : undefined
    if (drawer && drawer.liveDisplay() === display) {
      session.showWidget(drawer)
    } else {
      drawer?.flushHidden()
      session.openWidget(ROW_ARRANGEMENT_WIDGET, ROW_ARRANGEMENT_WIDGET_ID, {
        display: display.id,
      })
    }
  }
}
