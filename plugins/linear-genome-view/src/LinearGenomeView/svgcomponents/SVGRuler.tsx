import { SvgClipRect } from '@jbrowse/core/svg/SvgExport'
import { useExportFontFamily } from '@jbrowse/core/svg/constants'
import { svgNodeId } from '@jbrowse/core/svg/svgId'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { stripAlpha } from '@jbrowse/core/util'

import {
  CAPTION_GAP,
  REF_NAME_LABEL_FONT_SIZE,
  TICK_LABEL_FONT_SIZE,
  getScalebarRefNameLabels,
  labelFitsInBlock,
  refNameLabelFitsInView,
  refNameLabelWidth,
  tickLabelWidth,
} from '../util.ts'
import SVGRegionSeparators from './SVGRegionSeparators.tsx'
import {
  RULER_MAJOR_TICK,
  RULER_MINOR_TICK,
  getRulerLayout,
  gridlineTickXs,
  refNameLabelBaselineY,
  vlinePath,
} from './util.ts'

import type { ScalebarRefNameLabel } from '../util.ts'
import type { LgvSvgChromeView } from './util.ts'

function Ruler({
  model,
  tickTopY,
  numbersBaselineY,
}: {
  model: LgvSvgChromeView
  tickTopY: number
  numbersBaselineY: number
}) {
  const palette = usePalette()
  const fontFamily = useExportFontFamily()
  const color = stripAlpha(palette.text.secondary)
  const { scalebarLabels, width } = model
  const { dx, major, minor } = gridlineTickXs(model)
  const ticks =
    vlinePath(major, tickTopY, tickTopY + RULER_MAJOR_TICK) +
    vlinePath(minor, tickTopY, tickTopY + RULER_MINOR_TICK)
  return (
    <>
      <path d={ticks} strokeWidth={1} stroke={color} fill="none" />
      {/* labels cut by the view edge are dropped: a static image cannot scroll */}
      {scalebarLabels
        .filter(({ x, label }) => {
          const w = tickLabelWidth(label, fontFamily)
          return labelFitsInBlock(dx + x - w / 2, w, width)
        })
        .map(({ x, label, key }) => (
          <text
            key={key}
            x={dx + x}
            y={numbersBaselineY}
            textAnchor="middle"
            fontSize={TICK_LABEL_FONT_SIZE}
            fill={color}
          >
            {label}
          </text>
        ))}
    </>
  )
}

function exportedRefNameLabel(
  label: ScalebarRefNameLabel,
  viewWidth: number,
  fontFamily?: string,
) {
  return [label.text, label.refName]
    .map(text => ({ ...label, text }))
    .find(
      fitted =>
        fitted.paddingLeft + refNameLabelWidth(fitted.text, fontFamily) <=
          fitted.maxWidth &&
        refNameLabelFitsInView(fitted, viewWidth, fontFamily),
    )
}

function SVGRefNameLabels({ model }: { model: LgvSvgChromeView }) {
  const palette = usePalette()
  const fontFamily = useExportFontFamily()
  const fill = stripAlpha(palette.text.primary)
  const { labels, caption, captionSpanPx } = getScalebarRefNameLabels({
    blocks: model.staticBlocks.blocks,
    offsetPx: model.offsetPx,
    prefix: undefined,
    orientation: model.displayedRegionsOrientation,
  })
  const drawn = labels
    .map(label => exportedRefNameLabel(label, model.width, fontFamily))
    .filter(label => label !== undefined)
  // one text element with the caption, so the name follows it in any font
  const afterCaption =
    caption !== undefined &&
    drawn[0]?.sticky &&
    drawn[0].transform === captionSpanPx
      ? drawn[0]
      : undefined
  return (
    <>
      {caption === undefined ? null : (
        <text
          x={0}
          y={refNameLabelBaselineY}
          fontSize={REF_NAME_LABEL_FONT_SIZE}
          fontWeight="bold"
          fill={fill}
        >
          {caption}
          {afterCaption ? (
            <tspan dx={CAPTION_GAP}>{afterCaption.text}</tspan>
          ) : null}
        </text>
      )}
      {drawn
        .filter(label => label !== afterCaption)
        .map(label => (
          <text
            key={label.key}
            x={label.transform + label.paddingLeft}
            y={refNameLabelBaselineY}
            fontSize={REF_NAME_LABEL_FONT_SIZE}
            fontWeight="bold"
            fill={fill}
          >
            {label.text}
          </text>
        ))}
    </>
  )
}

export default function SVGRuler({
  model,
  rulerHeight,
}: {
  model: LgvSvgChromeView
  rulerHeight: number
}) {
  const { tickTopY, numbersBaselineY } = getRulerLayout(rulerHeight)
  return (
    <SvgClipRect
      id={`ruler-clip-${svgNodeId(model)}`}
      width={model.width}
      height={rulerHeight}
    >
      <SVGRegionSeparators model={model} height={rulerHeight} />
      <Ruler
        model={model}
        tickTopY={tickTopY}
        numbersBaselineY={numbersBaselineY}
      />
      <SVGRefNameLabels model={model} />
    </SvgClipRect>
  )
}
