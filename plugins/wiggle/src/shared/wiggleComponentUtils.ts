// Geometry and vocabulary the wiggle display components share: where a row
// sits, what a rendering-type name means, and the render state handed to the
// backend each frame. Layer building lives in wiggleLayers.ts and hit testing
// in wiggleHitTest.ts.
import { cssColorToNormalizedRgb } from '@jbrowse/core/util/colorBits'
import { scaleTypeCode } from '@jbrowse/render-core/scoreScale'
import {
  RENDERING_TYPE_DENSITY,
  RENDERING_TYPE_LINE,
  RENDERING_TYPE_LINE_CENTER,
  RENDERING_TYPE_SCATTER,
  RENDERING_TYPE_XYPLOT,
  resolveRenderState,
  resolveSymlogConstant,
} from '@jbrowse/wiggle-core'

import type { WiggleRendering } from '../renderingTypes.ts'
import type { ResolvedWiggleColor } from './wiggleColor.ts'
import type {
  ScaleType,
  WiggleGPURenderState,
  WiggleRenderingType,
} from '@jbrowse/wiggle-core'

// The rendering-mode vocabulary lives in `@jbrowse/wiggle-core`, next to the
// `WiggleRenderingType` union it inhabits, and is wiggle.slang's own numbering
// generated in (adr-051). Import it from there, not through this module.

export function getRowHeight(canvasHeight: number, numRows: number) {
  return numRows > 0 ? canvasHeight / numRows : canvasHeight
}

/**
 * Rows abut: a gap between row groups was declined as overbuilding.
 */
export function getRowTop(rowIndex: number, rowHeight: number) {
  return rowIndex * rowHeight
}

/**
 * How far past its value and its bases a mark draws: a point its radius, a
 * line half its stroke, a bar or heatmap cell nothing.
 */
export function markRadiusPx(
  renderingType: WiggleRenderingType,
  { size, lineWidth }: { size: number; lineWidth: number },
) {
  return renderingType === RENDERING_TYPE_SCATTER
    ? size / 2
    : renderingType === RENDERING_TYPE_LINE ||
        renderingType === RENDERING_TYPE_LINE_CENTER
      ? lineWidth / 2
      : 0
}

/**
 * The px a row's values stand in from each of its ends, so a mark of
 * `radiusPx` at either end of the axis draws whole. At most a quarter of the
 * row, which leaves short rows their shape.
 */
export function valueInsetPx(radiusPx: number, rowHeight: number) {
  return Math.min(radiusPx, rowHeight / 4)
}

export function isScatterMode(renderingType: WiggleRendering) {
  return renderingType === 'scatter'
}

// Both line renderings — the stepped bar-tops and the interpolated
// point-to-point one — the ones `encoding.strokeWidth` applies to.
export function isLineMode(renderingType: WiggleRendering) {
  return renderingType === 'line' || renderingType === 'linecenter'
}

const renderingTypeMap: Record<WiggleRendering, WiggleRenderingType> = {
  xyplot: RENDERING_TYPE_XYPLOT,
  density: RENDERING_TYPE_DENSITY,
  line: RENDERING_TYPE_LINE,
  linecenter: RENDERING_TYPE_LINE_CENTER,
  scatter: RENDERING_TYPE_SCATTER,
}

export function renderingTypeToInt(type: WiggleRendering) {
  return renderingTypeMap[type]
}

// Everything in a wiggle-family render state except the canvas box comes off
// the model, so a display supplies only what genuinely differs: one plot box
// insets by the scalebar label gutter and draws one row, a stack of rows goes
// edge-to-edge over the full height.
export interface WiggleRenderStateModel {
  domain: [number, number] | undefined
  scaleType: ScaleType
  symlogConstant: number
  renderingType: WiggleRendering
  size: number
  lineWidth: number
  origin: number
  wiggleColor: ResolvedWiggleColor
}

// Always defined: until autoscale resolves a domain, resolveRenderState
// substitutes a [0,1] stub so an uncovered region still renders (clears the
// canvas, flips canvasDrawn, instead of spinning forever). "Still loading" is
// expressed separately by the boolean `renderBlocks` returns.
export function makeWiggleRenderState(
  self: WiggleRenderStateModel,
  {
    width,
    height,
    numRows,
  }: { width: number; height: number; numRows: number },
): WiggleGPURenderState {
  return resolveRenderState(self.domain, domainY => ({
    domainY,
    scaleType: scaleTypeCode(self.scaleType),
    symlogConstant: resolveSymlogConstant(
      domainY[0],
      domainY[1],
      self.symlogConstant,
    ),
    renderingType: renderingTypeToInt(self.renderingType),
    canvasWidth: width,
    canvasHeight: height,
    numRows,
    diameterPx: self.size,
    lineWidth: self.lineWidth,
    origin: self.origin,
    cuts: self.wiggleColor.cuts,
    innerColors: self.wiggleColor.innerColors.map(c =>
      cssColorToNormalizedRgb(c),
    ),
    rampLut: self.wiggleColor.rampLut,
    rampMid: self.wiggleColor.rampMid,
    rowFade: self.wiggleColor.rowFade,
  }))
}
