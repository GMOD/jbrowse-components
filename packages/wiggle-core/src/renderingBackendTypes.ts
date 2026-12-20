import {
  MAX_WIGGLE_CUTS as GENERATED_MAX_WIGGLE_CUTS,
  MIN_FILL_WIDTH_PX as GENERATED_MIN_FILL_WIDTH_PX,
  NO_PREV_START as GENERATED_NO_PREV_START,
  RAMP_LUT_ROW_FADE as GENERATED_RAMP_LUT_ROW_FADE,
  RENDERING_TYPE_DENSITY as GENERATED_RENDERING_TYPE_DENSITY,
  RENDERING_TYPE_LINE as GENERATED_RENDERING_TYPE_LINE,
  RENDERING_TYPE_LINE_CENTER as GENERATED_RENDERING_TYPE_LINE_CENTER,
  RENDERING_TYPE_SCATTER as GENERATED_RENDERING_TYPE_SCATTER,
  RENDERING_TYPE_XYPLOT as GENERATED_RENDERING_TYPE_XYPLOT,
} from './wiggleRenderModes.generated.ts'

import type { PerRegionRenderingBackend } from '@jbrowse/render-core/perRegionRenderingBackend'
import type { ScaleTypeCode } from '@jbrowse/render-core/scoreScale'

export type WiggleRenderingType = 0 | 1 | 2 | 3 | 4

// The `renderingType` uniform's vocabulary. These are wiggleCommon.slang's own
// numbers, generated in by `pnpm gen:shaders` (adr-051): the Canvas2D path
// branches on them to pick a draw function while the GPU path picks a pass by
// them and wiggleBand.slang branches on them, so a renumbering that reached
// only one side would quietly draw a different plot type on each backend. Declared here rather than in the
// plugin because this is where `WiggleRenderingType` lives, and the annotations
// are what pin each generated value into that union.
export const RENDERING_TYPE_XYPLOT: WiggleRenderingType =
  GENERATED_RENDERING_TYPE_XYPLOT
export const RENDERING_TYPE_DENSITY: WiggleRenderingType =
  GENERATED_RENDERING_TYPE_DENSITY
export const RENDERING_TYPE_LINE: WiggleRenderingType =
  GENERATED_RENDERING_TYPE_LINE
export const RENDERING_TYPE_SCATTER: WiggleRenderingType =
  GENERATED_RENDERING_TYPE_SCATTER
// Point-to-point line: connects the score at each feature's bp midpoint to its
// neighbor's, instead of tracing the stepped bar tops that RENDERING_TYPE_LINE
// draws. Better for sparse/discrete data where the plateaus look wrong.
export const RENDERING_TYPE_LINE_CENTER: WiggleRenderingType =
  GENERATED_RENDERING_TYPE_LINE_CENTER

// `prevStartEnd.x` sentinel meaning "no previous feature", the source start.
// Larger than any genomic coordinate, so it cannot collide with a real start,
// and the shader collapses that quad to nothing. wiggle.slang's, generated in,
// because the encoder writes it and the shader tests for it.
export const NO_PREV_START = GENERATED_NO_PREV_START

// Narrowest an xyplot bar / density column paints, in CSS px, so a bin under a
// pixel wide still shows. wiggle.slang's, generated in, because both backends
// apply it: the shader through `extendToMinWidthX` and Canvas2D through
// `Math.max(WIGGLE_MIN_PX, …)`, which is what re-exports this under that name.
// It was a `1.5` in each, kept together by a comment in each pointing at the
// other.
export const MIN_FILL_WIDTH_PX = GENERATED_MIN_FILL_WIDTH_PX

// The most cuts a threshold color parts a plot at: the shader's uniform
// block holds this many.
export const MAX_WIGGLE_CUTS = GENERATED_MAX_WIGGLE_CUTS

// The `rampLut` uniform's value under which a heatmap fades each instance
// color from white: wiggleCommon.slang's, generated in.
export const RAMP_LUT_ROW_FADE = GENERATED_RAMP_LUT_ROW_FADE

export interface WiggleGPURenderState {
  domainY: [number, number]
  scaleType: ScaleTypeCode
  /**
   * symlog's linear-region width, already resolved from the domain by
   * `resolveSymlogConstant`. Both backends read this one number so the axis,
   * the shader and the Canvas2D fallback agree; unread by the other scales.
   */
  symlogConstant: number
  renderingType: WiggleRenderingType
  canvasWidth: number
  canvasHeight: number
  // Authoritative row count from the model (overlay = 1, else numSources).
  // Drives rowHeight in both backends so it matches getRowHeight/findHit even
  // when a source has no features in the visible region.
  numRows: number
  // A scatter point's diameter in px, `encoding.size`.
  diameterPx: number
  // A line's width in px, `encoding.strokeWidth`.
  lineWidth: number
  // The score xyplot bars grow from, the `origin` config slot.
  origin: number
  // Shortest an xyplot bar may draw, in CSS px. Floors the bar's height away
  // from the origin so a bin whose score sits exactly there still marks its
  // span instead of collapsing to nothing (issue #4279). 0 is the unfloored
  // bar. Read by both backends; the other renderings ignore it.
  minBarHeightPx: number
  // Where the color changes, ascending, the lowest first, and the color of each
  // band between two of them; the lowest and highest bands take each layer's
  // own `negColor` and `color`.
  cuts: number[]
  innerColors: [number, number, number][]
  // The score at the ramp's middle stop; absent runs the ramp straight across
  // the domain.
  rampMid?: number
  // A gradient's color ramp, already resolved to its 256 RGBA entries, or null
  // when the color is not a gradient. Present, every rendering colors through
  // these bytes (the GPU as the pass's texture, Canvas2D/SVG as a fillStyle
  // LUT). The same cached array each read, so the GPU upload memo keys on it.
  rampLut: Uint8Array | null
  // A heatmap over `source`: with no gradient, each cell fades its own color
  // from white at `rampMid` by its score, so a row keeps its hue and
  // lightness carries the score.
  rowFade: boolean
}

export interface SourceRenderData {
  featurePositions: Uint32Array
  featureScores: Float32Array
  numFeatures: number
  color: [number, number, number]
  rowIndex: number
  // The rendering this layer was encoded *for*, stamped by
  // buildSourceRenderData from the same `renderingType` that chose the layers.
  //
  // Load-bearing on the GPU path, where it names both which neighbor-derived
  // instance fields the encoder writes and which pass draws them — one
  // decision, so a buffer can't be drawn by a pass it wasn't encoded for. That
  // pairing used to be implicit: the encoder wrote every field unconditionally
  // and `drawRegion` picked the pass off the render state. The two reach the
  // display through separate autoruns (encode is per-region under
  // installUpload, render is RenderLifecycleMixin's), and the
  // render one is registered first, so a plot-type switch can paint once with
  // the new pass against the old buffer. Harmless while every buffer carried
  // every field; not harmless once the encoder skips the fields the pass in
  // force will never read.
  renderingType: WiggleRenderingType
  // Optional per-instance packed ABGR colors. Used by bicolor xyplot and scatter
  // summary bands, where each band (max/mean/min) is colored by its own value's
  // sign vs the pivot, then tinted. When present it overrides `color` per
  // feature in both backends; `color` stays the single-color fallback (and the
  // legend/first-color source).
  colorsAbgr?: Uint32Array
  // A line plot's color below the pivot; `color` is above.
  negColor?: [number, number, number]
  // The score a step line rises from and falls to where its bins do not abut:
  // the `origin` bars grow from, so the line traces the bars' outline. Both
  // backends read it off the layer; 0 while unset.
  gapScore?: number
  // A line plot's whiskers band, whose `featureScores` are the maxima.
  band?: {
    minScores: Float32Array
  }
}

// Per-region streamed, like canvas/MAF/manhattan. Spelled as the shared
// contract rather than re-declared member-for-member: the hand-written copy had
// drifted to referring the reader to `PerRegionRenderingBackend.renderBlocks`
// for its own method's meaning, and it silently lacked `setErrorHandler`, so
// nothing routed a HAL over-limit allocation to the display's renderError.
export type WiggleRenderingBackend = PerRegionRenderingBackend<
  SourceRenderData[],
  WiggleGPURenderState
>
