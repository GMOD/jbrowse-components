import { categoricalField } from '@jbrowse/core/util/categoricalField'
import { rampDomain } from '@jbrowse/core/util/colorRamp'
import { FIT_ROWS, resolveRowHeight } from '@jbrowse/core/util/resolveRowHeight'
import { sectionChipsWidth } from '@jbrowse/display-kit/groupLabelStyle'
import { keyWindowsOf } from '@jbrowse/display-kit/keyWindows'
import { fieldHeading } from '@jbrowse/display-kit/sectionsHeading'
import {
  sameAsLast,
  stableIdentityComputed,
} from '@jbrowse/display-kit/stableIdentityComputed'
import { viewRegionTable } from '@jbrowse/display-kit/viewRegionTable'
import {
  YSCALEBAR_LABEL_OFFSET,
  leftAxisGutterWidth,
} from '@jbrowse/display-ui'
import { createEncodeMemo } from '@jbrowse/render-core/encodeMemo'
import { RowKeys, linksOnCanvas } from '@jbrowse/render-core/marks'
import { leavesRoom } from '@jbrowse/render-core/marks/sparseSpans'
import { canvasWideBlock } from '@jbrowse/render-core/renderBlock'
import { rowFieldValue, sidebarPanelWidth } from '@jbrowse/tree-sidebar'
import {
  autoscaleDomainFromSpans,
  axisPlotBox,
  computeSpanStats,
  resolveRenderState,
  resolveSymlogConstant,
  visibleStats,
  widenRangeToRules,
} from '@jbrowse/wiggle-core'
import { computed } from 'mobx'

import {
  facetLayout,
  knownFacetSections,
  rowsLayout,
  sectionsInWindow,
  sectionsOn,
  unsplitRegion,
} from './facet.ts'
import { regionsKeyOnScreen } from './keyOnScreen.ts'
import {
  buildMarkLegend,
  colorSection,
  constantKeyScales,
  sizeKeyScales,
  keySettingOf,
  markColorScales,
  paintScaleOf,
} from './legend.ts'
import {
  createLinkOwners,
  mateRegionsOf,
  withMateRegions,
} from './linkOwners.ts'
import {
  baselineReached,
  layerSpans,
  linkSpans,
  valueInsetPxOf,
} from './markAutoscale.ts'
import { withMarkColors } from './markColor.ts'
import {
  MIN_MARK_WIDTH_PX,
  footRegions,
  highestRow,
  linkChannelsOf,
  linkParamsOf,
  markRowHeightPx,
} from './markList.ts'
import { withRowColors } from './rowColors.ts'
import { ROW_GROUP_FIELD } from './rowGroups.ts'
import {
  MAX_STACK_ROWS,
  drawnKeysOf,
  drawnRegion,
  facetRowName,
  facetRowTable,
  keyRegion,
  listingNamesRows,
  markRowTable,
  sectionRowName,
  sparseFlags,
  stackRowTable,
} from './rowTable.ts'
import { rowGapsOf, rowQuartileGaps } from './sparseRows.ts'

import type { FacetLayout } from './facet.ts'
import type { LinksOnScreen } from './keyOnScreen.ts'
import type { MarkLegendSection } from './legend.ts'
import type { MateRegion, OwnerRegion } from './linkOwners.ts'
import type { RegionLayer } from './markAutoscale.ts'
import type { ColorSource } from './markColor.ts'
import type { MarkRowsHost } from './markConfigViews.ts'
import type {
  MarkRegionData,
  MarkRenderState,
  StoredLayer,
} from './markList.ts'
import type { RowColors } from './rowColors.ts'
import type { RowKeySpace } from './rowTable.ts'
import type {
  ListedRowSource,
  RowSourceListing,
} from '@jbrowse/core/data_adapters/BaseAdapter/rowSources'
import type { ColorScale } from '@jbrowse/core/ui/colorScale'
import type { SizeScaleTable } from '@jbrowse/core/util/markEncoding'
import type { RegionHost } from '@jbrowse/display-kit/regionHost'
import type {
  LinkRegion,
  LinkSizeScale,
  MarkColorScale,
  RowTable,
} from '@jbrowse/render-core/marks'
import type { Row, RowBand, SvgSidebarProps } from '@jbrowse/tree-sidebar'
import type {
  ScaleType,
  ValueScale,
  ValueScaleRule,
  YAxis,
} from '@jbrowse/wiggle-core'

const NO_REGIONS: ReadonlyMap<number, MarkRegionData> = new Map()
const NO_LINK_REGIONS: readonly LinkRegion[] = []

/** What a mark display reads off the linear genome view it is drawn in. */
type MarkViewFrame = Pick<
  RegionHost,
  | 'initialized'
  | 'bpPerPx'
  | 'offsetPx'
  | 'coarseBpPerPx'
  | 'coarseOffsetPx'
  | 'displayedRegions'
  | 'settledDynamicBlocks'
  | 'displayedRegionOffsetsPx'
>

/** What {@link markRowListingViews} reads beside the request. */
export type MarkListingHost = MarkRowsHost & {
  adapterListing: RowSourceListing | undefined
}

/** Whether the adapter's row listing names the rows drawn. */
export function markRowListingViews(self: MarkListingHost) {
  return {
    /**
     * #getter
     * The adapter's row listing where it names the rows drawn: its field
     * is `rows.field`, or the key a `flatten` in the shared steps wrote
     * over its field; or it names no field, as a BED's samples table.
     * Undefined for an adapter that lists no rows, for one that lists
     * another field, and until the listing for the current adapter config
     * arrives.
     */
    get rowListing(): RowSourceListing | undefined {
      const listing = self.adapterListing
      return listing &&
        (listing.field === undefined ||
          listingNamesRows(self.rowsField, listing.field, self.sharedSteps))
        ? listing
        : undefined
    },
  }
}

/** The sources and the guide tree the adapter's row listing names. */
export function markListedSourceViews(self: {
  rowListing: RowSourceListing | undefined
}) {
  return {
    /**
     * #getter
     * The sources the adapter lists whatever a region holds, a
     * multi-BigWig's files or a MAF's species, in the adapter's order; none
     * from a listing naming no field, whose rows the features name.
     */
    get adapterSources(): ListedRowSource[] | undefined {
      const listing = self.rowListing
      return listing?.field === undefined ? undefined : listing.sources
    },
    /**
     * #getter
     * Every source the row listing names, whose label, color and
     * attributes the row of its name takes.
     */
    get listedSources(): ListedRowSource[] | undefined {
      return self.rowListing?.sources
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the guide tree the adapter lists over
     * the rows, a MAF's species tree.
     */
    get guideTreeNewick(): string | undefined {
      return self.rowListing?.tree
    },
  }
}

/**
 * What the regions are resolved from: the fetched layers, the rows the
 * adapter lists, the view's frame and what the rows views say.
 */
export type MarkRegionsHost = MarkRowsHost & {
  host: MarkViewFrame
  featurePayloads: ReadonlyMap<number, MarkRegionData>
  adapterSources: ListedRowSource[] | undefined
  listedSources: ListedRowSource[] | undefined
  trackVisibleRegions: readonly {
    displayedRegionIndex: number
    start: number
    end: number
  }[]
}

/** The rows the loaded regions name. */
export function markDiscoveredRowViews(self: MarkRegionsHost) {
  // Identity-stable, since the layout below keys the upload on it and a
  // region arriving with the same values discovers nothing new.
  const discoveredRows = stableIdentityComputed(() => {
    if (!self.drawsRows) {
      return []
    }
    const field = categoricalField(self.rowsField)
    const listed = new Map(
      self.listedSources?.map(source => [source.name, source]),
    )
    const leading = new Set(self.adapterSources?.map(source => source.name))
    const found = new Set<string>()
    const known = (key: string) => leading.has(key) || found.has(key)
    const shown = self.trackVisibleRegions
    const { visible } = self.markView
    for (const [index, region] of self.featurePayloads) {
      const spans = shown.filter(b => b.displayedRegionIndex === index)
      const sections =
        shown.length === 0
          ? (sectionsOn(region, self.rowsField) ?? [])
          : sectionsInWindow(region, self.rowsField, spans, visible, known)
      for (const { key } of sections) {
        if (!leading.has(key)) {
          found.add(key)
        }
      }
    }
    return [...leading, ...[...found].sort(field.compare)].map((name): Row => {
      const own = listed.get(name)
      const label = own?.label ?? field.label(name)
      return {
        ...own?.attributes,
        name,
        ...(label === name ? {} : { label }),
        ...(own?.color ? { color: own.color } : {}),
      }
    })
  })
  return {
    /**
     * #method
     * `TreeSidebarMixin`'s hook: the `rows.groups` groups, then `field`'s
     * value on each source the adapter lists, since the rows drawn are those
     * the window's features name.
     */
    rowColorDeclaredValues(field: string): readonly string[] {
      return [
        ...new Set([
          ...(field === ROW_GROUP_FIELD
            ? self.rowGroupMatchers.map(g => g.group)
            : []),
          ...(self.listedSources?.map(source =>
            rowFieldValue(source.attributes ?? {}, field),
          ) ?? []),
        ]),
      ]
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: every row the adapter lists over the
     * rows' field, in its order and with its label, color and attributes,
     * so a
     * source with nothing in the loaded regions keeps its row; then the
     * other values the worker split the loaded regions on that have an
     * instance on screen, in the order the field's sections stack, each
     * with what a listing naming no field gives its name. The
     * fetch reaches past the screen on each side, and a row it met only
     * there would stand empty.
     */
    get discoveredRows(): Row[] {
      return discoveredRows.get()
    },
  }
}

/** The key space every row is keyed in. */
export function markRowKeySpaceViews(self: MarkRegionsHost) {
  let keySpace: RowKeySpace & { space: string } = {
    space: '',
    rowKeys: new RowKeys(),
    rowName: sectionRowName,
  }
  return {
    /**
     * #getter
     * The key each row holds across every loaded region, assigned at
     * its first arrival and never moved, and the name it is keyed by:
     * under `rows` its section's value, under a facet that value and
     * the row's depth in it. A new split field, or a switch between
     * `rows` and a facet, is a new key space.
     */
    get rowKeySpace(): RowKeySpace {
      const rows = self.drawsRows
      const space = `${rows ? 'rows' : 'facet'}:${self.splitField ?? ''}`
      if (keySpace.space !== space) {
        keySpace = {
          space,
          rowKeys: new RowKeys(),
          rowName: rows ? sectionRowName : facetRowName,
        }
      }
      return keySpace
    },
  }
}

/** What {@link markRegionViews} reads beside the key space. */
export type MarkKeySpaceHost = MarkRegionsHost &
  ReturnType<typeof markRowKeySpaceViews> & {
    drawnRows: Row[]
    hiddenGroups: ReadonlySet<string>
    rowColorPaintsMarks: boolean
    marksTakingRowColor: boolean[]
    resolvedRowColors: ReadonlyMap<string, string>
    canonicalRefName: (assemblyName: string, refName: string) => string
    isTrackAssembly: (assemblyName: string) => boolean
  }

/**
 * The layout of the sections and the layers as drawn: colored, keyed by
 * row, painted in the rows' colors and, for a link, owned by one region.
 */
export function markRegionViews(self: MarkKeySpaceHost) {
  const layout = stableIdentityComputed(() => {
    if (self.drawsRows) {
      return rowsLayout(self.drawnRows, categoricalField(self.rowsField))
    }
    const { field = '', sort: domain = [] } = self.facet ?? {}
    return facetLayout(
      self.featurePayloads.values(),
      categoricalField(field, { domain }),
      self.hiddenGroups,
      self.markView.visible,
    )
  })
  // A fresh array per read would recolor every region on each read
  // nothing observes, so an equal one keeps the last one's identity.
  const sameColors = sameAsLast<ColorSource[]>()
  // Each region is colored here, first, so the rows, the sections, the
  // legend and the painters all read its colors as if the worker had
  // sent them.
  const colored = createEncodeMemo(
    () => self.featurePayloads,
    () => sameColors(self.markColors),
    withMarkColors,
  )
  const keyed = createEncodeMemo(
    () => (self.splitField === undefined ? NO_REGIONS : colored()),
    () => self.rowKeySpace,
    (region, { rowKeys, rowName }) =>
      keyRegion(region, rowKeys, self.splitField ?? '', rowName),
  )
  const unsplit = createEncodeMemo(
    () => (self.splitField === undefined ? colored() : NO_REGIONS),
    undefined,
    unsplitRegion,
  )
  // A mark naming no color, under a display naming none, paints each
  // row in the row's color where the row has one, and so does a
  // categorical color over the rows' own field (ADR-251).
  const rowColorPaint = stableIdentityComputed((): RowColors | undefined => {
    if (!self.drawsRows || !self.rowColorPaintsMarks) {
      return undefined
    }
    const colors = self.resolvedRowColors
    return colors.size > 0
      ? { marks: self.marksTakingRowColor, colors, field: self.rowsField }
      : undefined
  })
  const rowColored = createEncodeMemo(
    () => keyed(),
    () => rowColorPaint.get(),
    (region, colors) =>
      colors
        ? withRowColors(region, colors, self.rowKeySpace.rowKeys.names)
        : region,
  )
  const drawn = () => (self.splitField === undefined ? unsplit() : rowColored())
  const viewRegions = stableIdentityComputed((): OwnerRegion[] =>
    self.host.displayedRegions.map(r => ({
      refName: r.refName,
      start: r.start,
      end: r.end,
      assemblyName: r.assemblyName,
    })),
  )
  const mateRegions = stableIdentityComputed((): MateRegion[] =>
    mateRegionsOf(viewRegions.get(), assemblyName =>
      self.isTrackAssembly(assemblyName),
    ),
  )
  const canonical = (assemblyName: string, refName: string) =>
    self.canonicalRefName(assemblyName, refName)
  const mated = createEncodeMemo(
    () => (self.hasLinkMark ? drawn() : NO_REGIONS),
    () => mateRegions.get(),
    (data, regions, index) => withMateRegions(data, regions, canonical, index),
  )
  const owners = createLinkOwners()
  return {
    /**
     * #getter
     * The sections drawn over every loaded region, in the domain's order
     * and less the hidden ones, and where each key's rows start; under
     * `rows`, one row per value in the rows' order, which no chip names.
     */
    get facetLayout(): FacetLayout {
      return layout.get()
    },
    /**
     * #getter
     * Whether a chip names each section, at the left over its first row. A
     * facet left over from banded rows, whose field no feature carries, makes
     * one section of no value, which has nothing to name.
     */
    get showsGroupLabels(): boolean {
      const { rows, sections } = this.facetLayout
      return (
        !rows &&
        sections.length > 0 &&
        !(self.facetWouldBand && sections.every(s => s.key === ''))
      )
    },
    /**
     * #getter
     * Every section the Sections dialog lists, hidden or not; none while
     * ungrouped.
     */
    get knownSections() {
      const { facet } = self
      return facet
        ? knownFacetSections(
            self.featurePayloads.values(),
            categoricalField(facet.field, { domain: facet.sort }),
            [...facet.sort, ...self.hiddenGroups],
          )
        : []
    },
    /**
     * #getter
     * The Sections dialog's column header: the facet's field.
     */
    get sectionsHeading() {
      return fieldHeading(self.facet?.field)
    },
    /**
     * #getter
     * The layers the display draws. Under a facet or `rows` every row
     * is a key the row table places, so a chip and the band beside it
     * agree whichever region a span came from, and a reorder, a focus,
     * a hidden section or a deeper section moves no instance. A region
     * is keyed again only when it or the key space moves, which is what
     * the upload re-packs.
     */
    get rpcDataMap(): ReadonlyMap<number, MarkRegionData> {
      return self.hasLinkMark ? owners(mated(), viewRegions.get()) : drawn()
    },
  }
}

type MarkLaidOutHost = MarkKeySpaceHost & ReturnType<typeof markRegionViews>

/** The table placing a split's row keys, and the rows that leave room. */
export function markRowTableViews(self: MarkLaidOutHost) {
  const keyNames = stableIdentityComputed(() => {
    void self.rpcDataMap
    return self.rowKeySpace.rowKeys.names.slice()
  })
  const order = stableIdentityComputed(() =>
    self.drawnRows.map(row => row.name),
  )
  // A row's quartile gap is the data's; only its comparison is the zoom's, so
  // a zoom rebuilds the table only where a row crosses the threshold.
  const sameRects = sameAsLast<boolean[]>()
  const regionGaps = createEncodeMemo(
    () => self.rpcDataMap,
    () =>
      sameRects(
        self.markTypes.map(
          (type, i) => type === 'rect' && !!self.markView.visible[i],
        ),
      ),
    rowGapsOf,
  )
  const rowGaps = computed(() => rowQuartileGaps(regionGaps().values()))
  const sparseKeys = stableIdentityComputed(() => {
    const { bpPerPx } = self.host
    return [...rowGaps.get()]
      .flatMap(([key, gap]) => (leavesRoom(gap, bpPerPx) ? [key] : []))
      .sort((a, b) => a - b)
  })
  return {
    /**
     * #getter
     * `rowKeySpace`'s keys.
     */
    get rowKeys(): RowKeys {
      return self.rowKeySpace.rowKeys
    },
    /**
     * #getter
     * The keys, a stack's rows where nothing splits the features, whose
     * rects leave room at this zoom for the wider floor.
     */
    get sparseRowKeys(): readonly number[] {
      return sparseKeys.get()
    },
    /**
     * #getter
     * The table placing a split's keys: under `rows` a key's slot
     * in the rows' order, hidden where the focus leaves it out; under a
     * facet its section's first row plus its depth, hidden with its
     * section. Rebuilt on a reorder, a focus, a hidden or deeper section
     * or a new row, which uploads one small texture and no instance
     * bytes. Undefined while nothing splits the features.
     */
    get rowTable(): RowTable | undefined {
      const names = keyNames.get()
      const sparse = sparseFlags(sparseKeys.get(), names.length)
      return self.drawsRows
        ? markRowTable(names, order.get(), sparse)
        : self.facet
          ? facetRowTable(names, self.facetLayout, sparse)
          : undefined
    },
  }
}

type MarkRowTableHost = MarkLaidOutHost & ReturnType<typeof markRowTableViews>

/** The keys the row table draws, and the layers over them. */
export function markDrawnKeyViews(self: MarkRowTableHost) {
  const drawnKeys = stableIdentityComputed(() => {
    const table = self.rowTable
    const { rowKeys, rowName } = self.rowKeySpace
    return (
      table &&
      drawnKeysOf(
        table,
        self.rpcDataMap.values(),
        rowKeys,
        self.splitField ?? '',
        rowName,
      )
    )
  })
  const scaled = createEncodeMemo(
    () => self.rpcDataMap,
    () => drawnKeys.get(),
    (data, drawn) => (drawn ? drawnRegion(data, drawn) : data),
  )
  return {
    /**
     * #getter
     * 1 at each key the row table draws, undefined while every key a
     * loaded region has is drawn: a focus or a hidden section moves it,
     * a reorder does not.
     */
    get drawnKeys(): Uint8Array | undefined {
      return drawnKeys.get()
    },
    /**
     * #getter
     * `rpcDataMap` with each layer's key and extents over the instances
     * the row table draws, its lanes shared: what the legend, the axis
     * and the size scales read, so a row the focus or a hidden section
     * hides leaves them as it leaves the plot.
     */
    get scaleDataMap(): ReadonlyMap<number, MarkRegionData> {
      return drawnKeys.get() ? scaled() : self.rpcDataMap
    },
  }
}

/** What {@link markStatsViews} reads beside the drawn layers. */
export type MarkDrawnHost = MarkRowTableHost &
  ReturnType<typeof markDrawnKeyViews> & {
    height: number
    canvasWidthPx: number
    rowsTopOffset: number
    rowsLeadHeight: number
  }

/**
 * The `y` stats in view, the windows the key lists, the plot's inset and
 * box, the row count, and the link marks' sizes and regions.
 */
export function markStatsViews(self: MarkDrawnHost) {
  const keyWindows = stableIdentityComputed(() =>
    self.host.initialized ? keyWindowsOf(self.host.settledDynamicBlocks) : [],
  )
  return {
    /**
     * #getter
     * `linkRegions` where the view last settled, which the axis and the key
     * read so neither follows a frame.
     */
    get settledLinkRegions(): readonly LinkRegion[] {
      const { host } = self
      return self.hasLinkMark && host.initialized
        ? viewRegionTable({
            displayedRegions: host.displayedRegions,
            displayedRegionOffsetsPx: host.displayedRegionOffsetsPx,
            bpPerPx: host.coarseBpPerPx,
            offsetPx: host.coarseOffsetPx,
          })
        : NO_LINK_REGIONS
    },
    /**
     * #getter
     * The `y` stats of every mark drawing at this zoom and the spans they
     * reduce, or undefined before any valued mark loads. A link draws outside
     * its region, so it counts by its feet on the canvas and not by block.
     */
    get statsInView() {
      const indices = self.drawingMarkIndices
      const folded = new Set(indices)
      const { drawnKeys, canvasWidthPx } = self
      const regions = this.settledLinkRegions
      const { sizeScales } = this
      const folds = (l: StoredLayer, mark: number) =>
        folded.has(mark) && l.count > 0 && Number.isFinite(l.yMin)
      const layersOf = (index: number, data: MarkRegionData) =>
        data.layers
          .filter(folds)
          .map((layer): RegionLayer => ({ index, layer }))
      const reachOf = (mark: number) => ({
        regions: footRegions(regions, self.markEntries[mark]!.bandPosition),
        sizePx: self.markSizes[mark]!,
        sizeScale: sizeScales[mark],
      })
      return visibleStats({
        active: indices.some(i => self.markEntries[i]!.valued),
        view: self.host,
        payloadFor: index => {
          const data = self.scaleDataMap.get(index)
          return data && { index, data }
        },
        itemsFor: ({ index, data }) =>
          layersOf(index, data).filter(({ layer }) => !layer.x2Region),
        accumulate: entries => {
          const links = [...self.scaleDataMap].flatMap(([index, data]) =>
            data.layers.flatMap((layer, mark) =>
              folds(layer, mark)
                ? linkSpans(
                    { index, layer },
                    reachOf(mark),
                    canvasWidthPx,
                    drawnKeys,
                  )
                : [],
            ),
          )
          const spans = [...layerSpans(entries, drawnKeys), ...links]
          const stats = computeSpanStats(spans)
          return stats && { ...stats, spans }
        },
      })
    },
    /**
     * #getter
     * The bp each displayed region shows once a pan settles, which the
     * key lists what is present in. Compared by value, so a pan that
     * settles where it was rebuilds no key.
     */
    get keyWindows() {
      return keyWindows.get()
    },
    /**
     * #getter
     * The px the y scale stands in from both ends of its band, one number
     * for the axis and every mark: room for the largest glyph or half the
     * thickest rule or line, and none beside a bar, whose top edge is its
     * datum and wants the plot box itself, or a link, whose feet stand on
     * the box's bottom. A rect reads no axis and a text mark labels
     * what is drawn, so neither moves anything.
     */
    get valueInsetPx(): number {
      return valueInsetPxOf(
        self.drawingMarkIndices.map(i => ({
          type: self.markTypes[i]!,
          size: self.markSizes[i]!,
        })),
      )
    },
    /**
     * #getter
     * bands a span stacks into: the facet's rows, one per row drawn under
     * `rows`, or else the highest `row` any loaded layer has, plus one
     */
    get rowCount(): number {
      const { rowCount } = self.facetLayout
      if (rowCount > 0 || self.rowTable) {
        return Math.max(1, rowCount)
      }
      const { visible } = self.markView
      let highest = 0
      for (const data of self.rpcDataMap.values()) {
        highest = Math.max(highest, highestRow(data.layers, visible))
      }
      return highest + 1
    },
    /**
     * #getter
     * The table the marks draw through: `rowTable`, or where nothing splits
     * the features and some row leaves room, one placing each stacked row
     * on itself and flagging those rows.
     */
    get drawnRowTable(): RowTable | undefined {
      return (
        self.rowTable ??
        (self.sparseRowKeys.length > 0
          ? stackRowTable(this.rowCount, self.sparseRowKeys)
          : undefined)
      )
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the plot's top inset.
     */
    get rowsHeaderHeight(): number {
      return axisPlotBox(self.height).yTop
    },
    /**
     * #getter
     * The plot canvas's box: the axis inset, less the sidebar's lines
     * above the rows at its top, so the canvas starts where the rows do.
     */
    get plotBox(): { yTop: number; plotHeight: number } {
      return {
        yTop: self.rowsTopOffset,
        plotHeight: Math.max(
          0,
          axisPlotBox(self.height).plotHeight - self.rowsLeadHeight,
        ),
      }
    },
    /**
     * #getter
     * Each link mark's size scale: its declared ends, the open ones the
     * least and greatest the regions draw, so a value strokes at one width
     * in every region; undefined for a mark whose size names no field.
     * Over the drawn layers, as the color ramp's domain is, so a hidden
     * section leaves the stroke widths the way it leaves the key.
     */
    get sizeScales(): (LinkSizeScale | undefined)[] {
      const payloads = [...self.scaleDataMap.values()]
      return self.configuration.marks.map((_, i) => {
        let table: SizeScaleTable | undefined
        let lo = Infinity
        let hi = -Infinity
        for (const { layers } of payloads) {
          const next = layers[i]?.sizeScale
          if (next) {
            table ??= next
            lo = Math.min(lo, next.extent[0])
            hi = Math.max(hi, next.extent[1])
          }
        }
        const { domain, pinned, scale, range } = table ?? {}
        return domain && pinned && scale && range
          ? {
              // The open ends follow the union, the pinned ones the
              // config, as a color ramp's domain does.
              domain: rampDomain(
                pinned[0] ? domain[0] : undefined,
                pinned[1] ? domain[1] : undefined,
                [lo, hi],
              ),
              scale,
              range,
            }
          : undefined
      })
    },
    /**
     * #getter
     * The view's displayed regions as a link's feet place through them
     * (`viewRegionTable`). Empty where no mark is a link, reading nothing
     * per frame.
     */
    get linkRegions(): readonly LinkRegion[] {
      return self.hasLinkMark ? viewRegionTable(self.host) : NO_LINK_REGIONS
    },
  }
}

/** What {@link markAutoscaleViews} reads beside the stats. */
export type MarkStatsHost = MarkDrawnHost &
  ReturnType<typeof markStatsViews> & {
    fenceQuantile: number
    scaleType: ScaleType
    symlogConstant: number
    scoreRules: ValueScaleRule[]
    axisReachesZero: boolean
  }

/** The y range in view, and the rows' height to fit. */
export function markAutoscaleViews(self: MarkStatsHost) {
  return {
    /**
     * #getter
     * [min, max] over the `y` of every mark drawing at this zoom, through
     * the fence `encoding.y.scale` names, widened to every rule the scale
     * declares and to the origin whenever a bar mark draws, or undefined
     * before any valued mark loads
     */
    get autoscaleRange(): [number, number] | undefined {
      const walked = self.statsInView
      const types = self.drawingMarkIndices.map(i => self.markTypes[i]!)
      const { origin, fenceQuantile, scaleType } = self
      const reached = [
        ...self.scoreRules.map(rule => rule.value),
        ...(types.includes('bar') ? [origin] : []),
      ].filter(value => baselineReached(value, scaleType))
      return walked
        ? widenRangeToRules(
            autoscaleDomainFromSpans({
              stats: walked.stats,
              quantile: fenceQuantile,
              zero: self.axisReachesZero,
              spans: walked.stats.spans,
              scaleType,
              symlogConstant: self.symlogConstant,
            }),
            reached,
          )
        : undefined
    },
    /**
     * #getter
     * `rowCount`, under the name `useRowVirtualScroll`'s shift+wheel
     * resize divides the plot by.
     */
    get nrow(): number {
      return self.rowCount
    },
    /**
     * #getter
     * `RowHeightMixin`'s hook: the plot split between the rows. Rows under
     * `rows` fill the plot, a fraction of a px each where they must, as
     * every row display's do; a facet's packed rows keep whole px while
     * each can have one.
     */
    get autoRowHeight(): number {
      const { plotHeight } = self.plotBox
      return self.drawsRows
        ? plotHeight / Math.max(1, self.rowCount)
        : markRowHeightPx(plotHeight, self.rowCount)
    },
  }
}

/** What {@link markDomainViews} reads beside the range. */
export type MarkAutoscaleHost = MarkStatsHost &
  ReturnType<typeof markAutoscaleViews> & {
    autoscaledDomain: [number, number] | undefined
  }

/** The domain drawn and the resolved row height. */
export function markDomainViews(self: MarkAutoscaleHost) {
  return {
    /**
     * #getter
     */
    get domain() {
      return self.autoscaledDomain
    },
    /**
     * #getter
     * The px each row is drawn in, the band every shape gets:
     * `drawnRowStep` resolved, pinned or fit.
     */
    get effectiveRowHeight(): number {
      return resolveRowHeight(self.drawnRowStep, self.autoRowHeight)
    },
  }
}

/** What {@link markKeyViews} reads beside the domain. */
export type MarkDomainHost = MarkAutoscaleHost &
  ReturnType<typeof markDomainViews> & {
    symlogConstant: number
    canvasWidthPx: number
    arrangedRows: Row[]
    rowColorScales: ColorScale[]
  }

/**
 * The state the marks draw under, but for what `frame` says: how far the view
 * and the rows are scrolled, and the color scales, which the key resolves.
 */
function plotStateOf(
  self: MarkDomainHost,
  frame: Pick<
    MarkRenderState,
    'bpPerPx' | 'colorScales' | 'linkRegions' | 'scrollTop'
  >,
): MarkRenderState {
  return resolveRenderState(self.domain, domainY => ({
    domainY,
    scaleTypeY: self.scaleType,
    symlogConstantY: resolveSymlogConstant(
      domainY[0],
      domainY[1],
      self.symlogConstant,
    ),
    colorsFromY: self.markColors.map(
      color => color.kind === 'numbers' && color.fromY,
    ),
    canvasWidth: self.canvasWidthPx,
    canvasHeight: self.plotBox.plotHeight,
    origin: self.origin,
    minWidthPx: MIN_MARK_WIDTH_PX,
    markSizes: self.markSizes,
    sizeScales: self.sizeScales,
    valueInsetPx: self.valueInsetPx,
    rowHeight: self.effectiveRowHeight,
    rowProportions: self.markRowProportions,
    rowTable: self.drawnRowTable,
    ...frame,
  }))
}

/** The key and the color scales. */
export function markKeyViews(self: MarkDomainHost) {
  // The links' plot where the view last settled, so the key reads no frame.
  const settledLinkPlot = computed(() => {
    const { host } = self
    return self.hasLinkMark && host.initialized
      ? plotStateOf(self, {
          bpPerPx: host.coarseBpPerPx,
          linkRegions: self.settledLinkRegions,
          colorScales: [],
          scrollTop: 0,
        })
      : undefined
  })
  const linksOnScreen: LinksOnScreen = (region, regionIndex, i) => {
    const plot = settledLinkPlot.get()
    const links = linkChannelsOf(region, i)
    return plot && links
      ? linksOnCanvas(
          links,
          canvasWideBlock(regionIndex, plot.canvasWidth),
          plot,
          linkParamsOf(self.markEntries[i]!, i, plot, region),
        )
      : () => false
  }
  return {
    /**
     * #getter
     * the color keys for the loaded regions, one per scale the marks
     * drawing at the view's zoom resolve through, each headed with its
     * channel's `title`; a categorical or shape key lists the values on
     * screen, a ramp's domain stays over every loaded region
     */
    get legendSections(): MarkLegendSection[] {
      const { visible } = self.markView
      const { marks, encoding } = self.configuration
      return buildMarkLegend(
        regionsKeyOnScreen(self.scaleDataMap, self.keyWindows, linksOnScreen),
        i => !!visible[i],
        (i, channel) =>
          keySettingOf(
            marks[i],
            channel,
            self.hiddenCategories,
            encoding.color,
          ),
      )
    },
    /**
     * #getter
     * The color scale each mark paints through where its color is
     * quantitative: a ramp over the domain the legend already unioned
     * across the regions, its middle stop a value, or a threshold's cuts
     * and the packed color of each interval. Both ride uniforms, so a pan
     * that widens a domain or an edit that moves a cut uploads no instance
     * bytes and no table.
     */
    get paintScales(): (MarkColorScale | undefined)[] {
      const sections = this.legendSections
      return self.configuration.marks.map((_, i) =>
        paintScaleOf(colorSection(sections, i)?.scale),
      )
    },
    /**
     * #getter
     * `LegendMixin`'s hook: the keys as color scales, so the chrome and the
     * export draw the legend off the tables the worker resolved, then the
     * row color key
     */
    get colorScales(): ColorScale[] {
      return [
        ...markColorScales(
          this.legendSections,
          self.facet
            ? categoricalField(self.facet.field, { domain: self.facet.sort })
            : self.drawsRows
              ? categoricalField(self.rowsField, {
                  domain: self.arrangedRows.map(row => row.name),
                })
              : undefined,
        ),
        ...sizeKeyScales(
          self.configuration.marks,
          self.sizeScales,
          i => !!self.markView.visible[i],
        ),
        ...constantKeyScales(
          self.configuration.marks,
          i => !!self.markView.visible[i],
          self.configuration.encoding.color,
          self.drawsRows && self.rowColorPaintsMarks,
        ),
        ...self.rowColorScales,
      ]
    },
  }
}

/** What {@link markSidebarViews} reads beside the key. */
export type MarkKeyHost = MarkDomainHost &
  ReturnType<typeof markKeyViews> & {
    rowSidebarProps: SvgSidebarProps
  }

/** The rows' sidebar. */
export function markSidebarViews(self: MarkKeyHost) {
  return {
    /**
     * #getter
     * The dendrogram, band strip and row labels at the display's left,
     * which the axis sits past on screen and the export parks left of the
     * figure; none while the rows are not drawn.
     */
    get sidebarPanel(): SvgSidebarProps | undefined {
      return self.drawsRows ? self.rowSidebarProps : undefined
    },
  }
}

/** What {@link markFacetBandViews} reads: the sections and the rows' bands. */
export interface MarkFacetBandHost {
  facetLayout: FacetLayout
  rowBands: readonly RowBand[]
}

/** The facet's groups, whichever way it makes them. */
export function markFacetBandViews(self: MarkFacetBandHost) {
  return {
    /**
     * #getter
     * The rows each of the facet's groups takes, top to bottom: its bands
     * where it bands the rows, else its sections.
     */
    get facetBands(): readonly RowBand[] {
      const { rows, sections } = self.facetLayout
      return rows
        ? self.rowBands
        : sections.map(({ key, label, firstRow, rowCount }) => ({
            key,
            label,
            start: firstRow,
            end: firstRow + rowCount,
          }))
    },
  }
}

/** What {@link markScaleViews} reads beside the sidebar. */
export type MarkSidebarHost = MarkKeyHost &
  ReturnType<typeof markSidebarViews> & {
    scrollTop: number
    axisGuide: Pick<ValueScale, 'caption' | 'rules' | 'grid' | 'showAxis'>
  }

/** The y scale the axis is drawn from, and the plot canvas's render state. */
export function markScaleViews(self: MarkSidebarHost) {
  return {
    /**
     * #getter
     * Px the value axis stands in from the left on screen, past the panel or
     * the section chips there.
     */
    get axisLeft(): number {
      const { sidebarPanel, showsGroupLabels, facetLayout } = self
      return Math.max(
        sidebarPanel ? sidebarPanelWidth(sidebarPanel) : 0,
        showsGroupLabels
          ? sectionChipsWidth(
              facetLayout.sections.map(s => s.label),
              self.hiddenGroups.size,
            )
          : 0,
      )
    },
    /**
     * #getter
     * The one y scale the chrome draws the axis from — `encoding.y` resolved:
     * its type, its domain autoscaled where it pins nothing, its title as
     * the caption and its rules. Every mark reads the same pair.
     */
    get valueScales(): ValueScale[] {
      const { height, rowCount } = self
      const pointInset = self.valueInsetPx
      // One band per row where the marks stand in rows or a pinned
      // `rows.step` sizes them, the scale ruling each on its own the way
      // the multi-wiggle display's does; the whole plot box otherwise.
      const rowHeight = self.effectiveRowHeight
      const rowsTop = self.rowsTopOffset - self.scrollTop
      const band =
        rowCount > 1 || self.drawnRowStep !== FIT_ROWS
          ? {
              height: rowHeight,
              // held as the marks hold it, so no row's axis turns over
              offset: Math.min(pointInset, rowHeight / 2),
              // a `row` field may hold any number, and rows this many under a
              // pixel each have nothing to rule
              bandTops:
                rowCount > MAX_STACK_ROWS && rowHeight < 1
                  ? []
                  : Array.from(
                      { length: rowCount },
                      (_, row) => rowsTop + row * rowHeight,
                    ),
            }
          : self.rowsLeadHeight
            ? {
                height: height - self.rowsLeadHeight,
                offset: YSCALEBAR_LABEL_OFFSET + pointInset,
                bandTops: [self.rowsLeadHeight],
              }
            : {
                height,
                offset: YSCALEBAR_LABEL_OFFSET + pointInset,
              }
      return [
        {
          domain: self.domain,
          scaleType: self.scaleType,
          symlogConstant: self.symlogConstant,
          ...band,
          left: this.axisLeft,
          ...self.axisGuide,
        },
      ]
    },
    /**
     * #getter
     * geometry and scale for the plot canvas, the same box the hit test
     * measures in
     */
    get renderState(): MarkRenderState {
      return plotStateOf(self, {
        bpPerPx: self.host.bpPerPx,
        colorScales: self.paintScales,
        linkRegions: self.linkRegions,
        scrollTop: self.scrollTop,
      })
    },
  }
}

/** The sidebar the export parks left of the axis. */
export function markSvgSidebarViews(self: {
  sidebarPanel: SvgSidebarProps | undefined
  axes: YAxis[]
}) {
  return {
    /**
     * #getter
     */
    get svgSidebar(): SvgSidebarProps | undefined {
      const { sidebarPanel } = self
      return sidebarPanel
        ? { ...sidebarPanel, leftInset: leftAxisGutterWidth(self.axes) }
        : undefined
    },
  }
}
