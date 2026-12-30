import { withHitIndex } from '@jbrowse/core/util/markEncoding'
import { CANVAS_SEAM_PX } from '@jbrowse/render-core/canvas2dUtils'
import {
  barMark,
  defineMark,
  isThreshold,
  lineMarkOf,
  linkMark,
  pointMark,
  ruleMark,
  spanMark,
  withPassId,
} from '@jbrowse/render-core/marks'
import { MIN_RECT_WIDTH_PX } from '@jbrowse/render-core/shaders/rowRectConsts'

import { layerColorScale } from './markColor.ts'
import { MARK_SPECS } from './markSpecs.ts'
import { DEFAULT_LINE_INTERPOLATE } from './markVocabulary.ts'

import type { MarkType } from './configSchema.ts'
import type { HeldColor } from './markColor.ts'
import type { MarkSpec } from './markSpecs.ts'
import type { LineInterpolation } from './markVocabulary.ts'
import type { RowCompareBy } from './rowCompare.ts'
import type { ZoomRange } from '@jbrowse/core/data_adapters/BaseAdapter/zoomRange'
import type {
  CoreGetEncodedLayersArgs,
  EncodedChannels,
  EncodedLayersResult,
  FacetSection,
  HitIndexed,
  LaneName,
  RootedJunction,
} from '@jbrowse/core/util/markEncoding'
import type {
  LinkParams,
  LinkRegion,
  LinkSizeScale,
  Mark,
  MarkColorScale,
  MarkFrame,
  MarkShape,
  MarkValueScaleType,
  RowTable,
} from '@jbrowse/render-core/marks'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'

export type StoredLayer = HitIndexed<EncodedChannels> &
  HeldColor & {
    /**
     * The displayed region each `x2` lies on, resolved on the main thread from
     * the worker's `x2Ref` against the view's regions; `LINK_NO_REGION` for
     * none. Present on a link's layer alone.
     */
    x2Region?: Uint32Array
    /**
     * `x2RefNames` read through the aliases of the block's own assembly,
     * which name a far foot no displayed region holds. Set with `x2Region`.
     */
    x2CanonicalRefNames?: string[]
  }

type ChannelLane = Exclude<LaneName, 'index'> | 'x2Region'

// A bar, rule or bin narrower than a pixel still paints one. A rect floors at
// render-core's MIN_RECT_WIDTH_PX, and wider in a row with room: bars and bins
// abut, so a wider floor would paint each into its neighbour, where a rect is
// a feature with paper beside it.
export const MIN_MARK_WIDTH_PX = 1

// Color is checked apart from these, since either of two lanes carries it.
const MARK_VALUE_LANES = {
  bar: ['y'],
  point: ['y', 'glyph'],
  rule: ['y'],
  line: ['y'],
  rect: ['row'],
  link: ['x2Region'],
} as const satisfies Record<Exclude<MarkType, 'text'>, readonly ChannelLane[]>

// A payload fetched before a mark type change packs nothing rather than a lane of
// zeros.
function hasLanes<L extends ChannelLane>(
  layer: StoredLayer,
  lanes: readonly L[],
): layer is StoredLayer & Required<Pick<StoredLayer, L>> {
  if (layer.color === undefined && layer.colorValue === undefined) {
    return false
  }
  for (const lane of lanes as readonly ChannelLane[]) {
    if (layer[lane] === undefined) {
      return false
    }
  }
  return true
}

function withLanes<L extends ChannelLane>(
  layer: StoredLayer | undefined,
  lanes: readonly L[],
) {
  return layer && hasLanes(layer, lanes) ? layer : undefined
}

/**
 * Whether a layer holds a `y` the display's one value scale folds: an
 * instance, and a finite extreme. The extremes are `Infinity` for a mark that
 * plots no value — a rect, or a link with no y — and for one with nothing in
 * the region. A layer the zoom leaves undrawn folds nowhere whatever it holds,
 * so a caller filters by `drawingMarkIndices` beside this
 * (`statsInView`, `autoClusterReady`).
 */
export function foldsIntoDomain(layer: StoredLayer | undefined) {
  return layer !== undefined && layer.count > 0 && Number.isFinite(layer.yMin)
}

/** One region's payload: `layers[i]` is mark `i`'s channels. */
export interface MarkRegionData {
  layers: StoredLayer[]
  /**
   * The request the layers came back under, which `CoreGetEncodedFeature`
   * takes again to name the feature behind an instance. Absent on a payload no
   * worker fetch produced.
   */
  request?: Omit<CoreGetEncodedLayersArgs, 'byteLimit'>
  /** The sections a facet stacked the layers' rows into. */
  facet?: FacetSection[]
  zoomRange?: ZoomRange
  /** What the adapter said about the region that the plot cannot show. */
  notices?: string[]
  /** What the adapter read off the region's features, under names of its own. */
  facts?: Record<string, unknown>
  /** The `filter` fields no fetched feature carries. */
  unreadFilterFields?: string[]
  /** The fetched features naming another end, by the row an instance's `source` names. */
  rootedJunctions?: RootedJunction[]
}

export interface MarkRenderState extends MarkFrame {
  /** The display's one y scale, which every valued mark is placed through. */
  domainY: [number, number]
  scaleTypeY: MarkValueScaleType
  /** `encoding.y.scale.constant` resolved against `domainY`, as the axis resolves it. */
  symlogConstantY: number
  /** Mark `i`'s color scale, a ramp or a threshold, undefined where its color is neither. */
  colorScales: (MarkColorScale | undefined)[]
  /** Whether mark `i`'s color field is its plotted `y`, which a line's threshold colors along. */
  colorsFromY: boolean[]
  bpPerPx: number
  origin: number
  minWidthPx: number
  /** Mark `i`'s px number: a point's `encoding.size`, a rule's, a line's or a link's `encoding.strokeWidth`. */
  markSizes: number[]
  /** Mark `i`'s size scale, where its `encoding.strokeWidth` names a field. */
  sizeScales: (LinkSizeScale | undefined)[]
  /**
   * The view's displayed regions as a link's feet place through them, empty
   * where no mark is a link.
   */
  linkRegions: readonly LinkRegion[]
  /** The px the y scale stands in from both ends of its band, the axis's own. */
  valueInsetPx: number
  /** The px each row band is drawn in, the display's `effectiveRowHeight`. */
  rowHeight: number
  /** Each mark's fraction of its band, which a rect fills. */
  rowProportions: number[]
  /** The px the rows are scrolled up by, 0 wherever they fit the plot. */
  scrollTop: number
  /** What each `row` key draws on, and which rows leave room; absent, `row` is the band. */
  rowTable?: RowTable
}

/**
 * A `marks` entry's shape bound to a payload through a lens, with the entry it
 * draws: the list skips a text mark, which has no shape, so a mark's position
 * in the list is not its index in `marks` or in a region's `layers`.
 */
export interface LensedMark<R, S extends MarkFrame> extends Mark<R, S> {
  markIndex: number
  /**
   * How the mark answers a hover: its layer's hit index, its rows, every
   * instance, or for a linear line its rows and the segment each instance draws
   * back to the one before it, which may cross a gap no instance's span meets.
   */
  hitBy: MarkSpec['hit'] | 'segments'
}

/** A mark bound to the mark display's own payload and render state. */
export type DisplayMark = LensedMark<MarkRegionData, MarkRenderState>

/**
 * How a host's region payload and render state reach the marks: the payload
 * whose `layers[i]` mark `i` reads, the render state a block draws under, and
 * the color scales a region's ramp is sampled from, which a pass binds before
 * any block. `bpPerPx` gates every mark on one zoom per frame; a host whose
 * regions each have their own zoom leaves it off and gates at cell build.
 */
export interface MarkLens<R, S extends MarkFrame> {
  data: (region: R) => MarkRegionData | undefined
  state: (state: S, region: R, block: RenderBlock) => MarkRenderState
  colorScales: (state: S, region: R) => readonly (MarkColorScale | undefined)[]
  bpPerPx?: (state: S) => number
}

/** The mark display's lens: its payload and render state as they are. */
export const MARK_DISPLAY_LENS: MarkLens<MarkRegionData, MarkRenderState> = {
  data: d => d,
  state: s => s,
  colorScales: s => s.colorScales,
  bpPerPx: s => s.bpPerPx,
}

const NO_REGION: MarkRegionData = { layers: [] }

/** A `marks` entry's type and zoom range in bp per px, 0 for no bound. */
export interface MarkEntry {
  type: MarkType
  minBpPerPx: number
  maxBpPerPx: number
  /** Whether the mark has somewhere to stand: a bar or point naming no `y` draws nowhere. */
  placed: boolean
  /** Whether the mark names a `y` to stand at; a text or link without one stands by its band. */
  valued: boolean
  /** How a link rises, in the link shape's words. */
  linkShape: LinkParams['linkShape']
  /** How far across its base each foot of a link stands, its left edge when absent. */
  bandPosition?: number
  /** How a line joins its values; `step` when absent. */
  interpolate?: LineInterpolation
}

/**
 * A `marks` entry as the text layer places it: the entry, and the two facts
 * the layer reads off the config beyond it. Apart from `MarkEntry` so the mark
 * list, which the GPU backend is keyed on, never depends on a slot only a
 * label reads.
 */
export interface TextMarkEntry extends MarkEntry {
  /**
   * Whether the config writes the mark's color, or leaves it at the mark
   * default. Left at the default, a label prints in the surface's text color.
   */
  ownColor: boolean
}

/**
 * What mark `mark`'s instances over `pos` compare on, by the `row` key each
 * carries: the value a bar stands at, the highest where two in one row cover
 * it; a span's painted color or the number it ramps, the last span drawn
 * there, as the picture and the cluster matrix take it; or 1 where a span
 * covers it at all. A region still holding an earlier color declaration
 * (`heldColor`) answers no color.
 */
export function rowValuesAt(
  region: MarkRegionData,
  mark: number,
  pos: number,
  by: RowCompareBy = 'y',
): Map<number, number> {
  const values = new Map<number, number>()
  const layer = region.layers[mark]
  const lane =
    by === 'y'
      ? layer?.y
      : by === 'colorValue'
        ? layer?.colorValue
        : by === 'colorKey' && layer?.color instanceof Uint32Array
          ? layer.color
          : undefined
  const row = layer?.row
  const stale = by !== 'y' && by !== 'presence' && layer?.heldColor
  if (layer && row && !stale && (lane || by === 'presence')) {
    for (let i = 0; i < layer.count; i++) {
      const v = lane ? lane[i]! : 1
      if (layer.x[i]! <= pos && pos < layer.x2[i]! && !Number.isNaN(v)) {
        const had = values.get(row[i]!)
        if (had === undefined || by !== 'y' || v > had) {
          values.set(row[i]!, v)
        }
      }
    }
  }
  return values
}

/** The highest `row` any visible layer carries, 0 where none packs. */
export function highestRow(
  layers: readonly StoredLayer[],
  visible: readonly boolean[],
) {
  let highest = 0
  for (const [mark, { row }] of layers.entries()) {
    if (row && visible[mark]) {
      for (let i = 0; i < row.length; i++) {
        if (row[i]! > highest) {
          highest = row[i]!
        }
      }
    }
  }
  return highest
}

/**
 * The px each row band gets when the rows fit the plot: the plot split by the
 * row count, in whole px while every row has one, and a fraction of one past
 * that, so the rows squash to fit the plot rather than run off its foot.
 */
export function markRowHeightPx(canvasHeight: number, rowCount: number) {
  return rowCount > canvasHeight
    ? canvasHeight / rowCount
    : Math.max(1, Math.floor(canvasHeight / rowCount))
}

export function markDrawsAt(
  { minBpPerPx, maxBpPerPx, placed }: MarkEntry,
  bpPerPx: number,
) {
  return (
    placed &&
    (minBpPerPx <= 0 || bpPerPx >= minBpPerPx) &&
    (maxBpPerPx <= 0 || bpPerPx < maxBpPerPx)
  )
}

/**
 * The zoom nearest `bpPerPx` inside a mark's range: the view's own where the
 * mark draws, and the bound it will next draw at where it does not, which
 * holds still while the view zooms outside the range.
 */
export function zoomInRange(
  { minBpPerPx, maxBpPerPx }: Pick<MarkEntry, 'minBpPerPx' | 'maxBpPerPx'>,
  bpPerPx: number,
) {
  const floored = minBpPerPx > 0 ? Math.max(bpPerPx, minBpPerPx) : bpPerPx
  return maxBpPerPx > 0 ? Math.min(floored, maxBpPerPx) : floored
}

// The ramp's table, for the pass's sampler; a threshold binds none.
function rampLut(scale: MarkColorScale | undefined) {
  return scale && !isThreshold(scale) ? scale.lut : undefined
}

/**
 * The ramp or threshold one region's layer `i` paints through
 * (`layerColorScale`), read by both backends' lenses and the text layer, so
 * each region draws what it holds.
 */
export function regionColorScale(
  s: MarkRenderState,
  d: MarkRegionData,
  i: number,
): MarkColorScale | undefined {
  return layerColorScale(d.layers[i], s.colorScales[i])
}

/** Mark `i`'s link channels in one region, as its pass and the text layer read them. */
export function linkChannelsOf(d: MarkRegionData, i: number) {
  return withLanes(d.layers[i], MARK_VALUE_LANES.link)
}

// What every shape standing at a value reads besides its own members: the one
// y scale, its region's color scale and its row band.
function valuedParams(s: MarkRenderState, d: MarkRegionData, i: number) {
  return {
    domain: s.domainY,
    scaleType: s.scaleTypeY,
    symlogConstant: s.symlogConstantY,
    colorScale: regionColorScale(s, d, i),
    rowHeight: s.rowHeight,
    rowOffsetPx: -s.scrollTop,
    rowTable: s.rowTable,
  }
}

// The band a line's values run over: its row less the inset at each end, as
// `insetValueYPx` places a point's. A color read back off a y divides by it,
// so a row the inset uses up keeps a sliver.
function insetBand({ rowHeight, valueInsetPx, scrollTop }: MarkRenderState) {
  const inset = Math.min(valueInsetPx, rowHeight / 2)
  return {
    rowOffsetPx: inset - scrollTop,
    rowBandPx: Math.max(rowHeight - 2 * inset, 1e-3),
  }
}

const movedRegions = new WeakMap<
  readonly LinkRegion[],
  Map<number, readonly LinkRegion[]>
>()

// The regions with every foot moved `bandPosition` of a base along the genome:
// a foot's bp is a whole number, so the shift is the regions' own. Kept per
// table, since every region's draw and every label over a link asks for it.
function footRegions(
  regions: readonly LinkRegion[],
  bandPosition: number | undefined,
) {
  if (!bandPosition) {
    return regions
  }
  const byPosition =
    movedRegions.get(regions) ?? new Map<number, readonly LinkRegion[]>()
  movedRegions.set(regions, byPosition)
  const moved =
    byPosition.get(bandPosition) ??
    regions.map(r => ({
      ...r,
      anchorPx: r.anchorPx + bandPosition * r.signedPxPerBp,
    }))
  byPosition.set(bandPosition, moved)
  return moved
}

/** What mark `i`'s link draws under, as its pass and the text layer read it. */
export function linkParamsOf(
  entry: MarkEntry,
  i: number,
  s: MarkRenderState,
  d: MarkRegionData,
): LinkParams {
  return {
    ...valuedParams(s, d, i),
    regions: footRegions(s.linkRegions, entry.bandPosition),
    linkShape: entry.linkShape,
    valued: entry.valued,
    sizePx: s.markSizes[i]!,
    sizeScale: s.sizeScales[i],
    insetPx: s.valueInsetPx,
  }
}

function withMarkIndex<R, S extends MarkFrame>(
  mark: Mark<R, S>,
  markIndex: number,
  { type, interpolate }: MarkEntry,
): LensedMark<R, S> {
  const hitBy: LensedMark<R, S>['hitBy'] =
    type === 'line' && interpolate === 'linear'
      ? 'segments'
      : MARK_SPECS[type].hit
  return Object.assign(mark, { markIndex, hitBy })
}

/**
 * One mark per `marks` entry with a shape, reading `layers[i]` inside its
 * zoom range. A text mark is the text layer's and takes no place here.
 */
export function buildMarkList(entries: readonly MarkEntry[]): DisplayMark[] {
  return buildLensedMarkList(entries, MARK_DISPLAY_LENS)
}

/**
 * {@link buildMarkList} over a host's own payload and render state, through
 * `lens`. Each mark's pass id carries its entry's index, so a host listing
 * several hosts' entries end to end indexes them flat. `earlier` is what the
 * host draws before the entries, which a line then lies over.
 */
export function buildLensedMarkList<R, S extends MarkFrame>(
  entries: readonly MarkEntry[],
  lens: MarkLens<R, S>,
  earlier: readonly Pick<Mark<R, S>, 'spansView'>[] = [],
) {
  const marks: LensedMark<R, S>[] = []
  for (const [i, entry] of entries.entries()) {
    const mark = shapeMark(
      entry,
      i,
      [...earlier, ...marks].some(m => !m.spansView),
      lens,
    )
    if (mark) {
      marks.push(withMarkIndex(mark, i, entry))
    }
  }
  return marks
}

// Entry `i`'s shape over layer `i`, sampling the ramp its region paints
// through, off outside the entry's zoom range where the lens gates the frame.
function layerMark<R, S extends MarkFrame, C, P>(
  lens: MarkLens<R, S>,
  entry: MarkEntry,
  i: number,
  shape: MarkShape<C, P>,
  id: string,
  channels: (d: MarkRegionData) => C | undefined,
  params: (s: MarkRenderState, d: MarkRegionData) => P,
) {
  const zoom = lens.bpPerPx
  return defineMark({
    shape: withPassId(shape, id),
    channels: (r: R) => {
      const d = lens.data(r)
      return d && channels(d)
    },
    params: (s: S, r: R, block: RenderBlock) =>
      params(lens.state(s, r, block), lens.data(r) ?? NO_REGION),
    textures: (s: S, r: R) => ({
      colorRamp: rampLut(
        layerColorScale(lens.data(r)?.layers[i], lens.colorScales(s, r)[i]),
      ),
    }),
    enabled: zoom && ((s: S) => markDrawsAt(entry, zoom(s))),
  })
}

function shapeMark<R, S extends MarkFrame>(
  entry: MarkEntry,
  i: number,
  overMarks: boolean,
  lens: MarkLens<R, S>,
) {
  const { type } = entry
  const id = `${type}#${i}`
  switch (type) {
    case 'text': {
      return undefined
    }
    case 'bar': {
      return layerMark(
        lens,
        entry,
        i,
        barMark,
        id,
        d => withLanes(d.layers[i], MARK_VALUE_LANES.bar),
        (s, d) => ({
          ...valuedParams(s, d, i),
          origin: s.origin,
          minWidthPx: s.minWidthPx,
          seamPx: CANVAS_SEAM_PX,
        }),
      )
    }
    case 'point': {
      return layerMark(
        lens,
        entry,
        i,
        pointMark,
        id,
        d => withLanes(d.layers[i], MARK_VALUE_LANES.point),
        (s, d) => ({
          ...valuedParams(s, d, i),
          diameterPx: s.markSizes[i]!,
          insetPx: s.valueInsetPx,
        }),
      )
    }
    case 'rule': {
      return layerMark(
        lens,
        entry,
        i,
        ruleMark,
        id,
        d => withLanes(d.layers[i], MARK_VALUE_LANES.rule),
        (s, d) => ({
          ...valuedParams(s, d, i),
          sizePx: s.markSizes[i]!,
          minWidthPx: s.minWidthPx,
          insetPx: s.valueInsetPx,
        }),
      )
    }
    case 'line': {
      const interpolate = entry.interpolate ?? DEFAULT_LINE_INTERPOLATE
      return layerMark(
        lens,
        entry,
        i,
        lineMarkOf(interpolate, overMarks),
        `${type}-${interpolate}#${i}`,
        d => withLanes(d.layers[i], MARK_VALUE_LANES.line),
        (s, d) => ({
          ...valuedParams(s, d, i),
          ...insetBand(s),
          colorFromY: s.colorsFromY[i]!,
          origin: s.origin,
          lineWidth: s.markSizes[i]!,
        }),
      )
    }
    case 'rect': {
      return layerMark(
        lens,
        entry,
        i,
        spanMark,
        id,
        d => withLanes(d.layers[i], MARK_VALUE_LANES.rect),
        (s, d) => ({
          colorScale: regionColorScale(s, d, i),
          rowHeight: s.rowHeight,
          rowProportion: s.rowProportions[i]!,
          minWidthPx: MIN_RECT_WIDTH_PX,
          seamPx: 0,
          scrollTop: s.scrollTop,
          rowTable: s.rowTable,
        }),
      )
    }
    case 'link': {
      return layerMark(
        lens,
        entry,
        i,
        linkMark,
        id,
        d => linkChannelsOf(d, i),
        (s, d) => linkParamsOf(entry, i, s, d),
      )
    }
  }
}

/** A region's `CoreGetEncodedLayers` answer as the display stores it. */
export function storedRegionData(result: EncodedLayersResult): MarkRegionData {
  return {
    layers: result.layers.map(layer => withHitIndex(layer)),
    facet: result.facet,
    zoomRange: result.zoomRange,
    notices: result.notices,
    facts: result.facts,
    unreadFilterFields: result.unreadFilterFields,
    rootedJunctions: result.rootedJunctions,
  }
}
