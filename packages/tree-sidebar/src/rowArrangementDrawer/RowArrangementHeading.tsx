import { getConf } from '@jbrowse/core/configuration'
import { getContainingTrack } from '@jbrowse/core/util/mstUtils'
import { observer } from 'mobx-react'

import type { RowArrangementWidgetModel } from './stateModel.ts'

export default observer(function RowArrangementHeading({
  model,
}: {
  model: RowArrangementWidgetModel
}) {
  const display = model.liveDisplay()
  return display ? getConf(getContainingTrack(display), 'name') : 'Rows'
})
