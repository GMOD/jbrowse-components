import { CIGAR_D, CIGAR_I, CIGAR_N } from '@jbrowse/cigar-utils'
import { fullConfSnapshot } from '@jbrowse/core/configuration'
import { lowerBoundOf, predicatesOf } from '@jbrowse/core/util/fieldPredicate'
import { types } from '@jbrowse/mobx-state-tree'
import {
  axesNamePositionFor,
  comparativeFrame,
  comparativeLegend,
  comparativeViewSettings,
  drawnRows,
  indelsDrawingOf,
  isInstanceInvisible,
  locateSpan,
  unpack,
  viewColorSettings,
} from '@jbrowse/synteny-core'

import {
  computeDotplotColors,
  createDotplotColorFunction,
} from './DotplotDisplay/dotplotColors.ts'
import { buildLineSegments } from './DotplotDisplay/dotplotGeometry.ts'
import { cumBpToPxH, cumBpToPxV } from './DotplotDisplay/dotplotProject.ts'
import { isSegmentOffscreen } from './DotplotDisplay/drawDotplot.ts'
import { executeDotplotFeaturesAndPositions } from './DotplotDisplay/executeDotplotFeaturesAndPositions.ts'
import { DEFAULT_ALPHA, DEFAULT_LINE_WIDTH } from './DotplotView/consts.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type {
  AxisArgs,
  ColorArg,
  ComparativeAxis,
  FilterArg,
  IndelsArg,
  OpacityArg,
  ViewParts,
} from '@jbrowse/synteny-core'

export interface DotplotTablesArgs {
  adapterConfig: Record<string, unknown>
  /** the track's name, which a key by `track` labels its chip with */
  trackName?: string
  /** the horizontal axis, the adapter's query side unless it names an assembly */
  x: AxisArgs
  /** the vertical axis, the adapter's target side unless it names an assembly */
  y: AxisArgs
  /**
   * The view's settings, as a `DotplotView` snapshot writes them:
   * `encoding` (`color`, a field such as `'strand'` or the color channel's
   * slots, and `opacity`, a number or the opacity channel), `filter` (a list
   * of field predicates), `indels` (`show`, and `encoding.opacity` 0 to leave
   * each indel a gap) and `lineWidth`.
   */
  view?: {
    encoding?: { color?: ColorArg; opacity?: OpacityArg }
    filter?: FilterArg
    indels?: IndelsArg
    lineWidth?: number
  }
}

const DotplotViewSettings = comparativeViewSettings({
  lineWidth: types.stripDefault(types.number, DEFAULT_LINE_WIDTH),
} satisfies ViewParts<NonNullable<DotplotTablesArgs['view']>>)

const OP_NAMES: Record<number, string> = {
  [CIGAR_I]: 'insertion',
  [CIGAR_D]: 'deletion',
  [CIGAR_N]: 'skip',
}

/**
 * #api
 * A dotplot as the display fetches, lays out and colors it, as tables:
 * `alignments`, each block with the span of it each axis shows (`length`
 * stays the whole block's query span), its strand, name and
 * measurements, in the color the view's `encoding.color` paints it; `segments`, the
 * lines the plot draws in paint order, one per block, or one per CIGAR step
 * where a block is wide enough on screen for its CIGAR to show, each from
 * (`xStart`, `yStart`) to (`xEnd`, `yEnd`) in genomic coordinates on the
 * axis's region named by `xRegion` and `yRegion`; `legend`, the key, and
 * `legendAlpha`, the alpha the view composites its chips at, `alpha` floored
 * for legibility; and `config`, the view's settings with their defaults
 * filled, `encoding.color` and `encoding.opacity` as config objects.
 * `skipped` is the blocks the plot cannot place: `count` of the `total`
 * fetched, each with no mate or on a contig an axis does not show, and those
 * contigs, `xChroms` the x axis's and `yChroms` the y axis's. For a host
 * that draws them itself, such as R through V8.
 */
export async function dotplotTables(
  pluginManager: PluginManager,
  { adapterConfig, trackName, x, y, view: written }: DotplotTablesArgs,
) {
  const view = DotplotViewSettings.create(written)
  const indels = indelsDrawingOf(view.indels, 'full')
  const config = {
    filter: predicatesOf(view.filter),
    indels: fullConfSnapshot(view.indels),
    lineWidth: view.lineWidth,
  }
  const hFrame = comparativeFrame(x, adapterConfig, 0)
  const vFrame = comparativeFrame(y, adapterConfig, 1)
  const h = hFrame.frame
  const v = vFrame.frame
  const { value } = await executeDotplotFeaturesAndPositions({
    pluginManager,
    sessionId: 'tables',
    adapterConfig,
    regions: hFrame.fetchRegions,
    hViewSnap: { bpPerPx: h.bpPerPx, displayedRegions: h.regions },
    vViewSnap: { bpPerPx: v.bpPerPx, displayedRegions: v.regions },
    statusCallback: () => {},
  })
  const { skippedHRefNames, skippedVRefNames, ...rpcData } = value
  const settings = viewColorSettings({
    encoding: view.encoding,
    defaultOpacity: DEFAULT_ALPHA,
    attributeRanges: rpcData.attributeRanges,
  })
  const namePosition = axesNamePositionFor(settings.field, [h, v])
  const instanceData = buildLineSegments(
    rpcData,
    indels !== 'off',
    lowerBoundOf(config.filter, 'length') ?? 0,
    h.bpPerPx,
    v.bpPerPx,
    0,
    0,
    indels === 'matches',
  )
  const colorArgs = {
    field: settings.field,
    trackColor: settings.trackColor,
    namePosition,
    attributeRanges: settings.attributeRanges,
    paint: settings.paint,
    opacity: settings.fade,
  }
  const filterExtras = { lengthOf: (i: number) => rpcData.alignmentLengths[i]! }
  const colors = computeDotplotColors({
    instanceData,
    rpcData,
    ...colorArgs,
    filter: { predicates: config.filter, extras: filterExtras },
    valueColor: settings.valueColor,
  })
  const featureColor = createDotplotColorFunction(
    settings.field,
    rpcData,
    settings.trackColor,
    settings.attributeRanges,
    namePosition,
    { predicates: config.filter, extras: filterExtras },
    settings.valueColor,
    settings.paint,
    settings.fade,
  )
  const level = settings.level

  const segments = {
    alignment: [] as number[],
    op: [] as string[],
    xRegion: [] as number[],
    xChrom: [] as string[],
    xStart: [] as number[],
    xEnd: [] as number[],
    yRegion: [] as number[],
    yChrom: [] as string[],
    yStart: [] as number[],
    yEnd: [] as number[],
    color: [] as string[],
    alpha: [] as number[],
  }
  const viewBpH = hFrame.offsetPx * hFrame.window.bpPerPx
  const viewBpV = vFrame.offsetPx * vFrame.window.bpPerPx
  const bpPerPxHInv = 1 / hFrame.window.bpPerPx
  const bpPerPxVInv = 1 / vFrame.window.bpPerPx
  const drawn = new Set<number>()
  for (let i = 0; i < instanceData.instanceCount; i++) {
    const packed = colors[i]!
    const x1 = instanceData.x1[i]!
    const x2 = instanceData.x2[i]!
    const y1 = instanceData.y1[i]!
    const y2 = instanceData.y2[i]!
    if (
      isSegmentOffscreen(
        cumBpToPxH(x1, viewBpH, bpPerPxHInv),
        cumBpToPxV(y1, viewBpV, bpPerPxVInv, y.width),
        cumBpToPxH(x2, viewBpH, bpPerPxHInv),
        cumBpToPxV(y2, viewBpV, bpPerPxVInv, y.width),
        x.width,
        y.width,
        view.lineWidth,
      )
    ) {
      continue
    }
    if (isInstanceInvisible(packed, level)) {
      continue
    }
    drawn.add(instanceData.instanceFeatureIdx[i]!)
    const xs = locateSpan(h, x1, x2)
    const ys = locateSpan(v, y1, y2)
    const { color, alpha } = unpack(packed)
    segments.alignment.push(instanceData.instanceFeatureIdx[i]!)
    segments.op.push(OP_NAMES[instanceData.segmentOps[i]!] ?? 'match')
    segments.xRegion.push(xs.region)
    segments.xChrom.push(h.regions[xs.region]!.refName)
    segments.xStart.push(xs.from)
    segments.xEnd.push(xs.to)
    segments.yRegion.push(ys.region)
    segments.yChrom.push(v.regions[ys.region]!.refName)
    segments.yStart.push(ys.from)
    segments.yEnd.push(ys.to)
    segments.color.push(color)
    segments.alpha.push(alpha * level)
  }

  const { rows, pick, named, attributes, rowOf } = drawnRows(drawn, rpcData)
  const alignments = {
    name: named(rpcData.nameDict, rpcData.nameIds),
    xChrom: named(rpcData.refNameDict, rpcData.refNameIds),
    xStart: rows.map(() => Infinity),
    xEnd: rows.map(() => -Infinity),
    yChrom: named(rpcData.mateRefNameDict, rpcData.mateRefNameIds),
    yStart: rows.map(() => Infinity),
    yEnd: rows.map(() => -Infinity),
    strand: pick(rpcData.strands),
    length: pick(rpcData.alignmentLengths),
    ...attributes,
    color: [] as string[],
    alpha: [] as number[],
  }
  const span = (axis: ComparativeAxis, a: number, b: number) => {
    const { from, to } = locateSpan(axis, Math.min(a, b), Math.max(a, b))
    return [Math.min(from, to), Math.max(from, to)]
  }
  // the hull of an alignment's places, where several slices of an axis show it
  for (let p = 0; p < rpcData.p11.length; p++) {
    const i = rpcData.placementFeatureIdx?.[p] ?? p
    if (drawn.has(i)) {
      const row = rowOf(i)
      const [xs, xe] = span(h, rpcData.p11[p]!, rpcData.p12[p]!)
      const [ys, ye] = span(v, rpcData.p21[p]!, rpcData.p22[p]!)
      alignments.xStart[row] = Math.min(alignments.xStart[row]!, xs!)
      alignments.xEnd[row] = Math.max(alignments.xEnd[row]!, xe!)
      alignments.yStart[row] = Math.min(alignments.yStart[row]!, ys!)
      alignments.yEnd[row] = Math.max(alignments.yEnd[row]!, ye!)
    }
  }
  for (const i of rows) {
    const { color, alpha } = unpack(featureColor(i))
    alignments.color.push(color)
    alignments.alpha.push(alpha * level)
  }

  segments.alignment = segments.alignment.map(rowOf)

  return {
    alignments,
    segments,
    ...comparativeLegend(settings, {
      filter: config.filter,
      pointBased: true,
      trackName,
    }),
    config: { ...config, ...settings.config },
    alpha: level,
    assemblyNames: [h.assemblyName, v.assemblyName],
    skipped: {
      count: rpcData.skippedFeatureCount,
      total: rpcData.totalFeatureCount,
      xChroms: skippedHRefNames,
      yChroms: skippedVRefNames,
    },
  }
}

export type DotplotTables = Awaited<ReturnType<typeof dotplotTables>>
