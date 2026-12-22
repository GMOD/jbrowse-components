import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { stripAlpha } from '@jbrowse/core/util'

import SVGRuler from './SVGRuler.tsx'
import SVGScalebar from './SVGScalebar.tsx'
import { getRowHeaderLayout } from './util.ts'

import type { LinearGenomeViewModel } from '../index.ts'

export default function SVGRowHeader({
  view,
  fontSize,
  rulerHeight,
  showAssemblyName = true,
  showScalebar = false,
}: {
  view: LinearGenomeViewModel
  fontSize: number
  rulerHeight: number
  showAssemblyName?: boolean
  showScalebar?: boolean
}) {
  const palette = usePalette()
  const { assemblyLabelBaselineY, scalebarLineY } = getRowHeaderLayout({
    fontSize,
    showScalebar,
  })
  return (
    <>
      {/* don't switch to dominantBaseline="hanging" without reworking getRowHeaderLayout */}
      {showAssemblyName ? (
        <text
          x={0}
          y={assemblyLabelBaselineY}
          fontSize={fontSize}
          fill={stripAlpha(palette.text.primary)}
        >
          {view.assemblyNames.join(', ')}
        </text>
      ) : null}
      {scalebarLineY === undefined ? null : (
        <g transform={`translate(0 ${scalebarLineY})`}>
          <SVGScalebar model={view} fontSize={fontSize} labelAnchor="start" />
        </g>
      )}
      <SVGRuler model={view} rulerHeight={rulerHeight} />
    </>
  )
}
