import { svgNodeId } from '@jbrowse/core/svg/svgId'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { getSession, stripAlpha } from '@jbrowse/core/util'
import {
  createOverviewLayout,
  getOverviewRegionPxSpan,
} from '@jbrowse/core/util/Base1DUtils'
import calculateDynamicBlocks from '@jbrowse/core/util/calculateDynamicBlocks'

import Cytobands from '../components/Cytobands.tsx'
import OverviewScalebarPolygon from '../components/OverviewScalebarPolygon.tsx'
import { cytobandsFor } from '../components/util.ts'
import { HEADER_OVERVIEW_HEIGHT } from '../consts.ts'
import SVGRuler from './SVGRuler.tsx'
import SVGScalebar from './SVGScalebar.tsx'

import type { LinearGenomeViewModel } from '../index.ts'
import type { HeaderLayout, LgvSvgChromeView } from './util.ts'
import type { ReactNode } from 'react'

export function CytobandOverview({
  model,
  y,
}: {
  model: LinearGenomeViewModel
  y: number
}) {
  const { width, displayedRegions, minimumBlockWidth, bpPerPx } = model
  const overview = createOverviewLayout({
    displayedRegions,
    width,
    minimumBlockWidth,
  })
  const block = calculateDynamicBlocks(overview).contentBlocks[0]
  const span = getOverviewRegionPxSpan({
    overview,
    bpPerPx,
    blocks: model.dynamicBlocks.blocks,
  })
  return block && span ? (
    <g transform={`translate(0 ${y})`}>
      <Cytobands
        id={`cytobands-${svgNodeId(model)}`}
        overview={overview}
        cytobands={cytobandsFor(
          getSession(model).assemblyManager.get(block.assemblyName),
          block.refName,
        )}
        block={block}
      />
      <rect
        stroke="red"
        fill="rgb(255,0,0)"
        fillOpacity={0.1}
        width={Math.max(span.rightPx - span.leftPx, 0.5)}
        height={HEADER_OVERVIEW_HEIGHT - 1}
        x={span.leftPx}
        y={0.5}
      />
      <g transform={`translate(0,${HEADER_OVERVIEW_HEIGHT})`}>
        <OverviewScalebarPolygon overview={overview} model={model} exportSvg />
      </g>
    </g>
  ) : null
}

export default function SVGHeader({
  model,
  fontSize,
  rulerHeight,
  layout,
  cytobands,
}: {
  model: LgvSvgChromeView
  rulerHeight: number
  fontSize: number
  layout: HeaderLayout
  cytobands?: (y: number) => ReactNode
}) {
  const palette = usePalette()
  const fill = stripAlpha(palette.text.primary)
  if (!model.hasVisibleContent) {
    return null
  }
  const { assemblyLabelBaselineY, cytobandTop, scalebarLineY, rulerTop } =
    layout
  return (
    <g id="header">
      <text x={0} y={assemblyLabelBaselineY} fontSize={fontSize} fill={fill}>
        {model.assemblyNames.join(', ')}
      </text>

      {cytobands?.(cytobandTop)}

      <g transform={`translate(0 ${scalebarLineY})`}>
        <SVGScalebar model={model} fontSize={fontSize} />
      </g>
      <g transform={`translate(0 ${rulerTop})`}>
        <SVGRuler model={model} rulerHeight={rulerHeight} />
      </g>
    </g>
  )
}
