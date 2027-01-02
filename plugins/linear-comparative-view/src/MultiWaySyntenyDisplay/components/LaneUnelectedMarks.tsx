import { abgrAlpha, abgrToHex } from '@jbrowse/core/util/colorBits'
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
  ends,
}: {
  model: MultiWaySyntenyDisplayModel
  lanes: MultiWaySyntenyDisplayModel['shownUnelectedLanes']
  ends: MultiWaySyntenyDisplayModel['offscreenEndBoxes']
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
        for (const { x, y, width, height, color } of ends) {
          ctx.fillStyle = abgrToHex(color)
          ctx.globalAlpha = abgrAlpha(color) / 255
          ctx.fillRect(x, y - scrollTop, width, height)
        }
        ctx.globalAlpha = 1
      }}
    />
  )
})

const LaneUnelectedMarks = observer(function LaneUnelectedMarks({
  model,
}: {
  model: MultiWaySyntenyDisplayModel
}) {
  // read here, since the canvas repaints on what a render reads
  const lanes = model.shownUnelectedLanes
  const ends = model.offscreenEndBoxes
  return lanes.length > 0 || ends.length > 0 ? (
    <UnelectedMarksCanvas model={model} lanes={lanes} ends={ends} />
  ) : null
})

export default LaneUnelectedMarks
