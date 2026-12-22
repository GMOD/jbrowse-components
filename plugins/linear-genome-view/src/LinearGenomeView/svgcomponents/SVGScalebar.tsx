import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { getBpDisplayStr, stripAlpha } from '@jbrowse/core/util'

import { SVG_SCALEBAR_CAP } from '../consts.ts'
import { sequenceBp } from '../util.ts'
import { labelBaselineFromTop } from './util.ts'

import type { LgvSvgChromeView } from './util.ts'

export default function SVGScalebar({
  model,
  fontSize,
  labelAnchor = 'middle',
}: {
  model: LgvSvgChromeView
  fontSize: number
  labelAnchor?: 'middle' | 'start'
}) {
  const { offsetPx, bpPerPx, dynamicBlocks } = model
  const totalWidthPx = dynamicBlocks.totalWidthPxWithoutBorders
  const palette = usePalette()
  const displayBp = getBpDisplayStr(sequenceBp(dynamicBlocks, bpPerPx))
  const x0 = Math.max(-offsetPx, 0)
  const x1 = x0 + totalWidthPx
  const color = stripAlpha(palette.text.secondary)
  // the bar is drawn on this component's own origin (y=0), with capped ends and
  // the bp label hanging just below; callers translate it to the desired line y
  return (
    <>
      <line x1={x0} x2={x1} y1={0} y2={0} stroke={color} />
      <line
        x1={x0}
        x2={x0}
        y1={-SVG_SCALEBAR_CAP}
        y2={SVG_SCALEBAR_CAP}
        stroke={color}
      />
      <line
        x1={x1}
        x2={x1}
        y1={-SVG_SCALEBAR_CAP}
        y2={SVG_SCALEBAR_CAP}
        stroke={color}
      />
      <text
        x={labelAnchor === 'start' ? x0 : (x0 + x1) / 2}
        y={labelBaselineFromTop(SVG_SCALEBAR_CAP, fontSize)}
        textAnchor={labelAnchor}
        fontSize={fontSize}
        fill={color}
      >
        {displayBp}
      </text>
    </>
  )
}
