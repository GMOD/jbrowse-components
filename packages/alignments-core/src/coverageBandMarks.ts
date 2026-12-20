import {
  CANVAS_SEAM_PX,
  bpAtPxExact,
  makeBpMapper,
} from '@jbrowse/render-core/canvas2dUtils'
import {
  COVERAGE_BAR_PASS,
  COVERAGE_CLIP_PASS,
  COVERAGE_INTERBASE_PASS,
  COVERAGE_MOD_PASS,
  COVERAGE_SNP_PASS,
  orderCoverageBandLayers,
  writeCoverageBandUniforms,
} from '@jbrowse/render-core/coverageBand'
import { defineMark, pointMark, withPassId } from '@jbrowse/render-core/marks'
import { abgrToCssRgba } from '@jbrowse/render-core/marks/colorFill'
import {
  inkOnRect,
  nearestInk,
  shapeHitNearest,
} from '@jbrowse/render-core/marks/hit'
import { GLYPH_TRIANGLE } from '@jbrowse/render-core/shaders/pointMarkConsts'
import { YSCALEBAR_LABEL_OFFSET } from '@jbrowse/wiggle-core/constants'
import {
  SCALE_TYPE_LINEAR,
  makeScoreNormalizer,
} from '@jbrowse/wiggle-core/normalize'

import { interbaseBarHeightPx, interbaseFullScale } from './coverageBandBox.ts'
import {
  interbaseBarLeftPx,
  interbaseEdgePx,
} from './interbaseEdge.generated.ts'
import { readInterbaseSegments, recordsWithin } from './interbaseSegments.ts'
import {
  INDICATOR_TRIANGLE_H,
  INDICATOR_TRIANGLE_HW,
} from './labelConstants.ts'
import {
  drawCoverageBins,
  drawCoverageClipStrips,
  drawInterbaseSegments,
  drawModCovSegments,
  drawSnpSegments,
} from './rendererUtils.ts'

import type { BlockClipResult } from '@jbrowse/render-core/blockClipUtils'
import type {
  CoverageBandBuffers,
  CoverageBandColors,
  CoverageBandModBuffer,
} from '@jbrowse/render-core/coverageBand'
import type {
  Mark,
  MarkBand,
  MarkContext2D,
  MarkFrame,
  MarkHit,
  MarkShape,
  MarkThreshold,
  PointChannels,
  PointParams,
} from '@jbrowse/render-core/marks'
import type {
  BpRegionBounds,
  RenderBlock,
} from '@jbrowse/render-core/renderBlock'
import type { ScaleTypeCode } from '@jbrowse/render-core/scoreScale'

/**
 * What a region carries for the band: the worker-packed buffers and the peaks
 * that un-bake their fractions. The alignments worker's `PileupDataResult` and
 * MAF's `MafCoverageRegion` both satisfy it.
 */
export interface CoverageBandRegion extends CoverageBandBuffers {
  /** The region's own peak depth, which its buffers' `relDepth` is a fraction of. */
  coverageMaxDepth: number
  /** Each depth record's width in bp. */
  coverageBinSize: number
  /** The peak interbase count the histogram's stack fractions were baked against. */
  interbaseMaxCount: number
}

/**
 * The display's half of the band: where it sits, the depth axis it is read on,
 * and its palette. Both backends draw against exactly this, and the hit test
 * reads its first four fields.
 *
 * The depth domain is the display's autoscale; `domainMax` is undefined while
 * that settles, which draws no depth-scaled layer rather than bars of arbitrary
 * height. `colors` are packed ABGR — the display resolves its palette once, and
 * the painters convert per block, so the two backends cannot be handed two
 * palettes.
 */
/**
 * The band's indicator mark color for a normalized RGB base color: on a dark
 * track background, where the saturated insertion and clip colors wash out,
 * mixed 45% toward white; in light mode the base color itself. One helper so
 * the MAF and alignments bands cannot drift apart.
 */
export function indicatorColor(
  [r, g, b]: readonly [number, number, number],
  mode: 'light' | 'dark',
): [number, number, number] {
  const amt = mode === 'dark' ? 0.45 : 0
  return [r + (1 - r) * amt, g + (1 - g) * amt, b + (1 - b) * amt]
}

export interface CoverageBandState {
  /** The band's height and its top edge on the canvas, CSS px. */
  height: number
  top: number
  domainMin: number
  domainMax: number | undefined
  scaleType: ScaleTypeCode
  symlogConstant: number
  /** SNP slices under this allele fraction are not drawn. */
  minAlleleFraction: number
  /** Whether the SNP slices draw at all; off, every depth bar is plain. */
  showAlleles: boolean
  /** Whether the interbase bars and their indicator triangles draw at all. */
  showInterbase: boolean
  colors: CoverageBandColors
}

export type CoverageBandParams = CoverageBandState &
  Pick<CoverageBandRegion, 'coverageBinSize' | 'interbaseMaxCount'> & {
    regionMaxDepth: number
  }

function bandParams(
  state: CoverageBandState,
  region: CoverageBandRegion,
): CoverageBandParams {
  return {
    ...state,
    regionMaxDepth: region.coverageMaxDepth,
    coverageBinSize: region.coverageBinSize,
    interbaseMaxCount: region.interbaseMaxCount,
  }
}

function writeBandUniforms(
  scratch: ArrayBuffer,
  clip: BlockClipResult,
  block: RenderBlock,
  frame: MarkFrame,
  p: CoverageBandParams,
) {
  writeCoverageBandUniforms(scratch, {
    // the low bp and a POSITIVE length: the band passes flip via `reversed`
    bpHi: clip.bpStartHi,
    bpLo: clip.bpStartLo,
    bpLen: clip.clippedLengthBp,
    // CSS px: the band's 1-px floors are CSS px
    canvasW: clip.scissorW,
    canvasH: frame.canvasHeight,
    reversed: block.reversed,
    covHeight: p.height,
    // The scalebar-label inset the axis gutter reserves at both ends, which is
    // also what `coverageLayout` measures every painter from.
    covYOffset: YSCALEBAR_LABEL_OFFSET,
    covTop: p.top,
    regionMaxDepth: p.regionMaxDepth,
    domainMin: p.domainMin,
    domainMax: p.domainMax,
    scaleType: p.scaleType,
    symlogConstant: p.symlogConstant,
    binSize: p.coverageBinSize,
    interbaseHeight: interbaseBarHeightPx(
      p.height,
      p.interbaseMaxCount,
      p.domainMax,
    ),
    minAlleleFraction: p.minAlleleFraction,
    colors: p.colors,
  })
}

type Placed = CoverageBandParams & { domainMax: number }

/**
 * Whether the display's autoscale has settled, as the narrowing every
 * depth-scaled layer needs: `domainMax` is the divisor its normalizer is built
 * from, so a layer that draws before it resolves would draw bars of arbitrary
 * height.
 */
const hasDomain = (p: CoverageBandParams): p is Placed =>
  p.domainMax !== undefined

const onDepthAxis = (p: CoverageBandParams) => (hasDomain(p) ? p : undefined)

/**
 * One band layer on the depth axis: render-core's pass, the shared uniform
 * write, and an alignments-core painter placed the way the shader places it —
 * anchored at the band's top, translated down to it on a stacked canvas. `hit`
 * measures the layer's records against a cursor under the same gate the
 * painter draws under.
 *
 * `placed` is that gate, and it hands back the params the layer draws from
 * rather than a boolean, so neither the painter nor the hit test asserts a
 * field the gate did not establish.
 */
function layerShape<TChannels, TDraw extends CoverageBandParams>(
  pass: MarkShape<TChannels, CoverageBandParams>['pass'],
  placed: (p: CoverageBandParams) => TDraw | undefined,
  paint: (
    ctx: MarkContext2D,
    channels: TChannels,
    bpToX: (bp: number) => number,
    viewWidth: number,
    p: TDraw,
  ) => void,
  hit?: (
    channels: TChannels,
    bpToX: (bp: number) => number,
    p: TDraw,
    xPx: number,
    yPx: number,
    candidates: Iterable<number>,
    maxDistSq: number,
  ) => MarkHit | undefined,
): MarkShape<TChannels, CoverageBandParams> {
  return {
    id: pass.id,
    pass,
    writeUniforms: writeBandUniforms,
    paintsBlock: (_block, _frame, p) => placed(p) !== undefined,
    paintBlock(ctx, channels, block, frame, p) {
      const d = placed(p)
      if (d) {
        const bpToX = makeBpMapper(block)
        const viewWidth = Math.min(block.screenEndPx, frame.canvasWidth)
        if (p.top === 0) {
          paint(ctx, channels, bpToX, viewWidth, d)
        } else {
          ctx.save()
          ctx.translate(0, p.top)
          try {
            paint(ctx, channels, bpToX, viewWidth, d)
          } finally {
            ctx.restore()
          }
        }
      }
    },
    hitNearest: hit
      ? (channels, block, _frame, p, xPx, yPx, candidates, maxDistSq) => {
          const d = placed(p)
          return d
            ? hit(
                channels,
                makeBpMapper(block),
                d,
                xPx,
                yPx,
                candidates,
                maxDistSq,
              )
            : undefined
        }
      : undefined,
  }
}

const normalizer = (p: Placed) =>
  makeScoreNormalizer(p.domainMin, p.domainMax, p.scaleType, p.symlogConstant)

const interbaseColors = (c: CoverageBandColors) => ({
  insertion: abgrToCssRgba(c.insertionIndicator),
  softclip: abgrToCssRgba(c.softclipIndicator),
  hardclip: abgrToCssRgba(c.hardclipIndicator),
})

export const coverageBarShape = layerShape(
  COVERAGE_BAR_PASS,
  onDepthAxis,
  (ctx, c, bpToX, viewWidth, p) => {
    drawCoverageBins(
      ctx,
      c.coveragePackedBuffer,
      normalizer(p),
      p.regionMaxDepth,
      p.height,
      abgrToCssRgba(p.colors.coverage),
      bpToX,
      viewWidth,
      p.coverageBinSize,
      CANVAS_SEAM_PX,
    )
  },
)

export const coverageClipShape = layerShape(
  COVERAGE_CLIP_PASS,
  onDepthAxis,
  (ctx, c, bpToX, viewWidth, p) => {
    drawCoverageClipStrips(
      ctx,
      c.coveragePackedBuffer,
      p,
      p.height,
      bpToX,
      viewWidth,
      p.coverageBinSize,
      CANVAS_SEAM_PX,
    )
  },
)

export const coverageSnpShape = layerShape(
  COVERAGE_SNP_PASS,
  p => (p.showAlleles && hasDomain(p) ? p : undefined),
  (ctx, c, bpToX, viewWidth, p) => {
    const { colors } = p
    drawSnpSegments(
      ctx,
      c.snpPackedBuffer,
      normalizer(p),
      p.regionMaxDepth,
      p.height,
      {
        baseA: abgrToCssRgba(colors.baseA),
        baseC: abgrToCssRgba(colors.baseC),
        baseG: abgrToCssRgba(colors.baseG),
        baseT: abgrToCssRgba(colors.baseT),
        baseN: abgrToCssRgba(colors.baseN),
      },
      bpToX,
      viewWidth,
      p.minAlleleFraction,
    )
  },
)

export const coverageModShape = layerShape(
  COVERAGE_MOD_PASS,
  onDepthAxis,
  (ctx, c, bpToX, viewWidth, p) => {
    drawModCovSegments(
      ctx,
      c.modCovPackedBuffer,
      normalizer(p),
      p.regionMaxDepth,
      p.height,
      bpToX,
      viewWidth,
    )
  },
)

/**
 * The interbase histogram: 1 px bars hanging from the indicator triangles'
 * tip row, each position a stack of up to three typed segments. Both the
 * painter and the hit read the bar's edges through `interbaseEdgePx` and
 * `interbaseBarLeftPx`, the shader's own snaps, so the hit rectangle is the
 * painted one.
 * A stack of more events than the depth axis tops out at stops at the
 * half-band on both backends, and here too.
 */
export const coverageInterbaseShape = layerShape(
  COVERAGE_INTERBASE_PASS,
  p => (p.showInterbase && hasDomain(p) ? p : undefined),
  (ctx, c, bpToX, viewWidth, p) => {
    drawInterbaseSegments(
      ctx,
      c.interbasePackedBuffer,
      p.interbaseMaxCount,
      interbaseColors(p.colors),
      bpToX,
      viewWidth,
      p.height,
      p.domainMax,
    )
  },
  (c, bpToX, p, xPx, yPx, candidates, maxDistSq) => {
    const barHeight = interbaseBarHeightPx(
      p.height,
      p.interbaseMaxCount,
      p.domainMax,
    )
    const segments =
      barHeight === 0
        ? undefined
        : readInterbaseSegments(c.interbasePackedBuffer)
    const fullScale = interbaseFullScale(p.height)
    return (
      segments &&
      nearestInk(candidates, maxDistSq, i => {
        const left = interbaseBarLeftPx(bpToX(segments.position(i)))
        const top = interbaseEdgePx(
          segments.stackStart(i),
          barHeight,
          fullScale,
        )
        const bottom = interbaseEdgePx(
          segments.stackEnd(i),
          barHeight,
          fullScale,
        )
        return inkOnRect(xPx, yPx, left, p.top + top, 1, bottom - top)
      })
    )
  },
)

const indicatorFeeds = new WeakMap<Uint32Array, PointChannels>()

/**
 * The indicator triangles as render-core's point mark reads them: a triangle at
 * each position's bp boundary, colored by its type code. One object per
 * region's arrays, since the Canvas2D painter memoizes its color bake on it.
 */
function indicatorChannels(region: CoverageBandRegion): PointChannels {
  const { indicatorPositions: x, indicatorTypes } = region
  let feed = indicatorFeeds.get(x)
  if (feed?.colorValue !== indicatorTypes) {
    feed = {
      x,
      x2: x,
      glyph: GLYPH_TRIANGLE,
      colorValue: indicatorTypes,
      count: x.length,
    }
    indicatorFeeds.set(x, feed)
  }
  return feed
}

const indicatorColorScales = new WeakMap<CoverageBandColors, MarkThreshold>()

// The type codes 1, 2 and 3 cut into the three interbase colors.
function indicatorColorScale(colors: CoverageBandColors) {
  let scale = indicatorColorScales.get(colors)
  if (!scale) {
    scale = {
      cuts: [1.5, 2.5],
      colors: Uint32Array.of(
        colors.insertionIndicator,
        colors.softclipIndicator,
        colors.hardclipIndicator,
      ),
    }
    indicatorColorScales.set(colors, scale)
  }
  return scale
}

/**
 * A 7x4.5 px triangle hanging from the band's top edge: a value of 0 on a
 * reversed scale sits at the top, inset by half the triangle. Fixed-size, so
 * it draws before the depth domain resolves.
 */
function indicatorParams(
  band: Pick<CoverageBandState, 'height' | 'top' | 'colors'>,
): PointParams {
  return {
    domain: [0, 1],
    reverse: true,
    rowHeight: band.height,
    rowOffsetPx: band.top,
    insetPx: INDICATOR_TRIANGLE_H / 2,
    diameterPx: 2 * INDICATOR_TRIANGLE_HW,
    triangleHeightPx: INDICATOR_TRIANGLE_H,
    colorScale: indicatorColorScale(band.colors),
  }
}

// A triangle answers as its box, the ink `glyphBox` measures, rather than by
// the nearest centre the point shape's own hit test picks out of a scatter.
const INDICATOR_SHAPE = {
  ...withPassId(pointMark, 'indicator'),
  hitNearest: undefined,
}

const hitIndicator = shapeHitNearest(INDICATOR_SHAPE)!

/** A hovered interbase bar or indicator triangle. `type` is 1 insertion, 2 softclip, 3 hardclip. */
export interface CoverageBandHit {
  layer: 'interbase' | 'indicator'
  position: number
  type: number
}

// Horizontal slack so the 1 px bars are practical to hover, as a pixel budget:
// the marks are fixed-size on screen, so a bp tolerance would mean something
// different at every zoom. The triangles get their own half-width.
const BAR_HIT_SLACK_PX = 3

const NO_FRAME: MarkFrame = { canvasWidth: 0, canvasHeight: 0 }

const NO_COLORS: CoverageBandColors = {
  coverage: 0,
  baseA: 0,
  baseC: 0,
  baseG: 0,
  baseT: 0,
  baseN: 0,
  insertionIndicator: 0,
  softclipIndicator: 0,
  hardclipIndicator: 0,
}

function range(lo: number, hi: number) {
  const out: number[] = []
  for (let i = lo; i < hi; i++) {
    out.push(i)
  }
  return out
}

/**
 * The interbase mark under a canvas point, triangles before bars, or undefined
 * for the depth area and the rest of the canvas. The candidates are the
 * records within each mark's pixel slack of the cursor's bp, found by binary
 * search in the packed buffers; the shapes measure the ink.
 *
 * The depth bin under the cursor is a different question — a bp, not ink —
 * and `coverageBinAt` answers it.
 */
export function hitCoverageBand(
  region: CoverageBandRegion,
  band: Pick<
    CoverageBandState,
    'height' | 'top' | 'domainMax' | 'showInterbase'
  >,
  bounds: BpRegionBounds,
  xPx: number,
  yPx: number,
): CoverageBandHit | undefined {
  if (
    band.height <= 0 ||
    !band.showInterbase ||
    yPx < band.top ||
    yPx >= band.top + band.height
  ) {
    return undefined
  }
  const p: CoverageBandParams = {
    ...band,
    domainMin: 0,
    scaleType: SCALE_TYPE_LINEAR,
    symlogConstant: 1,
    minAlleleFraction: 0,
    showAlleles: false,
    colors: NO_COLORS,
    regionMaxDepth: region.coverageMaxDepth,
    coverageBinSize: region.coverageBinSize,
    interbaseMaxCount: region.interbaseMaxCount,
  }
  // the shapes read the block's bounds and nothing else of it
  const block: RenderBlock = {
    displayedRegionIndex: 0,
    ...bounds,
    reversed: bounds.reversed ?? false,
  }
  const bpPerPx =
    (block.end - block.start) / (block.screenEndPx - block.screenStartPx)
  const gpos = bpAtPxExact(xPx, block)

  const { indicatorPositions, indicatorTypes } = region
  const near = recordsWithin(
    {
      count: indicatorPositions.length,
      position: i => indicatorPositions[i]!,
    },
    gpos,
    bpPerPx * INDICATOR_TRIANGLE_HW,
  )
  const triangle = hitIndicator(
    indicatorChannels(region),
    block,
    NO_FRAME,
    indicatorParams(p),
    xPx,
    yPx,
    range(...near),
    Number.MIN_VALUE,
  )
  if (triangle) {
    return {
      layer: 'indicator',
      position: indicatorPositions[triangle.index]!,
      type: indicatorTypes[triangle.index] || 1,
    }
  }

  const segments = readInterbaseSegments(region.interbasePackedBuffer)
  const bar = coverageInterbaseShape.hitNearest!(
    region,
    block,
    NO_FRAME,
    p,
    xPx,
    yPx,
    range(...recordsWithin(segments, gpos, bpPerPx * BAR_HIT_SLACK_PX)),
    BAR_HIT_SLACK_PX ** 2,
  )
  return bar
    ? {
        layer: 'interbase',
        position: segments.position(bar.index),
        type: segments.colorType(bar.index) || 1,
      }
    : undefined
}

interface CoverageBandSpec<TRegion, TState extends MarkFrame, TBuffers> {
  channels: (region: TRegion) => TBuffers
  state: (state: TState) => CoverageBandState
  band?: (state: TState) => MarkBand
}

/**
 * The coverage band as a mark list in `COVERAGE_BAND_LAYER_ORDER`: the depth
 * bars, the SNP slices stacked inside them, the modification slices on those
 * for the one producer that packs them, the interbase histogram hanging from
 * the band top and its indicator triangles above that.
 *
 * Two displays draw exactly this band off the same worker-packed buffers, and
 * each used to state it twice — a pass table and a painter table, in an order
 * each backend restated. A display now writes which of its region's fields are
 * the band's and which of its state's values are, and both backends walk the
 * list.
 */
export function coverageBandMarks<TRegion, TState extends MarkFrame>(
  spec: CoverageBandSpec<
    TRegion,
    TState,
    CoverageBandRegion & CoverageBandModBuffer
  > & { modCov: true },
): Mark<TRegion, TState>[]
export function coverageBandMarks<TRegion, TState extends MarkFrame>(
  spec: CoverageBandSpec<TRegion, TState, CoverageBandRegion> & {
    modCov?: false
  },
): Mark<TRegion, TState>[]
export function coverageBandMarks<TRegion, TState extends MarkFrame>(
  spec: CoverageBandSpec<
    TRegion,
    TState,
    CoverageBandRegion & Partial<CoverageBandModBuffer>
  > & { modCov?: boolean },
): Mark<TRegion, TState>[] {
  const { channels, state, band } = spec
  const params = (s: TState, r: TRegion) => bandParams(state(s), channels(r))
  const coverage = defineMark({
    shape: coverageBarShape,
    channels,
    params,
    band,
  })
  return orderCoverageBandLayers<Mark<TRegion, TState>>({
    coverage,
    snpCov: defineMark({ shape: coverageSnpShape, channels, params, band }),
    modCov: spec.modCov
      ? defineMark({
          shape: coverageModShape,
          channels: channels as (region: TRegion) => CoverageBandModBuffer,
          params,
          band,
        })
      : undefined,
    interbase: defineMark({
      shape: coverageInterbaseShape,
      channels,
      params,
      band,
    }),
    indicator: defineMark({
      shape: INDICATOR_SHAPE,
      channels: r => indicatorChannels(channels(r)),
      params: s => indicatorParams(state(s)),
      band,
      enabled: s => state(s).showInterbase,
    }),
    clipStrip: defineMark({
      shape: coverageClipShape,
      channels,
      params,
      band,
      bufferOf: coverage,
    }),
  })
}
