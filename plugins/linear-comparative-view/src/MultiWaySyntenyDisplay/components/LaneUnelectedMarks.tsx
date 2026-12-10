import { useEffect, useRef } from 'react'

import { bandGroundColor } from '@jbrowse/synteny-core'
import { observer } from 'mobx-react'

import {
  fillOffscreenMateMarks,
  offscreenMateColors,
  offscreenMateMarks,
} from '../../LinearSyntenyDisplay/drawOffscreenMates.ts'
import { unelectedStrip } from '../unelectedMatches.ts'

import type { MultiWaySyntenyDisplayModel } from '../model.ts'

const LaneUnelectedMarks = observer(function LaneUnelectedMarks({
  model,
}: {
  model: MultiWaySyntenyDisplayModel
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { canvasWidthPx: width, height, scrollTop, dragOffsetPx } = model
  const lanes = model.unelectedLanes
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (ctx) {
      const dpr = window.devicePixelRatio || 1
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      const { markColor } = offscreenMateColors(bandGroundColor())
      for (const lane of lanes) {
        ctx.save()
        ctx.translate(0, lane.top - scrollTop)
        fillOffscreenMateMarks(
          ctx,
          offscreenMateMarks([unelectedStrip(lane, width, dragOffsetPx)]),
          markColor,
        )
        ctx.restore()
      }
    }
  }, [lanes, width, height, scrollTop, dragOffsetPx])
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
  return (
    <canvas
      ref={ref}
      data-testid="multiway-unelected-marks"
      width={Math.round(width * dpr)}
      height={Math.round(height * dpr)}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width,
        height,
        pointerEvents: 'none',
      }}
    />
  )
})

export default LaneUnelectedMarks
