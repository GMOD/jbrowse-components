import { observer } from 'mobx-react'

import { FacetShadeRects } from './FacetShadeRects.tsx'

import type { MarkDisplayModel } from './markDisplayTypes.ts'

/** The tint `facet.shade` asks for, under the plot's canvas. */
const MarkFacetShadeLayer = observer(function MarkFacetShadeLayer({
  model,
}: {
  model: MarkDisplayModel
}) {
  if (!model.showFacetShade) {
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
      <FacetShadeRects
        bands={model.facetBands}
        rowHeight={model.effectiveRowHeight}
        width={model.canvasWidthPx}
        scrollTop={model.scrollTop}
        viewportHeight={plotHeight}
      />
    </svg>
  )
})

export default MarkFacetShadeLayer
