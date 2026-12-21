import { featureGlyphMarks } from '@jbrowse/plugin-features'
import { MIN_MARK_WIDTH_PX, buildLensedMarkList } from '@jbrowse/plugin-marks'
import { canvasWideBlock } from '@jbrowse/render-core/renderBlock'
import { MIN_RECT_WIDTH_PX } from '@jbrowse/render-core/shaders/rowRectConsts'

import { syntenyRibbonMarks } from '../LinearSyntenyDisplay/syntenyRibbonMarks.ts'
import { laneTrackBlockSpan } from './laneTracks.ts'
import {
  MULTIWAY_OVERDRAW_PX,
  glyphBlockRange,
  ribbonParams,
  screenMapOf,
} from './multiwayRenderTypes.ts'

import type {
  LaneTrackLayer,
  MultiWayCell,
  MultiWayLayer,
  MultiWayRenderState,
} from './multiwayRenderTypes.ts'
import type {
  MarkEntry,
  MarkLens,
  MarkRenderState,
} from '@jbrowse/plugin-marks'
import type { MarkBand } from '@jbrowse/render-core/marks'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'

function ribbonLayerOf(layer: MultiWayLayer | undefined) {
  return layer?.kind === 'outline'
    ? layer.ribbon
    : layer?.kind === 'ribbons'
      ? layer
      : undefined
}

/** Glyph positions are px, not bp, so a lane's block is `glyphBlockRange`. */
export const MULTIWAY_MARKS = [
  ...syntenyRibbonMarks<MultiWayCell, MultiWayRenderState>({
    ribbons: cell => (cell.kind === 'ribbons' ? cell.data : undefined),
    outline: cell => (cell.kind === 'outline' ? cell : undefined),
    params: (state, cell, block) => {
      const ribbon = ribbonLayerOf(state.layers.get(block.displayedRegionIndex))
      return ribbon && (cell.kind === 'ribbons' || cell.kind === 'outline')
        ? {
            track: ribbonParams(ribbon, state),
            base0: cell.data.base0,
            base1: cell.data.base1,
            overdrawPx: MULTIWAY_OVERDRAW_PX,
            groundColor: state.groundColor,
          }
        : undefined
    },
  }),
  ...featureGlyphMarks<MultiWayCell, MultiWayRenderState>({
    glyphs: cell => (cell.kind === 'glyphs' ? cell.data : undefined),
    params: (state, cell) => ({
      scrollY: state.scrollTopPx,
      outlineColor: cell.kind === 'glyphs' ? (cell.data.outlineColor ?? 0) : 0,
      hideChevrons: true,
    }),
    continuation: false,
  }),
]

function laneTrackLayerOf(state: MultiWayRenderState, block: RenderBlock) {
  const layer = state.layers.get(block.displayedRegionIndex)
  return layer?.kind === 'laneTrack' ? layer : undefined
}

function stripStateOf(
  state: MultiWayRenderState,
  layer: LaneTrackLayer | undefined,
): MarkRenderState {
  const { laneTracks } = state
  const scale = layer && laneTracks.scales[layer.entry]
  return {
    canvasWidth: state.canvasWidth,
    canvasHeight: state.canvasHeight,
    domainY: scale?.domainY ?? [0, 1],
    scaleTypeY: scale?.scaleTypeY ?? 'linear',
    symlogConstantY: scale?.symlogConstantY ?? 1,
    colorScales: laneTracks.colorScales,
    colorsFromY: laneTracks.colorsFromY,
    bpPerPx: 0,
    origin: scale?.origin ?? 0,
    minWidthPx: MIN_MARK_WIDTH_PX,
    rectMinWidthPx: MIN_RECT_WIDTH_PX,
    markSizes: laneTracks.markSizes,
    sizeScales: [],
    linkRegions: [],
    valueInsetPx: scale?.valueInsetPx ?? 0,
    rowHeight: layer ? layer.height / (scale?.rowCount ?? 1) : 0,
    rowProportions: laneTracks.rowProportions,
    scrollTop: state.scrollTopPx - (layer?.top ?? 0),
  }
}

interface Strip {
  inputs: MultiWayRenderState
  state: MarkRenderState
  band: MarkBand
}

const strips = new WeakMap<LaneTrackLayer, Strip>()

// One strip's render state and band, kept while the scroll, the canvas and
// the scales hold, so a frame allocates neither per block.
function stripOf(state: MultiWayRenderState, layer: LaneTrackLayer) {
  const held = strips.get(layer)
  const inputs = held?.inputs
  if (
    held &&
    inputs?.scrollTopPx === state.scrollTopPx &&
    inputs.canvasWidth === state.canvasWidth &&
    inputs.canvasHeight === state.canvasHeight &&
    inputs.laneTracks === state.laneTracks
  ) {
    return held
  }
  const strip: Strip = {
    inputs: state,
    state: stripStateOf(state, layer),
    band: { top: layer.top - state.scrollTopPx, height: layer.height },
  }
  strips.set(layer, strip)
  return strip
}

/**
 * The render state a lane strip's marks draw under: its entry's scale, its
 * rows splitting the strip, placed at the strip's top.
 */
export function laneStripState(state: MultiWayRenderState, block: RenderBlock) {
  const layer = laneTrackLayerOf(state, block)
  return layer ? stripOf(state, layer).state : stripStateOf(state, undefined)
}

const LANE_MARK_LENS: MarkLens<MultiWayCell, MultiWayRenderState> = {
  data: cell => (cell.kind === 'laneTrack' ? cell.data : undefined),
  state: (state, _cell, block) => laneStripState(state, block),
  colorScales: state => state.laneTracks.colorScales,
}

/**
 * The stack's marks and the lane tracks' after them, one per lane track mark
 * indexed flat across the entries. A link spans the view, which a lane strip
 * has no frame for, so none is drawn.
 */
export function multiwayMarkList(entries: readonly MarkEntry[]) {
  return [
    ...MULTIWAY_MARKS,
    ...buildLensedMarkList(entries, LANE_MARK_LENS).filter(m => !m.spansView),
  ]
}

export type MultiWayMark = ReturnType<typeof multiwayMarkList>[number]

/** A lane strip's block draws inside the strip, whatever its marks reach. */
export function multiwayBlockBand(
  block: RenderBlock,
  state: MultiWayRenderState,
): MarkBand | undefined {
  const layer = laneTrackLayerOf(state, block)
  return layer && stripOf(state, layer).band
}

/** Glyphs read x off the block's range; ribbons read theirs through `panPx`. */
export function multiwayBlock(
  key: number,
  layer: MultiWayLayer,
  state: MultiWayRenderState,
): RenderBlock {
  const { canvasWidth } = state
  if (layer.kind === 'laneTrack') {
    return {
      displayedRegionIndex: key,
      start: layer.start,
      end: layer.end,
      ...laneTrackBlockSpan(layer.px, screenMapOf(state, layer.row)),
    }
  } else if (layer.kind === 'glyphs') {
    return {
      displayedRegionIndex: key,
      ...glyphBlockRange(layer, state),
      screenStartPx: 0,
      screenEndPx: canvasWidth,
    }
  } else {
    return canvasWideBlock(key, canvasWidth)
  }
}

/** The lane strip under canvas px `x`, `y`, and the block it draws in. */
export function laneStripAt(state: MultiWayRenderState, x: number, y: number) {
  for (const [key, layer] of state.layers) {
    const top = layer.kind === 'laneTrack' ? layer.top - state.scrollTopPx : 0
    if (layer.kind === 'laneTrack' && y >= top && y < top + layer.height) {
      const block = multiwayBlock(key, layer, state)
      if (x >= block.screenStartPx && x < block.screenEndPx) {
        return { block, layer }
      }
    }
  }
  return undefined
}

// A lane strip scrolled wholly out of the canvas has no block to clip.
function onCanvas(layer: MultiWayLayer, state: MultiWayRenderState) {
  const top = layer.kind === 'laneTrack' ? layer.top - state.scrollTopPx : 0
  return (
    layer.kind !== 'laneTrack' ||
    (top + layer.height > 0 && top < state.canvasHeight)
  )
}

export function multiwayBlocks(state: MultiWayRenderState) {
  const blocks: RenderBlock[] = []
  for (const [key, layer] of state.layers) {
    if (onCanvas(layer, state)) {
      blocks.push(multiwayBlock(key, layer, state))
    }
  }
  return blocks
}
