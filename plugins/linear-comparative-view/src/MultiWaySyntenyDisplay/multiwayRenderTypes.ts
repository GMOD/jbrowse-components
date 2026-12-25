import { DEFAULT_OVERDRAW_PX } from '../LinearSyntenyView/consts.ts'

import type {
  SyntenyRenderState,
  SyntenyTrackRenderParams,
} from '../LinearSyntenyDisplay/syntenyRenderingBackendTypes.ts'
import type { SyntenyOutlineChannels } from '../LinearSyntenyDisplay/syntenyRibbonMarks.ts'
import type { SyntenyInstanceData } from '../LinearSyntenyRPC/buildSyntenyGeometry.ts'
import type { PaintedFill } from './geneColor.ts'
import type { Feature } from '@jbrowse/core/util'
import type { RegionRenderData } from '@jbrowse/plugin-features'
import type { MarkRegionData } from '@jbrowse/plugin-marks'
import type {
  MarkColorScale,
  MarkValueScaleType,
} from '@jbrowse/render-core/marks'
import type { PerRegionRenderingBackend } from '@jbrowse/render-core/perRegionRenderingBackend'
import type { FrameDimensions } from '@jbrowse/render-core/renderingBackendBase'

/**
 * Glyph positions sit this far up in render-origin px, which fits the passes'
 * unsigned coordinate.
 */
export const PX_ORIGIN = 1 << 20

/** where a glyph sits on its own lane's genome */
export interface LaneLocus {
  refName: string
  start: number
  end: number
  name: string
}

/** a stretch of one lane's genome, named by the lane's assembly */
export interface LaneEnd extends LaneLocus {
  assemblyName: string
}

export interface GlyphHit {
  x1: number
  x2: number
  y1: number
  y2: number
  /** the label of the lane it draws on */
  lane: string
  feature: Feature
  groupKey?: string
  label: string
  fill?: PaintedFill
  locus: LaneLocus
}

export interface LaneGlyphData extends RegionRenderData {
  hits: GlyphHit[]
}

/** keys that outlive a rebuild of the targets */
export interface RibbonRef {
  groupKey?: string
  linkId?: string
}

export interface RibbonTarget extends RibbonRef {
  feature: Feature
  label: string
}

export type MultiWayCell =
  | { kind: 'ribbons'; data: SyntenyInstanceData }
  | ({ kind: 'outline' } & SyntenyOutlineChannels)
  | { kind: 'glyphs'; data: LaneGlyphData }
  | { kind: 'laneTrack'; data: MarkRegionData }

export interface RibbonLayer {
  kind: 'ribbons'
  key: string
  yTop: number
  height: number
  curves: boolean
  rows: readonly [number, number]
}

export interface GlyphLayer {
  kind: 'glyphs'
  key: string
  /** undefined for the bands, which stay put as the view moves */
  row?: number
  /** the stack px the layer draws between; undefined draws down the whole stack */
  ySpan?: readonly [number, number]
}

/** packed px `x` lands at `scale * x + offset`; a mirror is a negative scale */
export interface LaneMap {
  scale: number
  offset: number
}

const IDENTITY_LANE_MAP: LaneMap = { scale: 1, offset: 0 }

export interface OutlineLayer {
  kind: 'outline'
  key: string
  ribbon: RibbonLayer
}

/**
 * One piece of one lane's strip for one lane track entry; `px` holds the
 * piece's ends in stack px, before the lane's screen map.
 */
export interface LaneTrackLayer {
  kind: 'laneTrack'
  key: string
  row: number
  top: number
  height: number
  entry: number
  start: number
  end: number
  px: readonly [number, number]
}

/** What one lane track entry's marks draw under in every lane. */
export interface LaneTrackScaleState {
  domainY: [number, number]
  scaleTypeY: MarkValueScaleType
  symlogConstantY: number
  origin: number
  /** the rows a rect stacks in, the most any lane packs */
  rowCount: number
  valueInsetPx: number
}

/**
 * The lane tracks' marks' render state: one scale per entry, and per flat
 * mark index what the mark display reads per mark.
 */
export interface LaneTracksState {
  scales: readonly LaneTrackScaleState[]
  colorScales: (MarkColorScale | undefined)[]
  colorsFromY: boolean[]
  markSizes: number[]
  rowProportions: number[]
}

export const NO_LANE_TRACKS: LaneTracksState = {
  scales: [],
  colorScales: [],
  colorsFromY: [],
  markSizes: [],
  rowProportions: [],
}

export type MultiWayLayer =
  | RibbonLayer
  | GlyphLayer
  | OutlineLayer
  | LaneTrackLayer

export interface MultiWayRenderState extends FrameDimensions {
  /** stack px to screen px: the zoom and pan since the stack was laid out */
  viewMap: LaneMap
  /** the vertical twin of `viewMap.offset`; every layer subtracts it */
  scrollTopPx: number
  hoveredFeatureId: number
  clickedFeatureId: number
  /**
   * by lane row, a lane's motion and slide in stack px, under `viewMap`; an
   * absent row is settled
   */
  laneMaps: ReadonlyMap<number, LaneMap>
  /** `bandGroundColor()`, so a gutter matches the lane above */
  groundColor: string
  /** back to front, since the order is also the block order */
  layers: ReadonlyMap<number, MultiWayLayer>
  laneTracks: LaneTracksState
}

export type MultiWayRenderingBackend = PerRegionRenderingBackend<
  MultiWayCell,
  MultiWayRenderState
>

/** the stack px a layer draws between; undefined draws down the whole stack */
export function layerYSpan(layer: MultiWayLayer) {
  const ribbon = layer.kind === 'outline' ? layer.ribbon : layer
  return ribbon.kind === 'ribbons'
    ? ([ribbon.yTop, ribbon.yTop + ribbon.height] as const)
    : ribbon.kind === 'laneTrack'
      ? ([ribbon.top, ribbon.top + ribbon.height] as const)
      : ribbon.ySpan
}

export function laneMapOf(
  state: Pick<MultiWayRenderState, 'laneMaps'>,
  row: number,
) {
  return state.laneMaps.get(row) ?? IDENTITY_LANE_MAP
}

/** where a lane row's packed px lands on screen: `viewMap` after the lane's map */
export function screenMapOf(
  state: Pick<MultiWayRenderState, 'laneMaps' | 'viewMap'>,
  row: number,
): LaneMap {
  const lane = laneMapOf(state, row)
  const view = state.viewMap
  return {
    scale: view.scale * lane.scale,
    offset: view.scale * lane.offset + view.offset,
  }
}

export function drawnPx(map: LaneMap, px: number) {
  return map.scale * px + map.offset
}

export function packedPx(map: LaneMap, px: number) {
  return (px - map.offset) / map.scale
}

export const MULTIWAY_FADE_THIN = true

export function ribbonParams(
  layer: RibbonLayer,
  state: MultiWayRenderState,
): SyntenyTrackRenderParams {
  const top = screenMapOf(state, layer.rows[0])
  const bottom = screenMapOf(state, layer.rows[1])
  return {
    yTop: layer.yTop - state.scrollTopPx,
    height: layer.height,
    alpha: 1,
    fadeThinAlignments: MULTIWAY_FADE_THIN,
    hoveredFeatureId: state.hoveredFeatureId,
    clickedFeatureId: state.clickedFeatureId,
    offsetPx0: -top.offset,
    offsetPx1: -bottom.offset,
    bpPerPx0: 1 / top.scale,
    bpPerPx1: 1 / bottom.scale,
    drawCurves: layer.curves,
  }
}

/** at 0, a flipped lane loses every ribbon crossing the canvas */
export const MULTIWAY_OVERDRAW_PX = DEFAULT_OVERDRAW_PX

/** a numeric key per gutter, topmost last */
export function ribbonPickState(
  state: MultiWayRenderState,
): SyntenyRenderState {
  const perTrack = new Map<number, SyntenyTrackRenderParams>()
  for (const [key, layer] of state.layers) {
    if (layer.kind === 'ribbons') {
      perTrack.set(key, ribbonParams(layer, state))
    }
  }
  return {
    canvasWidth: state.canvasWidth,
    canvasHeight: state.canvasHeight,
    overdrawPx: MULTIWAY_OVERDRAW_PX,
    groundColor: state.groundColor,
    perTrack,
  }
}

/** packed px; a reversed block is a lane drawn mirrored */
export function glyphBlockRange(layer: GlyphLayer, state: MultiWayRenderState) {
  const map =
    layer.row === undefined ? IDENTITY_LANE_MAP : screenMapOf(state, layer.row)
  const reversed = map.scale < 0
  const start =
    PX_ORIGIN + ((reversed ? state.canvasWidth : 0) - map.offset) / map.scale
  return {
    start,
    end: start + state.canvasWidth / Math.abs(map.scale),
    reversed,
  }
}
