import { useExportFontFamily } from '@jbrowse/core/svg/constants'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import {
  getSession,
  polarToCartesian,
  radToDeg,
  stripAlpha,
  toLocale,
} from '@jbrowse/core/util'
import { textBaselineShift } from '@jbrowse/core/util/SvgCanvas'
import { observer } from 'mobx-react'

import { arcPath, sectorPath } from '../../chords/pathSink.ts'
import {
  assemblyArcGapPx,
  assemblyArcs,
  assemblyLabelFontSizePx,
  ideogramBand,
  labelFontSizePx,
  labelGutterPx,
  labelIsDrawn,
  labelAnchorOffsetPx,
  labelPlacement,
  labelsRunAlongArcs,
  middleTitle,
  sliceArcWidthPx,
  sliceLabelText,
  tickFontSizePx,
  tickLabelGapPx,
  tickMajorPx,
  tickMinorPx,
} from '../rulerLabels.ts'
import { labelsTicks, rulerTicks } from '../rulerTicks.ts'
import { bpToRadians, closesRing } from '../slices.ts'

import type { CircularViewModel } from '../model.ts'
import type { AssemblyArc } from '../rulerLabels.ts'
import type { Slice, SliceNonElidedRegion } from '../slices.ts'
import type { JBrowsePalette } from '@jbrowse/core/ui/palette'

const middleTitleFontSizePx = 16

const RulerLabel = observer(function RulerLabel({
  offsetRadians,
  text,
  maxWidthPx,
  radians,
  radiusPx,
  alongArc,
  title,
  color,
}: {
  offsetRadians: number
  text: string
  maxWidthPx: number
  radiusPx: number
  radians: number
  alongArc: boolean
  // hover text, only where it says something the label doesn't — an elision's
  // count expands to what it stands for, a refName is already itself
  title?: string
  color: string
}) {
  if (!labelIsDrawn(text, maxWidthPx)) {
    return null
  }
  const textXY = polarToCartesian(
    radiusPx + labelAnchorOffsetPx(alongArc),
    radians,
  )
  const { textAnchor, rotation } = labelPlacement(
    radians,
    offsetRadians,
    alongArc,
  )
  return (
    <text
      x={0}
      y={textBaselineShift('middle', labelFontSizePx)}
      fontSize={labelFontSizePx}
      fontWeight={500}
      letterSpacing="0.0075em"
      textAnchor={textAnchor}
      transform={`translate(${textXY}) rotate(${rotation})`}
      fill={stripAlpha(color)}
    >
      {text}
      {title ? <title>{title}</title> : null}
    </text>
  )
})

function regionColor(
  model: CircularViewModel,
  { assemblyName, refName }: SliceNonElidedRegion,
  palette: JBrowsePalette,
) {
  return (
    getSession(model)
      .assemblyManager.get(assemblyName)
      ?.getRefNameColor(refName) ?? palette.text.secondary
  )
}

// A slice's stretch of the ideogram: its chromosome's color, or on a genome
// a ribbon track paints, a neutral band under the colors of the first
// genome's chromosomes that align to it
const IdeogramBand = observer(function IdeogramBand({
  model,
  slice,
  region,
  innerPx,
  outerPx,
}: {
  model: CircularViewModel
  slice: Slice
  region: SliceNonElidedRegion
  innerPx: number
  outerPx: number
}) {
  const palette = usePalette()
  const band = sectorPath(
    innerPx,
    outerPx,
    slice.startRadians,
    slice.endRadians,
  )
  const runs =
    region.assemblyName === model.paintedAssemblyName
      ? (model.ideogramPaint.get(slice.key) ?? [])
      : undefined
  const outline = {
    stroke: palette.text.primary,
    strokeOpacity: 0.6,
    strokeWidth: 0.5,
  }
  return runs ? (
    <>
      <path d={band} fill={palette.divider} />
      {runs.map(run => {
        const a = bpToRadians(slice, run.start)
        const b = bpToRadians(slice, run.end)
        return (
          <path
            key={run.start}
            d={sectorPath(innerPx, outerPx, Math.min(a, b), Math.max(a, b))}
            fill={stripAlpha(run.color)}
          />
        )
      })}
      <path d={band} fill="none" {...outline} />
    </>
  ) : (
    <path
      d={band}
      fill={stripAlpha(regionColor(model, region, palette))}
      {...outline}
    />
  )
})

// a slice's base-pair ticks, standing outward from the ideogram's outer edge,
// each major one labelled along the arc past its tip
const RulerTicks = observer(function RulerTicks({
  model,
  slice,
  basePx,
  labelled,
}: {
  model: CircularViewModel
  slice: Slice
  basePx: number
  labelled: boolean
}) {
  const palette = usePalette()
  const { radiusPx, offsetRadians } = model
  const color = palette.text.secondary
  const seam = closesRing(model.elidedRegions)
  return (
    <g stroke={color} data-testid="ruler-ticks">
      {rulerTicks(slice, radiusPx, { seam, labelled }).map(
        ({ base, radians, label }) => {
          const tipPx = basePx + (label ? tickMajorPx : tickMinorPx)
          const [x1, y1] = polarToCartesian(basePx, radians)
          const [x2, y2] = polarToCartesian(tipPx, radians)
          const labelXY = polarToCartesian(
            tipPx + tickLabelGapPx + tickFontSizePx / 2,
            radians,
          )
          const { textAnchor, rotation } = labelPlacement(
            radians,
            offsetRadians,
            true,
          )
          return (
            <g key={base}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} />
              {label === undefined ? null : (
                <text
                  y={textBaselineShift('middle', tickFontSizePx)}
                  fontSize={tickFontSizePx}
                  textAnchor={textAnchor}
                  transform={`translate(${labelXY}) rotate(${rotation})`}
                  fill={color}
                  stroke="none"
                >
                  {label}
                </text>
              )}
            </g>
          )
        },
      )}
    </g>
  )
})

export const Ruler = observer(function Ruler({
  model,
  slice,
  alongArc,
  labelledTicks,
}: {
  model: CircularViewModel
  slice: Slice
  alongArc: boolean
  labelledTicks: boolean
}) {
  const palette = usePalette()
  const { radiusPx, offsetRadians } = model
  const { region } = slice
  const { innerPx, outerPx } = ideogramBand(radiusPx)
  return (
    <>
      <RulerLabel
        text={sliceLabelText(slice, model.staticSlices)}
        title={
          region.elided
            ? `${toLocale(region.regions.length)} regions too small to show`
            : undefined
        }
        alongArc={alongArc}
        offsetRadians={offsetRadians}
        maxWidthPx={sliceArcWidthPx(slice, radiusPx)}
        radians={(slice.endRadians + slice.startRadians) / 2}
        radiusPx={radiusPx}
        color={palette.text.primary}
      />
      {region.elided ? (
        <path
          d={arcPath(
            (innerPx + outerPx) / 2,
            slice.startRadians,
            slice.endRadians,
          )}
          stroke={palette.text.disabled}
          strokeWidth={2}
          fill="none"
        />
      ) : (
        <>
          <IdeogramBand
            model={model}
            slice={slice}
            region={region}
            innerPx={innerPx}
            outerPx={outerPx}
          />
          <RulerTicks
            model={model}
            slice={slice}
            basePx={outerPx}
            labelled={labelledTicks}
          />
        </>
      )}
    </>
  )
})

const AssemblyArcLabel = observer(function AssemblyArcLabel({
  model,
  arc,
  radiusPx,
}: {
  model: CircularViewModel
  arc: AssemblyArc
  radiusPx: number
}) {
  const palette = usePalette()
  const { assemblyName, startRadians, endRadians } = arc
  const radians = (startRadians + endRadians) / 2
  const labelRadiusPx =
    radiusPx + assemblyArcGapPx + assemblyLabelFontSizePx / 2
  const { textAnchor, rotation } = labelPlacement(
    radians,
    model.offsetRadians,
    true,
  )
  const name =
    getSession(model).assemblyManager.get(assemblyName)?.displayName ??
    assemblyName
  return (
    <>
      <path
        d={arcPath(radiusPx, startRadians, endRadians)}
        stroke={palette.divider}
        strokeWidth={1}
        fill="none"
      />
      <text
        x={0}
        y={textBaselineShift('middle', assemblyLabelFontSizePx)}
        fontSize={assemblyLabelFontSizePx}
        fontWeight={600}
        textAnchor={textAnchor}
        transform={`translate(${polarToCartesian(labelRadiusPx, radians)}) rotate(${rotation})`}
        fill={palette.text.primary}
      >
        {name}
      </text>
    </>
  )
})

// a circle of one contig titled in its middle, kept level as the figure turns
const MiddleTitle = observer(function MiddleTitle({
  model,
}: {
  model: CircularViewModel
}) {
  const palette = usePalette()
  const region = middleTitle(model.staticSlices)
  return region ? (
    <g
      data-testid="circular-middle-title"
      transform={`rotate(${-radToDeg(model.offsetRadians)})`}
      textAnchor="middle"
    >
      <text
        y={-4}
        fontSize={middleTitleFontSizePx}
        fontWeight={600}
        fill={palette.text.primary}
      >
        {region.refName}
      </text>
      <text
        y={middleTitleFontSizePx}
        fontSize={labelFontSizePx}
        fill={palette.text.secondary}
      >
        {toLocale(region.end - region.start)} bp
      </text>
    </g>
  ) : null
})

// the whole ideogram: shared by the on-screen view and the SVG export so the
// two can't drift
export const Rulers = observer(function Rulers({
  model,
}: {
  model: CircularViewModel
}) {
  const { staticSlices, radiusPx } = model
  const fontFamily = useExportFontFamily()
  const alongArc = labelsRunAlongArcs(model, fontFamily)
  const labelledTicks = labelsTicks(staticSlices, radiusPx)
  const assemblyRadiusPx =
    radiusPx + labelGutterPx(model, fontFamily) + assemblyArcGapPx
  return (
    <>
      <MiddleTitle model={model} />
      {staticSlices.map(slice => (
        <Ruler
          key={slice.key}
          model={model}
          slice={slice}
          alongArc={alongArc}
          labelledTicks={labelledTicks}
        />
      ))}
      {assemblyArcs(staticSlices).map(arc => (
        <AssemblyArcLabel
          key={`${arc.assemblyName}-${arc.startRadians}`}
          model={model}
          arc={arc}
          radiusPx={assemblyRadiusPx}
        />
      ))}
    </>
  )
})
