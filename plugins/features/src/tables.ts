import { tablesFeatureAdapter } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import {
  DEFAULT_BYTE_LIMIT,
  joinTables,
  lociOf,
} from '@jbrowse/core/data_adapters/tables'
import { resolvePalette } from '@jbrowse/core/ui/palette'
import { colorKeyTables } from '@jbrowse/core/ui/rampKey'
import { abgrToHex, cssColorToHex } from '@jbrowse/core/util/colorBits'
import { GROUP_LABEL_HEIGHT } from '@jbrowse/display-kit/groupLabelStyle'
import {
  byteGatedFetchRegions,
  windowFrames,
  regionBlocks,
} from '@jbrowse/display-kit/regionHost'
import { runInAction } from 'mobx'

import { labelColors } from './LinearBasicDisplay/components/labelColors.ts'
import { forEachDisplayLabel } from './LinearBasicDisplay/components/labelPositioning.ts'
import {
  PEPTIDE_HALO_COLOR,
  forEachRenderedPeptide,
  peptideBaselinePx,
  peptideFill,
} from './LinearBasicDisplay/components/peptidePositioning.ts'
import { resolveMapColors } from './LinearBasicDisplay/components/resolveRegionColors.ts'
import { chevronGridWindow } from './LinearBasicDisplay/components/sharedRendererConstants.ts'
import { sectionIdsOf } from './LinearBasicDisplay/facet.ts'
import { countTruncatedFeatures } from './LinearBasicDisplay/layoutQueries.ts'
import {
  ARROW_LENGTH_PX,
  STEM_HALF_H_PX,
} from './LinearBasicDisplay/passes/shaders/arrow.consts.generated.ts'
import {
  arrowDraws,
  arrowHeadHalfHeightPx,
} from './LinearBasicDisplay/passes/shaders/arrow.js.generated.ts'
import {
  CHEVRON_H_PX,
  CHEVRON_W_PX,
} from './LinearBasicDisplay/passes/shaders/chevron.consts.generated.ts'
import { chevronHalfHeightPx } from './LinearBasicDisplay/passes/shaders/chevron.js.generated.ts'
import {
  INSET_HEIGHT_FRACTION,
  RECT_FLAG_INSET,
} from './LinearBasicDisplay/passes/shaders/rectInstance.generated.ts'
import { isPlacedRow } from './LinearBasicDisplay/rowPlacement.ts'
import { centerShrink } from './RenderFeatureDataRPC/collect/emitPrimitives.ts'
import { packRenderArrays } from './RenderFeatureDataRPC/packRenderArrays.ts'
import { ROOT_CHILD_ORDINAL } from './RenderFeatureDataRPC/rpcTypes.ts'
import { shouldRenderPeptideText } from './RenderFeatureDataRPC/zoomThresholds.ts'
import {
  createFeatureStaticHost,
  fetchFeatureRegions,
} from './shared/featureStaticHost.ts'

import type {
  LabelPlacementContext,
  LabelRenderContext,
} from './LinearBasicDisplay/components/labelPositioning.ts'
import type {
  FeatureFacet,
  FeatureGroupSection,
} from './LinearBasicDisplay/facet.ts'
import type { FieldPalette } from './RenderFeatureDataRPC/colorClasses.ts'
import type {
  FeatureDataResult,
  FlatbushItem,
  SubfeatureInfo,
} from './RenderFeatureDataRPC/rpcTypes.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { TablesRegion } from '@jbrowse/core/data_adapters/tables'
import type { ColorScale } from '@jbrowse/core/ui/colorScale'
import type { Feature } from '@jbrowse/core/util'

export interface FeatureTablesArgs {
  adapterConfig: Record<string, unknown>
  /** The assembly's sequence adapter, for a CDS painted by reading frame. */
  sequenceAdapter?: Record<string, unknown>
  /**
   * The regions read as a view lays them end to end, such as a gene's
   * exons with the introns collapsed: one layout across all of them, as the
   * display packs every region of a contig together, so a feature crossing
   * regions keeps its row. Each table's rows name their region's index.
   */
  regions: TablesRegion[]
  /**
   * The regions the view displays, which `regions` are windows into: one
   * locus's whole contig, as the browser shows a locus. The display fetches
   * and packs over each window and the view's margin around it, clamped to the
   * region displayed, and the tables list what the windows show. Unset,
   * `regions` themselves.
   */
  displayedRegions?: TablesRegion[]
  /**
   * The display's config as a track's `displays` entry writes it:
   * `encoding`, `compactness`, `collapsed`, `labels`, `transcripts.mode`,
   * `filter`, `mark`, `facet` and the rest of a `LinearBasicDisplay`'s slots. Unset draws the
   * default display.
   */
  display?: Record<string, unknown>
  /**
   * The zoom the display lays out at, in bp per screen px: what decides
   * whether names fit beside features, which arrows and chevrons draw, and
   * how `auto` modes resolve.
   */
  bpPerPx: number
  /** Paint each CDS by its reading frame, as the view's "Color by CDS" does. */
  colorByFrame?: boolean
  /**
   * Translate each CDS over `sequenceAdapter` once the zoom reaches a base a
   * px, as the view's "Show amino acids when zoomed in" does: codon stripes in
   * `rects`, and each residue in `aminoAcids`. On by default, as in the view.
   */
  aminoAcids?: boolean
  /**
   * The genetic code for a CDS whose feature names no `transl_table`, over
   * the assembly's code for its contig.
   */
  geneticCodeId?: number
  /**
   * The assembly's genetic code for a contig, which the display reads per
   * region.
   */
  assemblyGeneticCodeId?: (refName: string) => number
  /**
   * The most compressed bytes the regions may need together, refused off the
   * index before any feature is fetched. 200 MB by default.
   */
  byteLimit?: number
}

// The packer leaves a feature past its row ceiling at `OFFSCREEN_Y`, and a
// table row a million px up is no row: those features and their primitives
// leave every table, as do the ones `isShown` leaves in the fetch's margin.
// `row` maps a lane's feature index to its row in the `features` table, -1
// for one left out.
function placedFeatures(
  d: FeatureDataResult,
  isShown: (item: FlatbushItem) => boolean,
) {
  const items: FlatbushItem[] = []
  const row: number[] = []
  for (const item of d.flatbushItems) {
    const placed = isPlacedRow(item.topPx) && isShown(item)
    row.push(placed ? items.length : -1)
    if (placed) {
      items.push(item)
    }
  }
  return {
    items,
    featureIndex: new Map(items.map((item, i) => [item.featureId, i])),
    keep: (featureIndices: Uint32Array) => {
      const keep: number[] = []
      for (let i = 0; i < featureIndices.length; i++) {
        if (row[featureIndices[i]!]! >= 0) {
          keep.push(i)
        }
      }
      return keep
    },
    feature: (laneFeatureIndex: number) => row[laneFeatureIndex]!,
  }
}

/**
 * The transcript a gene's primitive draws, as a row of `subfeatures`, -1 for a
 * feature's own: the worker stamps each child's primitives with the child's
 * ordinal, as it stamps the child's own entry, the first in its range.
 */
function subfeatureLookup(
  d: FeatureDataResult,
  subfeatures: readonly SubfeatureInfo[],
) {
  const index = new Map<string, number>()
  subfeatures.forEach((s, i) => {
    const key = `${s.parentFeatureId}\t${s.childOrdinal}`
    if (s.childOrdinal !== undefined && !index.has(key)) {
      index.set(key, i)
    }
  })
  return (laneFeatureIndex: number, ordinal: number | undefined) =>
    ordinal === undefined || ordinal === ROOT_CHILD_ORDINAL
      ? -1
      : (index.get(
          `${d.flatbushItems[laneFeatureIndex]!.featureId}\t${ordinal}`,
        ) ?? -1)
}

type SubfeatureOf = ReturnType<typeof subfeatureLookup>

type PlacedFeatures = ReturnType<typeof placedFeatures>

/**
 * Each codon piece the translation lays over a CDS box in the region, and the letter the
 * display writes over it at this zoom: `text` is empty where the display
 * writes none, too zoomed out or in a box too short for its font.
 */
function aminoAcidTable(
  d: FeatureDataResult,
  rows: PlacedFeatures,
  subfeatureOf: SubfeatureOf,
  region: { start: number; end: number },
  widthPx: number,
  bpPerPx: number,
) {
  const items = (d.aminoAcidOverlay ?? []).filter(
    aa =>
      rows.feature(aa.flatbushIdx) >= 0 &&
      aa.endBp > region.start &&
      aa.startBp < region.end,
  )
  const cells = new Map<
    (typeof items)[number],
    { text: string; size: number }
  >()
  if (shouldRenderPeptideText(bpPerPx)) {
    forEachRenderedPeptide(
      { ...d, aminoAcidOverlay: items },
      { ...region, screenStartPx: 0, screenEndPx: widthPx },
      (item, cell) => {
        cells.set(item, { text: cell.text, size: cell.fontSize })
      },
    )
  }
  return {
    start: items.map(aa => aa.startBp),
    end: items.map(aa => aa.endBp),
    aminoAcid: items.map(aa => aa.aminoAcid),
    proteinIndex: items.map(aa => aa.proteinIndex),
    top: items.map(aa => aa.topPx),
    height: items.map(aa => aa.heightPx),
    stopOrNonTriplet: items.map(aa => aa.isStopOrNonTriplet),
    translExcept: items.map(aa => aa.isTranslExcept),
    text: items.map(aa => cells.get(aa)?.text ?? ''),
    fontSize: items.map(aa => cells.get(aa)?.size ?? 0),
    y: items.map(aa => peptideBaselinePx(aa, cells.get(aa)?.size ?? 0)),
    color: items.map(aa => cssColorToHex(peptideFill(aa))),
    feature: items.map(aa => rows.feature(aa.flatbushIdx)),
    subfeature: items.map(aa => subfeatureOf(aa.flatbushIdx, aa.childOrdinal)),
  }
}

function take<T>(lane: ArrayLike<T>, keep: readonly number[]) {
  return keep.map(i => lane[i]!)
}

/**
 * The intron lines' chevrons where the display draws them: on the genome grid
 * `chevronGridWindow` walks, for each line whose box is tall enough to carry
 * one, pointing along its direction.
 */
function chevrons(
  d: FeatureDataResult,
  lines: readonly number[],
  rows: PlacedFeatures,
  bpPerPx: number,
  subfeatureOf: SubfeatureOf,
) {
  const out = {
    position: [] as number[],
    y: [] as number[],
    halfHeight: [] as number[],
    direction: [] as number[],
    color: [] as string[],
    feature: [] as number[],
    subfeature: [] as number[],
  }
  for (const i of lines) {
    const direction = d.lineDirections[i]!
    const start = d.linePositions[i * 2]!
    const halfH = chevronHalfHeightPx(d.lineHeights[i]!)
    if (direction !== 0 && halfH > 0) {
      const { grid, phase, first, last } = chevronGridWindow(
        start,
        d.linePositions[i * 2 + 1]! - start,
        bpPerPx,
      )
      for (let k = first; k <= last; k++) {
        out.position.push(start + phase + k * grid)
        out.y.push(d.lineYs[i]!)
        out.halfHeight.push(halfH)
        out.direction.push(direction)
        out.color.push(abgrToHex(d.lineColors[i]!))
        out.feature.push(rows.feature(d.lineFeatureIndices[i]!))
        out.subfeature.push(
          subfeatureOf(d.lineFeatureIndices[i]!, d.lineChildOrdinals[i]),
        )
      }
    }
  }
  return out
}

/**
 * The strand arrows off feature ends where the display draws them: a feature
 * narrower on screen than `arrowDraws` allows gets none.
 */
function arrows(
  d: FeatureDataResult,
  rows: PlacedFeatures,
  bpPerPx: number,
  subfeatureOf: SubfeatureOf,
) {
  const out = {
    position: [] as number[],
    y: [] as number[],
    direction: [] as number[],
    headHalfHeight: [] as number[],
    color: [] as string[],
    feature: [] as number[],
    subfeature: [] as number[],
  }
  for (const i of rows.keep(d.arrowFeatureIndices)) {
    if (arrowDraws(d.arrowWidthsBp[i]! / bpPerPx, d.arrowGene[i] === 1)) {
      out.position.push(d.arrowXs[i]!)
      out.y.push(d.arrowYs[i]!)
      out.direction.push(d.arrowDirections[i]!)
      out.headHalfHeight.push(arrowHeadHalfHeightPx(d.arrowHeights[i]!))
      out.color.push(abgrToHex(d.arrowColors[i]!))
      out.feature.push(rows.feature(d.arrowFeatureIndices[i]!))
      out.subfeature.push(
        subfeatureOf(d.arrowFeatureIndices[i]!, d.arrowChildOrdinals[i]),
      )
    }
  }
  return out
}

// An export reads one assembly's regions and names it nowhere, so its layout
// keys each contig under one empty name.
const TABLES_ASSEMBLY = ''

/**
 * #api
 * A region's features, or several regions', as the feature display
 * (`LinearBasicDisplay`) fetches, shapes, lays out and colors them, as
 * tables: each top-level feature on the
 * row the display's layout gives it, the boxes, intron lines, chevrons and
 * strand arrows its glyph draws, its transcripts, the labels the display
 * shows beside it at this zoom, the residues it writes over a zoomed-in CDS,
 * and the color key, a ramp's as `ramps`
 * (`rampKeyOf`). For a host that draws them itself, such as R through V8. The
 * adapters must be registered on `pluginManager`.
 *
 * Coordinates are 0-based genomic; every `y`, `top` and height is in the
 * display's px, down from the track's top, `feature` is a 0-based index into
 * `features`, and `region` the index of the row's region. Regions of one
 * contig share one layout, as the display packs them, so a feature crossing
 * them is listed in each on the same row. The layout is the display's under
 * its `heightMode` and `height`: `fit` (the default) runs the display's fit
 * ladder, so the labels, isoforms and row heights the browser gives up to fit
 * the track are given up here too, and `grow` places every feature at full
 * size. The layout packs what was fetched over `fetchRegions`, each of
 * `regions` and the view's margin around it, a region apiece, and the tables
 * list the features touching `regions`, each with every mark of its glyph, as
 * the view draws them
 * before its edges clip them. A read of the file's own fields for the
 * features listed reads over `fetchRegions`. A feature in view the packer
 * could not place within its 10000 px row ceiling
 * is left out of every table and counted in `truncated`; the legend keys the
 * boxes the layout kept of the features in view, such a feature included, as
 * the browser's key does.
 *
 * Under a `facet` the display packs a section per value, each under its
 * `sectionLabelHeight` chip row, and `sections` lists them in stacking order:
 * `key`, `label`, and `top` and `height` in px, the chip row included.
 * Ungrouped, there is one section, labelled `''`, from 0 to `height`. Each
 * feature names its section's `label`. A section `facet.hidden` lists leaves
 * every table.
 */
export async function featureTables(
  pluginManager: PluginManager,
  {
    adapterConfig,
    sequenceAdapter,
    regions,
    displayedRegions,
    display = {},
    bpPerPx,
    colorByFrame = false,
    aminoAcids = true,
    geneticCodeId,
    assemblyGeneticCodeId,
    byteLimit = DEFAULT_BYTE_LIMIT,
  }: FeatureTablesArgs,
) {
  const host = createFeatureStaticHost({ id: 'tables', display, pluginManager })
  host.setFrame({
    bpPerPx,
    coarseBpPerPx: bpPerPx,
    colorByFrame,
    showAminoAcids: aminoAcids,
    settledDynamicBlocks: tablesBlocks(regions, bpPerPx),
  })
  const { fetchRegions } = await byteGatedFetchRegions({
    adapter: await tablesFeatureAdapter(
      pluginManager,
      adapterConfig,
      sequenceAdapter,
    ),
    regions,
    displayedRegions,
    byteLimit,
    what: 'features',
  })
  const config = await fetchFeatureRegions(
    pluginManager,
    host,
    fetchRegions.map((region, index) => ({ region, index })),
    {
      adapterConfig,
      sequenceAdapter,
      geneticCodeId,
      assemblyGeneticCodeId,
      frames: windowFrames(regions, displayedRegions).map(frame => ({
        assemblyName: '',
        ...frame,
      })),
    },
  )
  // One batch, so every read shares one fit solve.
  const band = runInAction(() => ({
    rpcDataMap: host.rpcDataMap,
    laid: host.laidOutDataMap,
    renderedLabels: host.renderedLabels,
    groupSections: host.groupSections,
    facet: host.facet,
    hiddenGroupFeatureIds: host.hiddenGroupFeatureIds,
    fieldPalette: host.fieldPalette,
    scales: host.derivedColorScales,
    showChevrons: host.showChevrons,
    fontSize: host.labelFontSize,
    onScreen: host.onScreenFeatureIds,
  }))
  return {
    ...featureBandTables(band, regions, bpPerPx),
    bpPerPx,
    config,
    fetchRegions,
  }
}

/**
 * The blocks a tables read lays `regions` out in at `bpPerPx`, end to end, as
 * a static host's `settledDynamicBlocks`.
 */
export function tablesBlocks(
  regions: readonly { refName: string; start: number; end: number }[],
  bpPerPx: number,
) {
  return regionBlocks(regions).map(b => ({
    ...b,
    assemblyName: TABLES_ASSEMBLY,
    widthPx: (b.end - b.start) / bpPerPx,
  }))
}

/** What a laid-out feature band hands its tables, read in one batch. */
export interface FeatureBandRead {
  rpcDataMap: ReadonlyMap<number, { flatbushItems: readonly FlatbushItem[] }>
  laid: ReadonlyMap<number, FeatureDataResult>
  renderedLabels: LabelPlacementContext
  groupSections: readonly FeatureGroupSection[]
  facet: FeatureFacet | undefined
  hiddenGroupFeatureIds: ReadonlySet<string> | undefined
  fieldPalette?: FieldPalette
  scales: ColorScale[]
  showChevrons: boolean
  fontSize: number
  onScreen: ReadonlySet<string>
}

/**
 * A feature band laid out over `regions` (`tablesBlocks`) as the tables
 * `featureTables` gives: LinearBasicDisplay's, or the records band the variant
 * display lays out with the same pipeline.
 */
export function featureBandTables(
  {
    rpcDataMap,
    laid,
    renderedLabels,
    groupSections,
    facet,
    hiddenGroupFeatureIds,
    fieldPalette,
    scales,
    showChevrons,
    fontSize,
    onScreen,
  }: FeatureBandRead,
  regions: readonly TablesRegion[],
  bpPerPx: number,
) {
  const items = [...rpcDataMap.values()].flatMap(raw => raw.flatbushItems)
  const sectionOf = facet ? sectionIdsOf(facet) : undefined
  const isHidden = (item: FlatbushItem) =>
    !!hiddenGroupFeatureIds?.has(item.featureId)
  const palette = resolvePalette()
  const resolved = resolveMapColors(laid, palette, fieldPalette)
  const key = colorKeyTables(scales)
  const labels = {
    ...renderedLabels,
    geneBars: undefined,
    colors: labelColors(palette),
  }
  const regionLabels = displayLabels(regions, resolved, labels, bpPerPx)
  const joined = joinRegionTables(
    regions.map((r, i) => {
      const d = resolved.get(i) ?? emptyRegionData()
      return laidOutTables(d, {
        isShown: shownIn(onScreen, regionLabels[i]!, d),
        region: r,
        widthPx: (r.end - r.start) / bpPerPx,
        bpPerPx,
        hideChevrons: !showChevrons,
        labels: regionLabels[i]!,
        sectionOf,
      })
    }),
  )
  const sections = facet
    ? groupSections
    : [{ key: '', label: '', top: 0, height: joined.height }]
  if (items.length > 0 && items.every(isHidden)) {
    throw new Error(
      `every section at ${lociOf(regions)} is hidden: its facet's hidden list names them all`,
    )
  }
  return {
    ...joined,
    /**
     * Features in view the packer could not place, which no table lists, each
     * once however many regions it crosses.
     */
    truncated: countTruncatedFeatures(laid, onScreen, hiddenGroupFeatureIds),
    sections: {
      key: sections.map(s => s.key),
      label: sections.map(s => s.label),
      top: sections.map(s => s.top),
      height: sections.map(s => s.height),
    },
    legend: { label: key.legend.label, color: key.legend.color },
    legendTitle: key.legendTitle,
    ramps: key.ramps,
    /** The px sizes the display draws its fixed-size marks at. */
    glyph: {
      fontSize,
      arrowLength: ARROW_LENGTH_PX,
      arrowStemHalfHeight: STEM_HALF_H_PX,
      chevronWidth: CHEVRON_W_PX,
      chevronHeight: CHEVRON_H_PX,
      aminoAcidHalo: cssColorToHex(PEPTIDE_HALO_COLOR),
      sectionLabelHeight: facet ? GROUP_LABEL_HEIGHT : 0,
    },
  }
}

function emptyRegionData(): FeatureDataResult {
  return {
    ...packRenderArrays([], [], [], 0, 0),
    flatbushItems: [],
    subfeatureInfos: [],
    floatingLabelsData: new Map(),
    labelKinds: { name: false, description: false, subfeature: false },
    featureCount: 0,
    hasMultiIsoformGenes: false,
  }
}

/**
 * Whether a region's tables list a feature: it touches the window, or the
 * window shows a label of it or of one of its transcripts.
 */
function shownIn(
  onScreen: ReadonlySet<string>,
  labels: readonly TableLabel[],
  d: FeatureDataResult,
) {
  const labelled = new Set(labels.map(l => l.featureId))
  for (const s of d.subfeatureInfos) {
    if (labelled.has(s.featureId)) {
      labelled.add(s.parentFeatureId)
    }
  }
  return (item: FlatbushItem) =>
    onScreen.has(item.featureId) || labelled.has(item.featureId)
}

interface TableLabel {
  featureId: string
  text: string
  kind: string
  position: number
  y: number
  fontSize: number
  color: string
}

/**
 * The labels the display shows across `regions` laid end to end, each under
 * the region `forEachDisplayLabel` emits it from: one call over every region,
 * as the display makes, so a feature crossing several is labelled once.
 */
export function displayLabels(
  regions: readonly { start: number; end: number }[],
  dataMap: ReadonlyMap<number, FeatureDataResult>,
  context: LabelRenderContext,
  bpPerPx: number,
) {
  let screenStartPx = 0
  const bounds = regions.map((r, displayedRegionIndex) => {
    const startPx = screenStartPx
    screenStartPx += (r.end - r.start) / bpPerPx
    return {
      start: r.start,
      end: r.end,
      screenStartPx: startPx,
      screenEndPx: screenStartPx,
      displayedRegionIndex,
    }
  })
  const out = regions.map((): TableLabel[] => [])
  forEachDisplayLabel(bounds, dataMap, context, (featureId, placed, vr) => {
    for (const p of placed) {
      if (p.kind !== 'more') {
        out[vr.displayedRegionIndex]!.push({
          featureId,
          text: p.label.text,
          kind: p.kind === 'desc' ? 'description' : p.kind,
          position: vr.start + (p.labelX - vr.screenStartPx) * bpPerPx,
          y: p.labelY,
          fontSize: p.fontSize,
          color: cssColorToHex(p.color),
        })
      }
    }
  })
  return out
}

/**
 * One laid-out region as tables, every `feature` column an index into
 * `features`: the features the packer placed, their boxes, lines, chevrons,
 * arrows and transcripts, and `labels` (`displayLabels`), each feature naming
 * the label `sectionOf` gives it. Pure in `d`, so a test stands a region up
 * without an adapter.
 */
export function laidOutTables(
  d: FeatureDataResult,
  {
    region,
    widthPx,
    bpPerPx,
    hideChevrons,
    labels: placed,
    sectionOf,
    isShown = () => true,
  }: {
    region: { start: number; end: number }
    widthPx: number
    bpPerPx: number
    hideChevrons: boolean
    labels: readonly TableLabel[]
    sectionOf?: (item: FlatbushItem) => { label: string }
    isShown?: (item: FlatbushItem) => boolean
  },
) {
  const rows = placedFeatures(d, isShown)
  const { items, featureIndex } = rows
  const subfeatures = d.subfeatureInfos.filter(s =>
    featureIndex.has(s.parentFeatureId),
  )
  const subfeatureIndex = new Map(subfeatures.map((s, i) => [s.featureId, i]))
  const subfeatureOf = subfeatureLookup(d, subfeatures)
  const labels = {
    text: placed.map(p => p.text),
    kind: placed.map(p => p.kind),
    position: placed.map(p => p.position),
    y: placed.map(p => p.y),
    fontSize: placed.map(p => p.fontSize),
    color: placed.map(p => p.color),
    feature: placed.map(p => {
      const sub = subfeatureIndex.get(p.featureId)
      return featureIndex.get(
        sub === undefined ? p.featureId : subfeatures[sub]!.parentFeatureId,
      )!
    }),
    subfeature: placed.map(p => subfeatureIndex.get(p.featureId) ?? -1),
  }

  const rects = rows.keep(d.rectFeatureIndices)
  const rectYs = rects.map(i =>
    d.rectDensityFade[i]! & RECT_FLAG_INSET
      ? centerShrink(d.rectYs[i]!, d.rectHeights[i]!, INSET_HEIGHT_FRACTION)
      : [d.rectYs[i]!, d.rectHeights[i]!],
  )
  const lines = rows.keep(d.lineFeatureIndices)
  return {
    features: {
      id: items.map(item => item.featureId),
      name: items.map(item => item.name ?? ''),
      type: items.map(item => item.type ?? ''),
      start: items.map(item => item.startBp),
      end: items.map(item => item.endBp),
      strand: items.map(item => item.strand ?? 0),
      top: items.map(item => item.topPx),
      bottom: items.map(item => item.bottomPx),
      gene: items.map(item => !!item.gene),
      section: items.map(item => sectionOf?.(item).label ?? ''),
    },
    subfeatures: {
      id: subfeatures.map(s => s.featureId),
      name: subfeatures.map(s => s.displayLabel ?? ''),
      type: subfeatures.map(s => s.type ?? ''),
      start: subfeatures.map(s => s.startBp),
      end: subfeatures.map(s => s.endBp),
      top: subfeatures.map(s => s.topPx),
      bottom: subfeatures.map(s => s.bottomPx),
      feature: subfeatures.map(s => featureIndex.get(s.parentFeatureId)!),
    },
    rects: {
      start: rects.map(i => d.rectPositions[i * 2]!),
      end: rects.map(i => d.rectPositions[i * 2 + 1]!),
      top: rectYs.map(([top]) => top),
      height: rectYs.map(([, height]) => height),
      color: take(d.rectColors, rects).map(abgrToHex),
      feature: take(d.rectFeatureIndices, rects).map(rows.feature),
      subfeature: rects.map(i =>
        subfeatureOf(d.rectFeatureIndices[i]!, d.rectChildOrdinals[i]),
      ),
    },
    lines: {
      start: lines.map(i => d.linePositions[i * 2]!),
      end: lines.map(i => d.linePositions[i * 2 + 1]!),
      y: take(d.lineYs, lines),
      color: take(d.lineColors, lines).map(abgrToHex),
      feature: take(d.lineFeatureIndices, lines).map(rows.feature),
      subfeature: lines.map(i =>
        subfeatureOf(d.lineFeatureIndices[i]!, d.lineChildOrdinals[i]),
      ),
    },
    chevrons: chevrons(
      d,
      hideChevrons ? [] : lines,
      rows,
      bpPerPx,
      subfeatureOf,
    ),
    arrows: arrows(d, rows, bpPerPx, subfeatureOf),
    aminoAcids: aminoAcidTable(d, rows, subfeatureOf, region, widthPx, bpPerPx),
    labels,
    height: items.reduce((max, item) => Math.max(max, item.bottomPx), 0),
  }
}

type RegionTables = ReturnType<typeof laidOutTables>

/**
 * Each region's tables as one set: every row names its region's index, and
 * every `feature` and `subfeature` index points into the joined `features`
 * and `subfeatures`. A feature crossing regions is listed in each.
 */
function joinRegionTables(parts: RegionTables[]) {
  return {
    ...joinTables(
      parts.map(({ height, ...tables }, region) => ({
        columns: { region },
        tables,
      })),
      { feature: 'features', subfeature: 'subfeatures' },
    ),
    height: Math.max(0, ...parts.map(part => part.height)),
  }
}

/**
 * The keys JBrowse gives a feature itself, or decodes into the glyph's marks,
 * rather than reading as one of the file's fields.
 */
const JBROWSE_KEYS = new Set([
  'refName',
  'start',
  'end',
  'strand',
  'type',
  'name',
  'id',
  'uniqueId',
  'parentId',
  'subfeatures',
  'blockCount',
  'blockSizes',
  'blockStarts',
  'chromStarts',
])

/**
 * A field's declaration: `type` (`Integer`, `Float`, `String` or `Flag`),
 * `number` (`1` for one value a record, `.` for a list), and `description`,
 * as a VCF header declares an INFO key.
 */
interface FieldDeclaration {
  type: string
  number: string
  description: string
}

/** GFF3's own columns beside column 9. */
const GFF3_COLUMNS: Record<string, FieldDeclaration> = {
  source: { type: 'String', number: '1', description: 'GFF3 column 2' },
  score: { type: 'Float', number: '1', description: 'GFF3 column 6' },
  phase: { type: 'Integer', number: '1', description: 'GFF3 column 8' },
}

/** The attributes the GFF3 spec says may hold several values. */
const GFF3_LISTS = new Set([
  'Parent',
  'Alias',
  'Note',
  'Dbxref',
  'Ontology_term',
])

const AUTOSQL_INTEGERS = new Set([
  'int',
  'uint',
  'short',
  'ushort',
  'byte',
  'ubyte',
])
const AUTOSQL_FLOATS = new Set(['float', 'double', 'bigint'])

interface AutoSqlField {
  type: string
  name: string
  comment: string
  size?: number | string
}

function declaresAutoSql(
  adapter: object,
): adapter is { getAutoSqlFields: () => Promise<AutoSqlField[]> } {
  return 'getAutoSqlFields' in adapter
}

function autoSqlDeclaration(field: AutoSqlField): FieldDeclaration {
  return {
    type: AUTOSQL_INTEGERS.has(field.type)
      ? 'Integer'
      : AUTOSQL_FLOATS.has(field.type)
        ? 'Float'
        : 'String',
    number: field.size !== undefined && field.type !== 'char' ? '.' : '1',
    description: field.comment,
  }
}

type Fields = Record<string, unknown>

/**
 * A feature's fields as its file states them. A GFF3 feature's are its source,
 * score and phase, then column 9 keyed as the file writes it, where a key
 * repeating one of those three replaces it. Any other feature's are its
 * serialized form less the keys JBrowse gives it.
 */
function isGff3(
  feature: Feature,
): feature is Feature & { fileAttributes: () => Record<string, string[]> } {
  return 'fileAttributes' in feature
}

function fileFields(feature: Feature): Fields {
  if (isGff3(feature)) {
    return {
      source: feature.get('source'),
      score: feature.get('score'),
      phase: feature.get('phase'),
      ...feature.fileAttributes(),
    }
  }
  const fields: Fields = {}
  for (const [key, value] of Object.entries(feature.toJSON())) {
    if (!JBROWSE_KEYS.has(key)) {
      fields[key] = value
    }
  }
  return fields
}

const isMissing = (v: unknown) => v === undefined || v === null || v === ''

/**
 * Each key the rows give, declared: as `declared` names it (a GFF3's own
 * columns, a BED's autoSql), else typed off its values, `.` where the GFF3
 * spec lets it list several or a row gives several, and `String` where any
 * value is text. A declared number the parser reads as text, as a BED's
 * `reserved` column reads as an itemRgb, is text.
 */
function declare(
  rows: readonly (Fields | undefined)[],
  declared: Record<string, FieldDeclaration>,
) {
  const out = new Map<string, FieldDeclaration>()
  const values = new Map<string, unknown[]>()
  for (const row of rows) {
    for (const [key, value] of Object.entries(row ?? {})) {
      if (!isMissing(value)) {
        const seen = values.get(key) ?? []
        seen.push(value)
        values.set(key, seen)
      }
    }
  }
  for (const [key, seen] of values) {
    const flat = seen.flatMap(v => (Array.isArray(v) ? v : [v]))
    const numbers = flat.every(v => typeof v === 'number')
    const declaration = declared[key]
    out.set(
      key,
      declaration
        ? {
            ...declaration,
            type:
              declaration.type === 'String' || numbers
                ? declaration.type
                : 'String',
          }
        : {
            type: flat.every(v => typeof v === 'boolean')
              ? 'Flag'
              : flat.every(v => typeof v === 'number')
                ? flat.every(v => Number.isInteger(v))
                  ? 'Integer'
                  : 'Float'
                : 'String',
            number:
              GFF3_LISTS.has(key) ||
              seen.some(v => Array.isArray(v) && v.length > 1)
                ? '.'
                : '1',
            description: '',
          },
    )
  }
  return out
}

/**
 * Each declared key's values over `rows`, a column per key aligned to them,
 * null where a row lacks the key: one value a row under `number` 1, a list a
 * row under any other.
 */
function fieldColumns(
  rows: readonly (Fields | undefined)[],
  declarations: ReadonlyMap<string, FieldDeclaration>,
) {
  const columns: Record<string, unknown[]> = {}
  for (const [key, { number }] of declarations) {
    columns[key] = rows.map(row => {
      const v = row?.[key]
      const list = isMissing(v) ? [] : Array.isArray(v) ? v : [v]
      return number === '1'
        ? list.length
          ? list[0]
          : null
        : list.length
          ? list.map(x => (isMissing(x) ? null : x))
          : null
    })
  }
  return columns
}

/**
 * #api
 * The fields the file states for the features and transcripts a feature
 * table lists, by its `features.id` and `subfeatures.id`: `attributes` and
 * `subfeatureAttributes`, each key a column aligned to them, null where a
 * record lacks it, and `attributeFields`, each key's `type`, `number` and
 * `description`. A GFF3 keeps its column-9 keys as written (`ID`, `Name`,
 * `Parent`), each a `String`, beside `source`, `score` and `phase`; a BED or
 * BigBed declares its columns' types in its autoSql, where the parser reads
 * them so. A key the file does not
 * declare (a GFF3 has no header) is typed off its values, and its columns are
 * the keys the region's records use. A key takes a list a record (`number`
 * `.`) where the spec lets it list several (a GFF3's `Parent`, `Alias`,
 * `Note`, `Dbxref` and `Ontology_term`, an autoSql array) or a record lists
 * several. The keys JBrowse gives a feature (`start`, `type`, ...) or decodes
 * into its glyph (`blockSizes`, ...) stay out.
 */
export async function featureAttributeTables(
  pluginManager: PluginManager,
  {
    adapterConfig,
    sequenceAdapter,
    regions,
    ids,
    subfeatureIds,
  }: {
    adapterConfig: Record<string, unknown>
    sequenceAdapter?: Record<string, unknown>
    regions: TablesRegion[]
    ids: readonly string[]
    subfeatureIds: readonly string[]
  },
) {
  const adapter =
    ids.length || subfeatureIds.length
      ? await tablesFeatureAdapter(
          pluginManager,
          adapterConfig,
          sequenceAdapter,
        )
      : undefined
  const byId = new Map<string, Feature>()
  const walk = (feature: Feature) => {
    byId.set(feature.id(), feature)
    for (const child of feature.children?.() ?? []) {
      walk(child)
    }
  }
  const features = adapter
    ? await adapter.getFeaturesInMultipleRegionsArray(
        regions.map(r => ({ assemblyName: '', ...r })),
        {},
      )
    : []
  for (const feature of features) {
    walk(feature)
  }
  const autoSqlFields =
    adapter && declaresAutoSql(adapter) ? await adapter.getAutoSqlFields() : []
  const declared: Record<string, FieldDeclaration> = {
    ...(features.some(isGff3) ? GFF3_COLUMNS : {}),
    ...Object.fromEntries(
      autoSqlFields.map(f => [f.name, autoSqlDeclaration(f)]),
    ),
  }
  const fieldsOf = (id: string) => {
    const feature = byId.get(id)
    return feature && fileFields(feature)
  }
  const rows = ids.map(fieldsOf)
  const subRows = subfeatureIds.map(fieldsOf)
  const declarations = declare([...rows, ...subRows], declared)
  return {
    attributes: fieldColumns(rows, declarations),
    subfeatureAttributes: fieldColumns(subRows, declarations),
    attributeFields: {
      key: [...declarations.keys()],
      type: [...declarations.values()].map(d => d.type),
      number: [...declarations.values()].map(d => d.number),
      description: [...declarations.values()].map(d => d.description),
    },
  }
}

export type FeatureTables = Omit<
  Awaited<ReturnType<typeof featureTables>>,
  'fetchRegions'
>
