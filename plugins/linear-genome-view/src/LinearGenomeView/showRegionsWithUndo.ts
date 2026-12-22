import { getNotificationSink } from '@jbrowse/core/util'
import { transaction } from 'mobx'

import type { LinearGenomeViewModel } from './model.ts'
import type { Region } from '@jbrowse/core/util/types'

export function showRegionsWithUndo({
  view,
  regions,
  message,
  alsoUndo,
}: {
  view: LinearGenomeViewModel
  regions: Region[]
  message: string
  alsoUndo?: () => void
}) {
  const previous = {
    displayedRegions: view.displayedRegions,
    windowWidthBp: view.windowWidthBp,
    windowStartBp: view.windowStartBp,
  }
  // one transaction, `fitAllRegions` included: a synteny follow reads it as the reader's gesture
  transaction(() => {
    view.setDisplayedRegions(regions)
    view.fitAllRegions()
  })
  getNotificationSink(view).notify(message, 'info', {
    name: 'Undo',
    onClick: () => {
      transaction(() => {
        view.setDisplayedRegions(previous.displayedRegions)
        view.setWindow(previous.windowWidthBp, previous.windowStartBp)
        alsoUndo?.()
      })
    },
  })
}
