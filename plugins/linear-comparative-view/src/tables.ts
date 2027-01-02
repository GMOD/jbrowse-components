import { fullConfSnapshot, readConfObject } from '@jbrowse/core/configuration'
import { clamp } from '@jbrowse/core/util'
import {
  abgrToHex,
  cssColorToABGR,
  cssColorToRgb,
  packAbgr,
} from '@jbrowse/core/util/colorBits'
import { predicatesOf } from '@jbrowse/core/util/fieldPredicate'
import { measureText } from '@jbrowse/core/util/measureText'
import { types } from '@jbrowse/mobx-state-tree'
import {
  axesNamePositionFor,
  autoFadeWidthOf,
  axisNamePosition,
  bandGroundColor,
  cappedMeanWidthPx,
  comparativeFilter,
  comparativeFrame,
  comparativeLegend,
  comparativeViewSettings,
  drawnRows,
  fadesThinAt,
  floorZoom,
  leftGreyOf,
  pickIn,
  isUntangled,
  noShortFloor,
  indelsDrawingOf,
  instancePlacements,
  isInstanceInvisible,
  locateSpan,
  shortFloorOf,
  syntenyMarkConfigSchema,
  syntenyRenderConfigSchema,
  unpack,
  viewColorSettings,
  widenAttributeRanges,
  widerEndPx,
  withShortFloor,
} from '@jbrowse/synteny-core'

import { alignmentAxesOf } from './LinearSyntenyDisplay/alignmentAxes.ts'
import {
  categoryMarkColors,
  categoryRanges,
} from './LinearSyntenyDisplay/categoryMarkColors.ts'
import { culledRibbonMateData } from './LinearSyntenyDisplay/culledRibbonMates.ts'
import {
  datasetMayHide,
  drawOffscreenMates,
  forEachPlacedMark,
  laneContigBp,
  offscreenMateColors,
} from './LinearSyntenyDisplay/drawOffscreenMates.ts'
import { withDrawnUnder } from './LinearSyntenyDisplay/drawOrder.ts'
import { resolveInstanceFill } from './LinearSyntenyDisplay/drawSyntenyTrack.ts'
import { isCigarKind } from './LinearSyntenyDisplay/shaders/syntenyTypes.js.generated.ts'
import {
  computeSyntenyColors,
  createSyntenyColorFunction,
} from './LinearSyntenyDisplay/syntenyColors.ts'
import {
  isRibbonCulled,
  ribbonThinFade,
} from './LinearSyntenyDisplay/syntenyRibbonPath.ts'
import {
  admittedOffscreenMates,
  offscreenMateFilter,
} from './LinearSyntenyRPC/collectOffscreenMates.ts'
import { executeSyntenyFeaturesAndPositions } from './LinearSyntenyRPC/executeSyntenyFeaturesAndPositions.ts'
import { computePresentCigarKinds } from './LinearSyntenyRPC/presentCigarKinds.ts'
import {
  KIND_BASE,
  KIND_BASE_TILE,
  KIND_CIGAR_D,
  KIND_CIGAR_I,
  KIND_CIGAR_N,
  KIND_MARKER,
} from './LinearSyntenyRPC/syntenyKinds.ts'
import { bandHeightBucket } from './LinearSyntenyRPC/tileMerge.ts'
import { linearSyntenyAxisConfigSchema } from './LinearSyntenyView/axisConfigSchema.ts'
import {
  DEFAULT_ALPHA,
  DEFAULT_OVERDRAW_PX,
} from './LinearSyntenyView/consts.ts'
import { offscreenMateMarkColorFor } from './LinearSyntenyViewHelper/offscreenMateMarkColors.ts'
import { offscreenMateSummary } from './LinearSyntenyViewHelper/offscreenMateStrip.ts'

import type { CulledRibbonMateData } from './LinearSyntenyDisplay/culledRibbonMates.ts'
import type {
  MateBand,
  OffscreenMateContext,
  OffscreenMateDataset,
  OffscreenMateLane,
} from './LinearSyntenyDisplay/drawOffscreenMates.ts'
import type { FetchedOffscreenMates } from './LinearSyntenyRPC/collectOffscreenMates.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type {
  AxisArgs,
  ColorArg,
  ComparativeAxis,
  FilterArg,
  IndelsArg,
  OpacityArg,
  PickLane,
  RefNamePosition,
  SyntenyColorPaint,
  RibbonInterpolation,
  ViewParts,
} from '@jbrowse/synteny-core'

export { multiwayTables } from './multiwayTables.ts'
export type { MultiWayTables, MultiWayTablesArgs } from './multiwayTables.ts'

export interface SyntenyTablesArgs {
  adapterConfig: Record<string, unknown>
  /** the track's name, which a key by `track` labels its chip with */
  trackName?: string
  /** the upper row, the adapter's query side unless it names an assembly */
  query: AxisArgs
  /** the lower row, the adapter's target side unless it names an assembly */
  target: AxisArgs
  /**
   * The view's settings, as a `LinearSyntenyView` snapshot writes them:
   * `encoding` (`color`, a field such as `'strand'` or the color channel's
   * slots, and `opacity`, a number or the opacity channel),
   * `filter` (a list of field predicates), `indels` (`show`, and
   * `encoding.opacity`, unset or 0 leaving each indel a gap and 1 painting
   * it),
   * `mark` (`interpolate`: `linear` or `bump`), `axis` (`grid` draws the
   * location markers), `render` (`antialias`: `true`, `false`, or unset to
   * follow the data, and `declutter`, `false` to draw the alignments too short
   * to see) and the level's `height` in px, which the thin-ribbon fade measures
   * against.
   */
  view?: {
    encoding?: { color?: ColorArg; opacity?: OpacityArg }
    filter?: FilterArg
    indels?: IndelsArg
    mark?: { interpolate?: RibbonInterpolation }
    axis?: { grid?: boolean }
    render?: { antialias?: boolean; declutter?: boolean }
    height?: number
  }
}

const KIND_NAMES: Record<number, string> = {
  [KIND_BASE]: 'match',
  [KIND_BASE_TILE]: 'match',
  [KIND_CIGAR_I]: 'insertion',
  [KIND_CIGAR_D]: 'deletion',
  [KIND_CIGAR_N]: 'skip',
  [KIND_MARKER]: 'marker',
}

const DEFAULT_LEVEL_HEIGHT = 100

const SyntenyViewSettings = comparativeViewSettings({
  mark: types.stripDefault(syntenyMarkConfigSchema, {}),
  axis: types.stripDefault(linearSyntenyAxisConfigSchema, {}),
  render: types.stripDefault(syntenyRenderConfigSchema, {}),
  height: types.stripDefault(types.number, DEFAULT_LEVEL_HEIGHT),
} satisfies ViewParts<NonNullable<SyntenyTablesArgs['view']>>)

interface OffscreenLane {
  // every entry the worker placed, which the rows list
  fetched: OffscreenMateDataset
  // the ones the filter admits, which the strip draws and the contigs count
  data: OffscreenMateDataset
  passes?: (index: number) => boolean
  // every ribbon the band drew geometry for, placed on the facing axis, held
  // while the facing row's band leaves one out (`culledRibbonMates`)
  culled?: CulledRibbonMateData
  // the facing row's window and overdraw, in its cumBp
  mateBand: MateBand
  axis: 'query' | 'target'
  on: ComparativeAxis
  // where the row's window starts in its frame, and how wide it is
  offsetPx: number
  width: number
  // the contig color the strip paints a mark in, absent for the band's grey
  markColorFor?: (refName: string) => string
  colorOf: (refName: string) => { color: string; alpha: number }
}

// The lane the display hangs off a row's edge, its marks in the colors
// `categoryMarkColors` gives them where the ribbons are colored by a category,
// else `offscreenMateMarkColorFor`'s: a contig's ribbon color where the ribbons
// are keyed by the axis the mate is on, the band's grey otherwise
function offscreenLane(
  fetched: FetchedOffscreenMates,
  axis: 'query' | 'target',
  on: ComparativeAxis,
  {
    field,
    namePosition,
    paint,
    filter,
    zooms,
    floorPx,
    wholeIn,
    offsetPx,
    width,
    culled,
    mateBand,
    colored,
  }: {
    field: string | undefined
    namePosition?: RefNamePosition
    paint: SyntenyColorPaint
    filter: readonly FieldPredicate[]
    zooms: readonly number[]
    floorPx: number
    wholeIn: (lanes: FetchedOffscreenMates) => PickLane | undefined
    offsetPx: number
    width: number
    culled: CulledRibbonMateData | undefined
    mateBand: MateBand
    colored: (mates: FetchedOffscreenMates) => OffscreenMateDataset
  },
): OffscreenLane {
  const markColorFor = offscreenMateMarkColorFor(
    [
      {
        paintedField: field,
        paintedRefNamePosition: namePosition,
        view: { colorPaint: paint },
      },
    ],
    axis === 'query' ? 'top' : 'bottom',
  )
  const grey = offscreenMateColors(bandGroundColor()).markColor
  const filterArgs = { axis, zooms, floorPx, wholeIn }
  return {
    fetched: colored(fetched),
    data: colored(admittedOffscreenMates(fetched, filter, filterArgs)),
    passes: offscreenMateFilter(fetched, filter, filterArgs),
    culled:
      culled && culled.starts.length > 0 && datasetMayHide(culled, mateBand)
        ? culled
        : undefined,
    mateBand,
    axis,
    on,
    offsetPx,
    width,
    markColorFor,
    colorOf: refName => unpack(cssColorToABGR(markColorFor?.(refName) ?? grey)),
  }
}

const LABEL_FONT_PX = 10

// A context that keeps what `drawOffscreenMates` paints: each rect of a filled
// path in that fill's color, and each label at its baseline in its ink, the
// halo stroked under it in the band's ground
function recordingContext() {
  let path: [number, number, number, number][] = []
  const marks = {
    x: [] as number[],
    y: [] as number[],
    width: [] as number[],
    height: [] as number[],
    color: [] as string[],
    alpha: [] as number[],
  }
  const labels = {
    label: [] as string[],
    x: [] as number[],
    y: [] as number[],
    color: [] as string[],
    alpha: [] as number[],
    halo: [] as string[],
  }
  let halo = ''
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    font: '',
    textBaseline: 'alphabetic',
    lineWidth: 0,
    lineJoin: 'miter',
    beginPath() {
      path = []
    },
    rect(x: number, y: number, w: number, h: number) {
      path.push([x, y, w, h])
    },
    fill() {
      const { color, alpha } = unpack(cssColorToABGR(ctx.fillStyle))
      for (const [x, y, w, h] of path) {
        marks.x.push(x)
        marks.y.push(y)
        marks.width.push(w)
        marks.height.push(h)
        marks.color.push(color)
        marks.alpha.push(alpha)
      }
      path = []
    },
    stroke() {},
    measureText(text: string) {
      return { width: measureText(text, LABEL_FONT_PX) }
    },
    strokeText() {
      halo = unpack(cssColorToABGR(ctx.strokeStyle)).color
    },
    fillText(text: string, x: number, y: number) {
      const { color, alpha } = unpack(cssColorToABGR(ctx.fillStyle))
      labels.label.push(text)
      labels.x.push(x)
      labels.y.push(y)
      labels.color.push(color)
      labels.alpha.push(alpha)
      labels.halo.push(halo)
    },
  } satisfies OffscreenMateContext
  return { ctx, marks, labels }
}

// What a lane's strip walks, as the display hangs it: the worker's marks,
// then the band's culled ribbons
function laneDatasets({ data, culled }: OffscreenLane) {
  return [data, ...(culled ? [culled] : [])].filter(d => d.starts.length > 0)
}

// The strip as the band paints it over its `height` px: every mark, in px
// from the band's top left, and every label the strips have room for, in the
// display's 10px sans-serif
function offscreenStrip(
  lanes: readonly OffscreenLane[],
  { width, height }: { width: number; height: number },
) {
  const strips: OffscreenMateLane[] = lanes
    .map(lane => ({ lane, datasets: laneDatasets(lane) }))
    .filter(({ datasets }) => datasets.length > 0)
    .map(({ lane, datasets }) => ({
      datasets,
      mateBand: lane.mateBand,
      bpPerPx: lane.on.bpPerPx,
      offsetPx: lane.offsetPx,
      side: lane.axis === 'query' ? 'top' : 'bottom',
      markColorFor: lane.markColorFor,
      width,
      height,
    }))
  return recordedOffscreenStrips(strips, height)
}

/**
 * #api
 * What `drawOffscreenMates` paints of `strips` over a band `height` px tall:
 * every mark and every label, in px from the band's top left, each named by
 * the axis whose edge it hangs off.
 */
export function recordedOffscreenStrips(
  strips: OffscreenMateLane[],
  height: number,
) {
  const { ctx, marks, labels } = recordingContext()
  drawOffscreenMates(ctx, strips, {
    ...offscreenMateColors(bandGroundColor()),
    measure: text => measureText(text, LABEL_FONT_PX),
  })
  const axisAt = (y: number) => (y < height / 2 ? 'query' : 'target')
  return {
    marks: {
      axis: marks.y.map((y, i) => axisAt(y + marks.height[i]! / 2)),
      ...marks,
    },
    labels: { axis: labels.y.map(axisAt), ...labels },
    fontPx: LABEL_FONT_PX,
  }
}

// The blocks placed on one axis whose mate the other row does not show, and
// the ribbons the band culls whose mate lies past the facing row's overdraw,
// each back on the region of that axis its clamped span lies in, in the color
// the strip paints it and whether it clears the strip's floors
function offscreenRows(lane: OffscreenLane) {
  const { fetched, data: admitted, passes, culled, mateBand } = lane
  const datasets = [fetched, ...(culled ? [culled] : [])]
  const placed = datasets.map(() => ({
    rows: [] as number[],
    drawn: [] as boolean[],
  }))
  forEachPlacedMark(
    {
      datasets,
      mateBand,
      bpPerPx: lane.on.bpPerPx,
      offsetPx: lane.offsetPx,
      width: lane.width,
    },
    laneContigBp([admitted, ...(culled ? [culled] : [])]),
    (data, d, i, _x, _w, clearsContigFloor) => {
      placed[d]!.rows.push(i)
      placed[d]!.drawn.push(
        clearsContigFloor && (data === culled || (passes?.(i) ?? true)),
      )
    },
  )
  return datasets
    .map((data, d) => markRows(lane, data, placed[d]!.rows, placed[d]!.drawn))
    .reduce(concatColumns)
}

function markRows(
  { axis, on, colorOf }: OffscreenLane,
  data: OffscreenMateDataset,
  rows: number[],
  drawn: boolean[],
) {
  const spans = rows.map(i => locateSpan(on, data.starts[i]!, data.ends[i]!))
  const mateChrom = rows.map(
    i => data.mateRefNameDict[data.mateRefNameIds[i]!]!,
  )
  const { colors } = data
  const paint = colors
    ? rows.map(i => unpack(colors[i]!))
    : mateChrom.map(colorOf)
  return {
    axis: rows.map(() => axis),
    region: spans.map(p => p.region),
    chrom: spans.map(p => on.regions[p.region]!.refName),
    start: spans.map(p => Math.min(p.from, p.to)),
    end: spans.map(p => Math.max(p.from, p.to)),
    mateChrom,
    mateStart: rows.map(i => data.mateStarts[i]!),
    mateEnd: rows.map(i => data.mateEnds[i]!),
    length: rows.map(i => data.lengths[i]!),
    color: paint.map(p => p.color),
    alpha: paint.map(p => p.alpha),
    drawn,
  }
}

// Each contig a lane's mates lie on, with what the strip's hover reports of
// it: the alignments to it and the sequence they cover, a row for each
// dataset the strip walks, and the line its hover prints, summed over them
function offscreenContigRows(lane: OffscreenLane) {
  const { data, culled, axis, colorOf } = lane
  const datasets = [data, ...(culled ? [culled] : [])]
  const totals = (name: string) =>
    datasets.reduce(
      (sum, d) => {
        const id = d.mateRefNameDict.indexOf(name)
        return id < 0
          ? sum
          : {
              alignments: sum.alignments + (d.counts[id] ?? 0),
              alignedBp: sum.alignedBp + (d.alignedBp[id] ?? 0),
            }
      },
      { alignments: 0, alignedBp: 0 },
    )
  const names = datasets.flatMap(d => d.mateRefNameDict)
  const paint = names.map(colorOf)
  return {
    axis: names.map(() => axis),
    mateChrom: names,
    count: datasets.flatMap(d => Array.from(d.counts)),
    alignedBp: datasets.flatMap(d => Array.from(d.alignedBp)),
    label: names.map(name => offscreenMateSummary(name, totals(name))),
    color: paint.map(p => p.color),
    alpha: paint.map(p => p.alpha),
  }
}

function concatColumns<T extends Record<string, unknown[]>>(a: T, b: T) {
  for (const key of Object.keys(a)) {
    a[key]!.push(...b[key]!)
  }
  return a
}

/**
 * #api
 * A pair of rows of a linear synteny view as the display fetches, lays out
 * and colors it, as tables: `alignments`, each alignment block the two rows
 * share that the view draws, with its span on each, its strand, name and
 * measurements, in the color the view's `encoding.color` paints it;
 * `shortAlignments`, how many blocks are left out of it as too short to see at
 * this zoom (`hidden`) of how many the `filter` admits (`total`), none of them
 * with `render.declutter: false`; `ribbons`, what the band draws between
 * the rows in paint order, each a trapezoid from a span on the query row to
 * a span on the target row (`match` for the block, `insertion`, `deletion`
 * and `skip` for the CIGAR ops wide enough to draw, `marker` for a location
 * tick), with its color and the alpha it composites at, an indel already
 * blended over the band's ground and opaque as the band paints it, and
 * whether it draws as a centerline, less those the band culls past its
 * overdraw;
 * `offscreen`, the blocks whose mate lies on a contig the other row is not
 * showing or past its window and overdraw, in the color the strip along
 * that row's edge paints them, `offscreenContigs`, the count and aligned bp
 * of each contig the strip's marks name and the line its hover prints, and `offscreenStrip`, the marks and
 * labels the strips along the band's edges paint, in px;
 * `legend` and `ramps`, the key, and `legendAlpha`, the alpha the view
 * composites its chips at, `alpha` floored for legibility; and `config`, the view's settings with
 * their defaults filled, `encoding.color` and `encoding.opacity` as config objects. For a host that draws
 * them itself, such as R through V8. Positions are genomic, on the axis's
 * region named by `queryRegion` and `targetRegion`; a ribbon's
 * `queryX1`/`queryX2` and `targetX1`/`targetX2` are its feet in px across
 * the row's `width`, the regions end to end with no gap, each foot clamped
 * to its region, X1 joining X1 along one edge and X2 joining X2.
 */
export async function syntenyTables(
  pluginManager: PluginManager,
  { adapterConfig, trackName, query, target, view: written }: SyntenyTablesArgs,
) {
  const view = SyntenyViewSettings.create(written)
  const queryFrame = comparativeFrame(query, adapterConfig, 0)
  const targetFrame = comparativeFrame(target, adapterConfig, 1)
  const q = queryFrame.frame
  const t = targetFrame.frame
  const config = {
    filter: predicatesOf(view.filter),
    indels: fullConfSnapshot(view.indels),
    mark: fullConfSnapshot(view.mark),
    axis: fullConfSnapshot(view.axis),
    render: fullConfSnapshot(view.render),
    height: view.height,
  }
  const { height } = view
  const { value } = await executeSyntenyFeaturesAndPositions({
    pluginManager,
    sessionId: 'tables',
    adapterConfig,
    queryView: {
      bpPerPx: q.bpPerPx,
      offsetPx: queryFrame.offsetPx,
      displayedRegions: q.regions,
      width: query.width,
      fetchRegions: queryFrame.fetchRegions,
    },
    targetView: {
      bpPerPx: t.bpPerPx,
      offsetPx: targetFrame.offsetPx,
      displayedRegions: t.regions,
      windowRegions: targetFrame.fetchRegions,
      fetchRegions: targetFrame.fetchRegions,
    },
    cigarMode: indelsDrawingOf(view.indels, 'matches'),
    band: { heightPx: bandHeightBucket(height) },
    statusCallback: () => {},
  })
  const { instanceData: fetchedInstances, ...featureData } = value
  const settings = viewColorSettings({
    encoding: view.encoding,
    defaultOpacity: DEFAULT_ALPHA,
    // the marks' categories after the ribbons', as the view accumulates them
    attributeRanges: [
      featureData.offscreenMates,
      featureData.targetOffscreenMates,
    ]
      .map(mates => categoryRanges(mates.attributeRanges))
      .reduce(widenAttributeRanges, featureData.attributeRanges),
  })
  const namePosition = axesNamePositionFor(settings.field, [q, t])
  const picks = pickIn(
    settings.field,
    settings.pickedOut,
    featureData,
    namePosition,
  )
  const grey = leftGreyOf(picks)
  const filterExtras = {
    lengthOf: (i: number) =>
      Math.abs(featureData.ends[i]! - featureData.starts[i]!),
    widerEndPxOf: (i: number) => widerEndPx(axes, i),
  }
  const zooms = [floorZoom(q.bpPerPx), floorZoom(t.bpPerPx)] as const
  const axes = alignmentAxesOf(featureData, zooms)
  const passes = comparativeFilter(config.filter, featureData, filterExtras)
  const shortFloor = readConfObject(view.render, 'declutter')
    ? shortFloorOf(axes, passes, picks)
    : noShortFloor(featureData.starts.length, passes)
  const filter = withShortFloor(config.filter, shortFloor.px)
  const wholeIn = (lanes: Parameters<typeof pickIn>[2]) =>
    pickIn(settings.field, shortFloor.whole, lanes, namePosition)
  const colorArgs = {
    field: settings.field,
    trackColor: settings.trackColor,
    namePosition,
    attributeRanges: settings.attributeRanges,
    paint: settings.paint,
    opacity: settings.fade,
    filter,
    filterExtras: {
      ...filterExtras,
      floored: leftGreyOf(wholeIn(featureData)),
    },
  }
  const instanceData = grey
    ? withDrawnUnder(fetchedInstances, grey)
    : fetchedInstances
  const colors = computeSyntenyColors({
    instanceData,
    featureData,
    ...colorArgs,
    valueColor: settings.valueColor,
    axisGrid: readConfObject(view.axis, 'grid'),
    groundColor: bandGroundColor(),
  })
  const featureColor = createSyntenyColorFunction({
    ...colorArgs,
    data: featureData,
    valueColor: settings.valueColor,
  })

  const n = featureData.featureIds.length
  const mode = readConfObject(view.render, 'antialias')
  const fadeThin =
    mode === undefined
      ? fadesThinAt(
          autoFadeWidthOf([
            {
              count: isUntangled(shortFloor, query.width) ? 0 : n,
              meanPx: cappedMeanWidthPx(
                featureData.starts,
                featureData.ends,
                q.bpPerPx,
              ),
            },
          ]),
          false,
        )
      : mode
  const level = settings.level
  const curves = readConfObject(view.mark, 'interpolate') === 'bump'

  const ribbons = {
    alignment: [] as number[],
    kind: [] as string[],
    queryRegion: [] as number[],
    queryChrom: [] as string[],
    queryStart: [] as number[],
    queryEnd: [] as number[],
    targetRegion: [] as number[],
    targetChrom: [] as string[],
    targetStart: [] as number[],
    targetEnd: [] as number[],
    queryX1: [] as number[],
    queryX2: [] as number[],
    targetX1: [] as number[],
    targetX2: [] as number[],
    color: [] as string[],
    alpha: [] as number[],
    thin: [] as boolean[],
  }
  const {
    bp1,
    bp2,
    bp3,
    bp4,
    base0,
    base1,
    kinds,
    instanceFeatureIdx,
    featureCorners,
  } = instanceData
  const placements = instancePlacements(instanceData)
  const corners = { sx1: 0, sx2: 0, sx3: 0, sx4: 0 }
  const cullLanes = featureCorners ?? instanceData
  const cull = { sx1: 0, sx2: 0, sx3: 0, sx4: 0 }
  const place = (
    axis: ComparativeAxis,
    offsetPx: number,
    a: number,
    b: number,
  ) => {
    const span = locateSpan(axis, a, b)
    const r = axis.regions[span.region]!
    const lo = axis.before[span.region]!
    const hi = lo + r.end - r.start
    return {
      ...span,
      x1: clamp(a, lo, hi) / axis.bpPerPx - offsetPx,
      x2: clamp(b, lo, hi) / axis.bpPerPx - offsetPx,
    }
  }
  const ground = cssColorToRgb(bandGroundColor())
  const drawn = new Set<number>()
  for (let i = 0; i < instanceData.instanceCount; i++) {
    const kind = kinds[i]!
    const marker = kind === KIND_MARKER
    const packed = colors[i]!
    const c1 = bp1[i]! + base0
    const c2 = bp2[i]! + base0
    const c3 = bp3[i]! + base1
    const c4 = bp4[i]! + base1
    corners.sx1 = c1 / q.bpPerPx - queryFrame.offsetPx
    corners.sx2 = c2 / q.bpPerPx - queryFrame.offsetPx
    corners.sx3 = c3 / t.bpPerPx - targetFrame.offsetPx
    corners.sx4 = c4 / t.bpPerPx - targetFrame.offsetPx
    const j = featureCorners ? placements[i]! : i
    cull.sx1 = (cullLanes.bp1[j]! + base0) / q.bpPerPx - queryFrame.offsetPx
    cull.sx2 = (cullLanes.bp2[j]! + base0) / q.bpPerPx - queryFrame.offsetPx
    cull.sx3 = (cullLanes.bp3[j]! + base1) / t.bpPerPx - targetFrame.offsetPx
    cull.sx4 = (cullLanes.bp4[j]! + base1) / t.bpPerPx - targetFrame.offsetPx
    if (
      isRibbonCulled(corners, cull, query.width, DEFAULT_OVERDRAW_PX, marker)
    ) {
      continue
    }
    if (isInstanceInvisible(packed, marker ? 1 : level)) {
      continue
    }
    drawn.add(instanceFeatureIdx[i]!)
    const { thin, fade } = marker
      ? { thin: true, fade: 1 }
      : ribbonThinFade(corners, height, curves, kind, fadeThin, cull)
    const { r, g, b, a } = resolveInstanceFill(
      packed,
      isCigarKind(kind),
      0,
      level,
      ground,
    )
    const { color, alpha } = marker
      ? unpack(packed)
      : { color: abgrToHex(packAbgr(r, g, b, 255)), alpha: a * fade }
    const qs = place(q, queryFrame.offsetPx, c1, c2)
    const ts = place(t, targetFrame.offsetPx, c4, c3)
    ribbons.alignment.push(instanceFeatureIdx[i]!)
    ribbons.kind.push(KIND_NAMES[kind] ?? 'match')
    ribbons.queryRegion.push(qs.region)
    ribbons.queryChrom.push(q.regions[qs.region]!.refName)
    ribbons.queryStart.push(qs.from)
    ribbons.queryEnd.push(qs.to)
    ribbons.targetRegion.push(ts.region)
    ribbons.targetChrom.push(t.regions[ts.region]!.refName)
    ribbons.targetStart.push(ts.from)
    ribbons.targetEnd.push(ts.to)
    ribbons.queryX1.push(qs.x1)
    ribbons.queryX2.push(qs.x2)
    ribbons.targetX1.push(ts.x1)
    ribbons.targetX2.push(ts.x2)
    ribbons.color.push(color)
    ribbons.alpha.push(alpha)
    ribbons.thin.push(thin)
  }

  const { rows, pick, named, attributes, rowOf } = drawnRows(drawn, featureData)
  const paints = rows.map(f => unpack(featureColor(f)))
  const alignments = {
    id: pick(featureData.featureIds),
    name: named(featureData.nameDict, featureData.nameIds),
    queryChrom: named(featureData.refNameDict, featureData.refNameIds),
    queryStart: pick(featureData.starts),
    queryEnd: pick(featureData.ends),
    targetChrom: named(featureData.mateRefNameDict, featureData.mateRefNameIds),
    targetStart: pick(featureData.mateStarts),
    targetEnd: pick(featureData.mateEnds),
    strand: pick(featureData.strands),
    length: rows.map(f =>
      Math.abs(featureData.ends[f]! - featureData.starts[f]!),
    ),
    ...attributes,
    color: paints.map(p => p.color),
    alpha: paints.map(p => p.alpha * level),
  }

  ribbons.alignment = ribbons.alignment.map(rowOf)

  const markPaint = {
    field: settings.field,
    attributeRanges: settings.attributeRanges,
    paint: settings.paint,
    opacity: settings.fade,
    level,
  }
  const colored = (mates: FetchedOffscreenMates) => ({
    ...mates,
    colors: categoryMarkColors(
      mates,
      Uint32Array.from(mates.starts.keys()),
      markPaint,
    ),
  })
  const culledColors = categoryMarkColors(
    featureData,
    instanceData.placementFeatureIdx ??
      Uint32Array.from(featureData.starts.keys()),
    markPaint,
  )
  const culled = culledRibbonMateData(
    instanceData,
    featureData,
    filter.length > 0 || settings.fade !== undefined ? colors : undefined,
    featureData.offscreenMates.ribbonFeatureIdx,
  )
  const bandOf = (axis: ComparativeAxis, offsetPx: number) => ({
    lo: (offsetPx - DEFAULT_OVERDRAW_PX) * axis.bpPerPx,
    hi: (offsetPx + query.width + DEFAULT_OVERDRAW_PX) * axis.bpPerPx,
  })
  const lanes = [
    offscreenLane(featureData.offscreenMates, 'query', q, {
      field: settings.field,
      namePosition: axisNamePosition(t),
      paint: settings.paint,
      filter,
      zooms,
      floorPx: shortFloor.px,
      wholeIn,
      offsetPx: queryFrame.offsetPx,
      width: query.width,
      culled: { ...culled.onQueryAxis, colors: culledColors },
      mateBand: bandOf(t, targetFrame.offsetPx),
      colored,
    }),
    offscreenLane(featureData.targetOffscreenMates, 'target', t, {
      field: settings.field,
      namePosition: axisNamePosition(q),
      paint: settings.paint,
      filter,
      zooms,
      floorPx: shortFloor.px,
      wholeIn,
      offsetPx: targetFrame.offsetPx,
      width: target.width,
      culled: featureData.targetQueried
        ? { ...culled.onTargetAxis, colors: culledColors }
        : undefined,
      mateBand: bandOf(q, queryFrame.offsetPx),
      colored,
    }),
  ] as const
  const offscreen = concatColumns(
    offscreenRows(lanes[0]),
    offscreenRows(lanes[1]),
  )
  const offscreenContigs = concatColumns(
    offscreenContigRows(lanes[0]),
    offscreenContigRows(lanes[1]),
  )

  const cigarOps = computePresentCigarKinds(kinds, instanceData.instanceCount)
  return {
    alignments,
    shortAlignments: { hidden: shortFloor.hidden, total: shortFloor.total },
    ribbons,
    offscreen,
    offscreenContigs,
    offscreenStrip: offscreenStrip(lanes, { width: query.width, height }),
    ...comparativeLegend(settings, {
      filter: config.filter,
      cigarOps,
      trackName,
    }),
    config: { ...config, ...settings.config },
    alpha: level,
    assemblyNames: [q.assemblyName, t.assemblyName],
  }
}

export type SyntenyTables = Awaited<ReturnType<typeof syntenyTables>>
