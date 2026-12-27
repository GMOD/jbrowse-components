import OverlayCanvas from '@jbrowse/render-core/OverlayCanvas'
import { bandGroundColor } from '@jbrowse/synteny-core'
import { observer } from 'mobx-react'

import {
  fillOffscreenMateMarks,
  offscreenMateColors,
  offscreenMateMarks,
} from '../../LinearSyntenyDisplay/drawOffscreenMates.ts'
import { unelectedStrip } from '../unelectedMatches.ts'

import type { MultiWaySyntenyDisplayModel } from '../model.ts'

const UnelectedMarksCanvas = observer(function UnelectedMarksCanvas({
  model,
  lanes,
}: {
  model: MultiWaySyntenyDisplayModel
  lanes: MultiWaySyntenyDisplayModel['shownUnelectedLanes']
}) {
  const { canvasWidthPx: width, height, scrollTop, viewMap } = model
  return (
    <OverlayCanvas
      data-testid="multiway-unelected-marks"
      width={width}
      height={height}
      draw={ctx => {
        const { markColor } = offscreenMateColors(bandGroundColor())
        for (const lane of lanes) {
          ctx.save()
          ctx.translate(0, lane.top - scrollTop)
          fillOffscreenMateMarks(
            ctx,
            offscreenMateMarks([unelectedStrip(lane, width, viewMap)]),
            markColor,
          )
          ctx.restore()
        }
      }}
    />
  )
})

const LaneUnelectedMarks = observer(function LaneUnelectedMarks({
  model,
}: {
  model: MultiWaySyntenyDisplayModel
}) {
  const lanes = model.shownUnelectedLanes
  return lanes.length > 0 ? (
    <UnelectedMarksCanvas model={model} lanes={lanes} />
  ) : null
})

export default LaneUnelectedMarks
