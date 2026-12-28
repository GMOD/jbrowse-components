import { backingScale } from '@jbrowse/render-core/canvas2dUtils'
import { RowShadeRects } from '@jbrowse/tree-sidebar'
import { observer } from 'mobx-react'

import type { LinearVariantDisplayModel } from '../model.ts'

// The tint `rows.axis.shade` asks for, under the genomic layout's canvas and
// over its background. It waits for `cellData`, as `VariantRowSeparators` does.
const VariantRowShade = observer(function VariantRowShade({
  model,
}: {
  model: LinearVariantDisplayModel
}) {
  const {
    availableHeight,
    showRowShade,
    cellData,
    rowBands,
    effectiveRowHeight,
    scrollTop,
    canvasWidthPx,
  } = model
  return showRowShade && cellData && rowBands.length ? (
    <svg
      data-testid="variant-row-shade"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: canvasWidthPx,
        height: availableHeight,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      <RowShadeRects
        bands={rowBands}
        rowHeight={effectiveRowHeight}
        width={canvasWidthPx}
        scrollTop={scrollTop}
        viewportHeight={availableHeight}
        dpr={backingScale(availableHeight)}
      />
    </svg>
  ) : null
})

export default VariantRowShade
