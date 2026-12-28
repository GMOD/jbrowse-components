import { RowShadeRects } from '@jbrowse/tree-sidebar'
import { observer } from 'mobx-react'

import type { MarkDisplayModel } from './markDisplayTypes.ts'

/** The tint `rows.axis.shade` asks for, under the plot's canvas. */
const MarkRowShadeLayer = observer(function MarkRowShadeLayer({
  model,
}: {
  model: MarkDisplayModel
}) {
  if (!model.showRowShade || !model.rowBands.length) {
    return null
  }
  const { yTop, plotHeight } = model.plotBox
  return (
    <svg
      style={{
        position: 'absolute',
        top: yTop,
        left: 0,
        width: model.canvasWidthPx,
        height: plotHeight,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      <RowShadeRects
        bands={model.rowBands}
        rowHeight={model.effectiveRowHeight}
        width={model.canvasWidthPx}
        scrollTop={model.scrollTop}
        viewportHeight={plotHeight}
      />
    </svg>
  )
})

export default MarkRowShadeLayer
