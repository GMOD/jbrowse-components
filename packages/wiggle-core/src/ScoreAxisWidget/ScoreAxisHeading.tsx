import { getConf } from '@jbrowse/core/configuration'
import { getContainingTrack } from '@jbrowse/core/util/mstUtils'
import { observer } from 'mobx-react'

import { Y_AXIS_LABEL } from '../constants.ts'

import type { ScoreAxisWidgetModel } from './stateModel.ts'
import type { ScoreAxisDisplay } from './types.ts'

export default observer(function ScoreAxisHeading({
  model,
}: {
  model: ScoreAxisWidgetModel
}) {
  const display = model.display as ScoreAxisDisplay | undefined
  return display
    ? `${display.scoreAxisLabel} — ${getConf(getContainingTrack(display), 'name')}`
    : Y_AXIS_LABEL
})
