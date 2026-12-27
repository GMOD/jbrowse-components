import {
  normalizedRgbToABGR,
  normalizedRgbToCss,
} from '@jbrowse/core/util/colorBits'
import { bpRangeXTuple } from '@jbrowse/render-core/blockClipUtils'
import { backingScale, getDpr } from '@jbrowse/render-core/canvas2dUtils'
import { defineMark } from '@jbrowse/render-core/marks'
import { rampMidNorm } from '@jbrowse/render-core/scoreScale'
import { slangPass } from '@jbrowse/render-core/slangPass'
import {
  RAMP_LUT_ROW_FADE,
  RENDERING_TYPE_DENSITY,
  RENDERING_TYPE_LINE,
  RENDERING_TYPE_LINE_CENTER,
  RENDERING_TYPE_SCATTER,
} from '@jbrowse/wiggle-core'

import * as wiggleShader from './shaders/wiggle.generated.ts'
import * as wiggleBandShader from './shaders/wiggleBand.generated.ts'
import * as wiggleDensityShader from './shaders/wiggleDensity.generated.ts'
import * as wiggleLineShader from './shaders/wiggleLine.generated.ts'
import * as wiggleLineCenterShader from './shaders/wiggleLineCenter.generated.ts'
import * as wiggleScatterShader from './shaders/wiggleScatter.generated.ts'
import {
  getRowHeight,
  getRowTop,
  markRadiusPx,
  valueInsetPx,
} from './wiggleComponentUtils.ts'
import {
  drawDensity,
  drawLine,
  drawLineCenter,
  drawScatter,
  drawMinMaxBand,
  drawXYPlot,
  rampAsBands,
} from './wiggleDrawFunctions.ts'
import {
  packBandInstances,
  packFillInstances,
  packLineCenterInstances,
  packLineInstances,
} from './wiggleInstanceBuffer.ts'

import type { RowDraw } from './wiggleDrawFunctions.ts'
import type { BlockClipResult } from '@jbrowse/render-core/blockClipUtils'
import type { InstancePass } from '@jbrowse/render-core/instancePass'
import type { MarkFrame, MarkShape } from '@jbrowse/render-core/marks'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'
import type { ScaleTypeCode } from '@jbrowse/render-core/scoreScale'
import type {
  SourceRenderData,
  WiggleGPURenderState,
  WiggleRenderingType,
} from '@jbrowse/wiggle-core'

/**
 * Everything but the block geometry that both backends read, taken **off the
 * region's own layers** for `renderingType` and never off the render state.
 * Each record carries only the fields its own rendering reads, so the shape
 * drawing a buffer has to be the rendering it was encoded for or it reads past
 * the end of its instances — and encode and render arrive through separate
 * autoruns, the render one first, so `state` can already name the rendering
 * the user just switched to while this region's buffer is still the previous
 * one. Drawing the previous plot for one frame is the correct stale. Empty
 * layers mean no buffer at all, so `state` is as good an answer as any.
 */
interface WiggleParams {
  renderingType: WiggleRenderingType
  scaleType: ScaleTypeCode
  symlogConstant: number
  domainY: [number, number]
  numRows: number
  diameterPx: number
  lineWidth: number
  origin: number
  cuts: number[]
  innerColors: [number, number, number][]
  rampMid: number | undefined
  // A gradient's table, which every rendering colors through: the GPU samples
  // these bytes as the pass's texture and Canvas2D indexes the same cached
  // array. Never the instance buffer — the score→color mapping moving must not
  // re-upload a byte.
  rampLut: Uint8Array | null
  // A heatmap over `source`: each cell's own color faded from white at
  // `rampMid` by its score.
  rowFade: boolean
}

const isLineFamily = (type: WiggleRenderingType) =>
  type === RENDERING_TYPE_LINE || type === RENDERING_TYPE_LINE_CENTER

function wiggleParams(
  state: WiggleGPURenderState,
  sources: SourceRenderData[],
): WiggleParams {
  const renderingType = sources[0]?.renderingType ?? state.renderingType
  return {
    renderingType,
    scaleType: state.scaleType,
    symlogConstant: state.symlogConstant,
    domainY: state.domainY,
    numRows: state.numRows,
    diameterPx: state.diameterPx,
    lineWidth: state.lineWidth,
    origin: state.origin,
    cuts: state.cuts,
    innerColors: state.innerColors,
    rampMid: state.rampMid,
    rampLut: state.rampLut,
    rowFade: state.rowFade,
  }
}

function insetOf(p: WiggleParams, rowHeight: number) {
  return valueInsetPx(
    markRadiusPx(p.renderingType, {
      size: p.diameterPx,
      lineWidth: p.lineWidth,
    }),
    rowHeight,
  )
}

function writeWiggleUniforms(
  scratch: ArrayBuffer,
  clip: BlockClipResult,
  block: RenderBlock,
  frame: MarkFrame,
  p: WiggleParams,
) {
  const rowHeight = getRowHeight(frame.canvasHeight, p.numRows)
  // Any module's packer serves: the six entry shaders share
  // `wiggleCommon.slang`'s uniform block, so the generated `Uniforms` are one
  // block.
  wiggleShader.writeUniforms(scratch, {
    bpRangeX: bpRangeXTuple(clip, block.reversed),
    canvasHeight: frame.canvasHeight,
    scaleType: p.scaleType,
    symlogConstant: p.symlogConstant,
    renderingType: p.renderingType,
    rowHeight,
    domainYMin: p.domainY[0],
    domainYMax: p.domainY[1],
    // 'zero' uniform — MUST be 0.0, used by hp_to_clip_x for precision
    zero: 0,
    // CSS units, to match canvasHeight. `extendToMinWidthX` divides
    // `MIN_FILL_WIDTH_PX` by it to reach clip space, so a CSS width is what
    // makes the floor a stable 1.5 CSS px across DPRs rather than 1.5 DEVICE
    // px — and `WIGGLE_MIN_PX`, the Canvas2D floor, is that same generated
    // constant. `clip.scissorW`, therefore, and never `clip.pxW`.
    viewportWidth: clip.scissorW,
    diameterPx: p.diameterPx,
    lineWidth: p.lineWidth,
    valueInsetPx: insetOf(p, rowHeight),
    origin: p.origin,
    rampMidNorm: rampMidNorm(
      p.domainY[0],
      p.domainY[1],
      p.scaleType,
      p.rampMid,
      p.symlogConstant,
    ),
    // Screen density, so a fragment measuring a true CSS-px distance can size
    // its ramp to one OUTPUT pixel. `getDpr()` and not `clip.pxH /
    // canvasHeight`: past the backing-store clamp the two differ, and the ramp
    // wants the density of the screen the mark is read on.
    devicePixelRatio: getDpr(),
    rampLut: p.rampLut ? 1 : p.rowFade ? RAMP_LUT_ROW_FADE : 0,
    numCuts: p.cuts.length,
    cuts: [cutQuad(p.cuts, 0), cutQuad(p.cuts, 4)],
    innerColor: [
      innerRgba(p, 0),
      innerRgba(p, 1),
      innerRgba(p, 2),
      innerRgba(p, 3),
      innerRgba(p, 4),
      innerRgba(p, 5),
      innerRgba(p, 6),
    ],
  })
}

function innerRgba(
  p: WiggleParams,
  i: number,
): [number, number, number, number] {
  const [r, g, b] = p.innerColors[i] ?? [0, 0, 0]
  return [r, g, b, 1]
}

function cutQuad(
  cuts: number[],
  from: number,
): [number, number, number, number] {
  return [
    cuts[from] ?? 0,
    cuts[from + 1] ?? 0,
    cuts[from + 2] ?? 0,
    cuts[from + 3] ?? 0,
  ]
}

function cssRgb(source: SourceRenderData) {
  return normalizedRgbToCss(source.color)
}

/**
 * One rendering family: its pass, the shared uniform write, and the painter
 * run once per source row.
 *
 * `draws` is the family gate both backends take, and it is the same decision
 * as the pass: a region whose layers are not this family declines the block
 * rather than drawing another family's painter over them.
 *
 * `getRowHeight`, not a bare divide, so a state with `numRows` 0 draws
 * geometry rather than NaN.
 */
function wiggleShape(
  pass: InstancePass<SourceRenderData[]>,
  draws: (renderingType: WiggleRenderingType) => boolean,
  paint: (row: RowDraw & WiggleParams) => void,
): MarkShape<SourceRenderData[], WiggleParams> {
  return {
    id: pass.id,
    pass,
    writeUniforms: writeWiggleUniforms,
    paintsBlock: (_block, _frame, p) => draws(p.renderingType),
    paintBlock(ctx, sources, block, frame, p) {
      const rowHeight = getRowHeight(frame.canvasHeight, p.numRows)
      const inset = insetOf(p, rowHeight)
      for (const source of sources) {
        paint({
          ...p,
          ctx,
          source,
          block,
          rowHeight: rowHeight - 2 * inset,
          rowTop: getRowTop(source.rowIndex, rowHeight) + inset,
          dpr: frame.pixelRatio ?? backingScale(frame.canvasHeight),
          bandColors: [
            source.negColor ?? source.color,
            ...p.innerColors,
            source.color,
          ].map(rgb => normalizedRgbToABGR(...rgb)),
        })
      }
    },
  }
}

// xyplot, the rendering that owns the narrow five-word record, and the family
// anything unrecognized falls to — the default arm both backends have always
// had.
const fillShape = wiggleShape(
  {
    ...slangPass({ id: 'fill', mod: wiggleShader }),
    pack: packFillInstances,
  },
  type =>
    type !== RENDERING_TYPE_DENSITY &&
    type !== RENDERING_TYPE_SCATTER &&
    type !== RENDERING_TYPE_LINE &&
    type !== RENDERING_TYPE_LINE_CENTER,
  row => {
    drawXYPlot({ ...row, rgb: cssRgb(row.source) })
  },
)

const scatterShape = wiggleShape(
  {
    ...slangPass({ id: 'scatter', mod: wiggleScatterShader }),
    pack: packFillInstances,
  },
  type => type === RENDERING_TYPE_SCATTER,
  row => {
    drawScatter({ ...row, rgb: cssRgb(row.source) })
  },
)

const densityShape = wiggleShape(
  {
    ...slangPass({ id: 'density', mod: wiggleDensityShader }),
    pack: packFillInstances,
  },
  type => type === RENDERING_TYPE_DENSITY,
  row => {
    drawDensity({ ...row, rgb: cssRgb(row.source) })
  },
)

// The GPU draws the band after the lines and composites it behind them.
// MarkContext2D exposes no compositing operator, so on Canvas2D the line marks
// paint band layers, which sort ahead of every line.
const bandShape = wiggleShape(
  {
    ...slangPass({ id: 'band', mod: wiggleBandShader }),
    pack: packBandInstances,
  },
  isLineFamily,
  () => {},
)

// Three square-capped quad segments per feature rather than a line list, whose
// width is hard-locked to 1px on both GPU HALs.
const lineShape = wiggleShape(
  {
    ...slangPass({ id: 'line', mod: wiggleLineShader }),
    pack: packLineInstances,
  },
  type => type === RENDERING_TYPE_LINE,
  row => {
    const banded = rampAsBands(row)
    if (banded.source.band) {
      drawMinMaxBand({ ...banded, interpolated: false })
    } else {
      drawLine(banded)
    }
  },
)

const lineCenterShape = wiggleShape(
  {
    ...slangPass({ id: 'lineCenter', mod: wiggleLineCenterShader }),
    pack: packLineCenterInstances,
  },
  type => type === RENDERING_TYPE_LINE_CENTER,
  row => {
    const banded = rampAsBands(row)
    if (banded.source.band) {
      drawMinMaxBand({ ...banded, interpolated: true })
    } else {
      drawLineCenter(banded)
    }
  },
)

const channels = (sources: SourceRenderData[]) => sources

// Off the render state, per pass: a gradient is one 256×1 texture and a
// uniform flag, and no gradient binds the inert table the backend keeps.
const rampTextures = (state: WiggleGPURenderState) =>
  state.rampLut ? { colorRamp: state.rampLut } : {}

const fill = defineMark({
  shape: fillShape,
  channels,
  params: wiggleParams,
  textures: rampTextures,
})

/**
 * The wiggle family as a mark list: one mark per hand-written shader, and one
 * uniform block behind all six, since every entry shader imports
 * `wiggleCommon.slang`'s.
 *
 * Four instance layouts, so four of the six marks carry the region's buffer
 * and density and scatter borrow the fill record through `bufferOf`
 * (`wiggleCommon.slang` declares the struct all three read). Each packer
 * returns empty for layers that aren't its own, and an empty pack IS the
 * release, so a region holds only the layouts its rendering actually draws.
 * The band draws last, behind the lines already in the target.
 */
export const WIGGLE_MARKS = [
  fill,
  defineMark({
    shape: densityShape,
    channels,
    params: wiggleParams,
    bufferOf: fill,
    textures: rampTextures,
  }),
  defineMark({
    shape: scatterShape,
    channels,
    params: wiggleParams,
    bufferOf: fill,
    textures: rampTextures,
  }),
  defineMark({
    shape: lineShape,
    channels,
    params: wiggleParams,
    textures: rampTextures,
  }),
  defineMark({
    shape: lineCenterShape,
    channels,
    params: wiggleParams,
    textures: rampTextures,
  }),
  defineMark({
    shape: bandShape,
    channels: sources => (sources.some(s => s.band) ? sources : undefined),
    params: wiggleParams,
    textures: rampTextures,
  }),
]
