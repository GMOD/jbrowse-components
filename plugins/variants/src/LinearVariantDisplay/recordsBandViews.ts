/**
 * The records band as one seam on the variant display: its
 * settings, its render data, the hosted fit ladder, the track height and the
 * display hooks the band decides. Every `recordsOnly` choice the model makes
 * is made here, but the opening height `configuredHeight` reads
 * (`variantRowViews.ts`); the model composes these in order, each block
 * reading the ones before it.
 */
import { getConf, setConf } from '@jbrowse/core/configuration'
import { getEnv } from '@jbrowse/core/util'
import {
  MIN_BAND_HEIGHT,
  boundBandHeight,
  clampBandHeight,
} from '@jbrowse/core/util/bandHeight'
import { reservedPx } from '@jbrowse/core/util/bandLayout'
import {
  facetByFieldOn,
  setFacetSortOn,
  writtenFacetOf,
} from '@jbrowse/display-kit/FacetWritesMixin'
import {
  hiddenGroupsOf,
  hideGroupOn,
  setHiddenGroupsOn,
} from '@jbrowse/display-kit/HiddenGroupsMixin'
import { autorunOnReadyView } from '@jbrowse/display-kit/displayAutoruns'
import { facetSettingOf } from '@jbrowse/display-kit/facetConfigSchema'
import { GROUP_LABEL_HEIGHT } from '@jbrowse/display-kit/groupLabelStyle'
import {
  keyWindowsOf,
  touchesAny,
  windowsByRegion,
} from '@jbrowse/display-kit/keyWindows'
import { fieldHeading } from '@jbrowse/display-kit/sectionsHeading'
import {
  sameAsLast,
  stableIdentityComputed,
} from '@jbrowse/display-kit/stableIdentityComputed'
import {
  DEFAULT_TOOLTIP,
  FEATURE_DESCRIPTION_FIELD,
  FEATURE_NAME_FIELD,
  MIN_GROW_HEIGHT,
  countTruncatedFeatures,
  createMembershipMemo,
  featureIdsTouchingBlocks,
  hiddenSectionFeatureIds,
  hostFeatureBand,
  isPlacedRow,
  knownSections,
  labelFontSize,
  labelVisibility,
  maxBottom,
  sectionHeadPxOn,
} from '@jbrowse/plugin-features/band'
import { computed } from 'mobx'

import { PHASE_SET_FIELD } from '../shared/getPhasedColor.ts'
import { resolveSampleName } from '../shared/getSources.ts'
import { placedParts, withComplexParts } from './complexPartRects.ts'
import { DEFAULT_VARIANT_DISPLAY_HEIGHT } from './configSchema.ts'
import { paintFeatureColors } from './paintCells.ts'
import { mapPayloadRegions } from './payloadRegions.ts'
import { recordCarrierCounter } from './recordCarriers.ts'
import {
  RECORD_LABEL_LINE,
  labelsReadByWorker,
  buildRecordsRenderData,
  recordSpans,
  recordsDisplayConfig,
} from './recordsRenderData.ts'
import { svClassColors, svClassScale } from './recordsSvColors.ts'
import {
  DEFAULT_RECORDS_HEIGHT,
  RECORDS_BAND_BOUNDS,
  boundRecordsBand,
  dragRecordsHeight,
  recordsBandHeightOverRows,
  recordsBandStack,
  trackHeightForRows,
  variantTopBandsGeometry,
} from './variantTopBands.ts'

import type { CellDataResult } from '../VariantRPC/executeVariantCellData.ts'
import type { CellHue, cellColorEncodingOf } from '../shared/cellHue.ts'
import type { RecordFieldReads } from '../shared/recordFields.ts'
import type { ProcessedSource, VariantFeatureInfo } from '../shared/types.ts'
import type { LinearVariantDisplayConfigModel } from './configSchema.ts'
import type { KeyedVariants } from './keyedVariants.ts'
import type { RecordCarrierCounter } from './recordCarriers.ts'
import type { RecordsLabels } from './recordsRenderData.ts'
import type { ColorScale } from '@jbrowse/core/ui/colorScale'
import type { Band } from '@jbrowse/core/util/bandLayout'
import type { GroupId } from '@jbrowse/core/util/groupKeys'
import type { SectionHost } from '@jbrowse/display-kit/sectionHost'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type {
  Compactness,
  FeatureBandHost,
  FeatureDataResult,
  FeatureFacet,
  FeatureGroupSection,
  FitStage,
  LabelPlacementContext,
  LayoutRegionData,
} from '@jbrowse/plugin-features/band'

const NO_RECORD_LABELS: RecordsLabels = { name: '', description: '' }

const NO_FEATURE_IDS: ReadonlySet<string> = new Set()

export interface RecordsSettingsHost {
  configuration: Instance<LinearVariantDisplayConfigModel>
  recordsOnly: boolean
  drawsGenotypeRows: boolean
  atGenomicPositions: boolean
  colorEncoding: ReturnType<typeof cellColorEncodingOf>
  colorField: string
  gateActive: boolean
  aboveForceLoadFloor: boolean
  openingRecordsHeight: number | undefined
}

/** What {@link recordsKeyViews} reads: the layout, the rows and the coloring. */
export type RecordsKeyHost = Pick<
  RecordsSettingsHost,
  | 'configuration'
  | 'atGenomicPositions'
  | 'drawsGenotypeRows'
  | 'colorEncoding'
  | 'colorField'
>

/**
 * Whether the records band draws and what its key and the cells' key list,
 * which the display and a static export install alike.
 */
export function recordsKeyViews(self: RecordsKeyHost) {
  return {
    /**
     * #getter
     * Whether the records band is drawn: at genomic positions only, where
     * a record lines up with the cells under it, and always while no row
     * draws.
     */
    get showRecords(): boolean {
      return (
        self.atGenomicPositions &&
        (!self.drawsGenotypeRows || getConf(self, ['records', 'show']))
      )
    },
    /**
     * #getter
     * Whether the records band colors by SV class, the rest
     * `featureDefaultColor`: while no `encoding.color` is picked, with
     * rows or without, and under `phaseSet`, a genotype's value that no
     * record holds. Any other picked color paints the records as it
     * paints the cells.
     */
    get recordsColorBySvClass() {
      const field = self.colorField
      return (
        field === PHASE_SET_FIELD ||
        (field === '' && self.colorEncoding === undefined)
      )
    },
    /**
     * #getter
     * Whether the cells' coloring is keyed: always while rows draw; with
     * none only under a picked `encoding.color` field whose values the
     * records paint. A constant paints every record alike, and `phaseSet`
     * paints them by SV class, so neither keys a cell nothing draws.
     */
    get cellColorKeyed() {
      const field = self.colorField
      return (
        self.drawsGenotypeRows || (field !== '' && field !== PHASE_SET_FIELD)
      )
    },
  }
}

export function recordsSettingsViews(self: RecordsSettingsHost) {
  return {
    /**
     * #getter
     * Whether a drag, `+N hidden` or a config wrote `records.height`.
     */
    get recordsHeightWritten() {
      return getConf(self, ['records', 'height']) !== undefined
    },
    /**
     * #getter
     * Whether the band's height holds: written, or settled at its opening.
     * Until then the band beside rows is its stack, up to the default.
     */
    get recordsHeightHeld() {
      return (
        getConf(self, ['records', 'height']) !== undefined ||
        self.openingRecordsHeight !== undefined
      )
    },
    /**
     * #getter
     * `records.height`, else the stack the band opened at, else the
     * default it opens at up to its stack. Raw: what the band spends is
     * `topBands.reserved.records`, which the track bounds while rows draw.
     */
    get recordsHeight(): number {
      return (
        getConf(self, ['records', 'height']) ??
        self.openingRecordsHeight ??
        DEFAULT_RECORDS_HEIGHT
      )
    },
    /**
     * #getter
     * The field each label kind of the records band reads, empty where it
     * is hidden; what it draws is `recordsRenderedLabels`.
     */
    get recordsLabels(): RecordsLabels {
      const field = (kind: 'name' | 'description') =>
        getConf(self, ['records', 'labels', kind, 'show'])
          ? getConf(self, ['records', 'labels', kind, 'field'])
          : ''
      return { name: field('name'), description: field('description') }
    },
    /**
     * #getter
     * `records.facet` as written, or undefined while the records stack
     * in one section. The display's own `facet` bands the sample rows.
     */
    get recordsFacet(): FeatureFacet | undefined {
      return facetSettingOf({
        field: getConf(self, ['records', 'facet', 'field']),
        sort: getConf(self, ['records', 'facet', 'sort']),
      })
    },
    /**
     * #getter
     * The record sections the user hid, `records.facet.hidden`, while
     * `records.facet.field` splits the records.
     */
    get recordsHiddenGroups(): ReadonlySet<string> {
      return hiddenGroupsOf(
        self.configuration.records,
        getConf(self, ['records', 'facet', 'field']),
      )
    },
    /**
     * #getter
     * `records.mark.height`, each record's body at `normal`.
     */
    get recordsFeatureHeight(): number {
      return getConf(self, ['records', 'mark', 'height'])
    },
    /**
     * #getter
     * `records.tooltip.field`, the record's line in the hover tooltip.
     */
    get recordsTooltipField(): string {
      return getConf(self, ['records', 'tooltip', 'field'])
    },
    /**
     * #getter
     * What the worker reads off each record for the band beyond the
     * payload: a tooltip or label field other than its default, which the
     * band reads off the payload's own name and description, and the
     * records' facet field. A label is read shown or hidden, so its
     * checkbox redraws rather than refetches.
     */
    get recordFieldReads(): RecordFieldReads {
      const tooltip = getConf(self, ['records', 'tooltip', 'field'])
      const name = getConf(self, ['records', 'labels', 'name', 'field'])
      const description = getConf(self, [
        'records',
        'labels',
        'description',
        'field',
      ])
      return {
        tooltip: tooltip === DEFAULT_TOOLTIP ? '' : tooltip,
        facet: getConf(self, ['records', 'facet', 'field']),
        labelName: name === FEATURE_NAME_FIELD ? '' : name,
        labelDescription:
          description === FEATURE_DESCRIPTION_FIELD ? '' : description,
      }
    },
    /**
     * #getter
     * `records.compactness`, and unset the one rule its default
     * follows: `compact` over rows, tight with its one label line; with
     * no rows `normal`, a feature track's default.
     */
    get recordsCompactness(): Compactness {
      const written = getConf(self, ['records', 'compactness'])
      return written ?? (self.recordsOnly ? 'normal' : 'compact')
    },
    /**
     * #getter
     * `records.collapsed`, every record on one row.
     */
    get recordsCollapsed(): boolean {
      return getConf(self, ['records', 'collapsed'])
    },
    /**
     * #getter
     * The size the band letters at, plugin-features's for its
     * compactness, so the width its packer reserved is the width the text draws.
     */
    get recordsFontSize() {
      return labelFontSize(this.recordsCompactness)
    },
    /**
     * #getter
     * `HeightModeMixin`'s ceiling on `grow`: the slot's with no rows;
     * over rows none, so the track keeps `height` in every mode.
     */
    get growMaxHeight(): number {
      return self.recordsOnly
        ? getConf(self, 'growMaxHeight')
        : Number.POSITIVE_INFINITY
    },
    /**
     * #getter
     * The density axis acts only on a VCF with no samples, where the
     * records are the display, as on a feature track, always at genomic
     * positions. Over rows, shown or hidden, the byte gate alone guards
     * the fetch.
     */
    get densityGateActive() {
      return self.gateActive && self.aboveForceLoadFloor && self.recordsOnly
    },
    /**
     * #getter
     * `records.maxFeatureScreenDensity`, the density budget.
     */
    get configuredMaxFeatureScreenDensity(): number {
      return getConf(self, ['records', 'maxFeatureScreenDensity'])
    },
  }
}

export type RecordsSettings = ReturnType<typeof recordsKeyViews> &
  ReturnType<typeof recordsSettingsViews>

type RecordsActionsHost = RecordsSettingsHost & RecordsSettings

export function recordsBandActions(self: RecordsActionsHost) {
  return {
    /**
     * #action
     * Switch the records band on or off; over rows it takes its height
     * from the track, and off it gives that back to the rows.
     */
    setShowRecords(arg: boolean) {
      setConf(self, ['records', 'show'], arg)
    },
    /**
     * #action
     * `records.compactness`, each record's height preset.
     */
    setRecordsCompactness(value: Compactness) {
      setConf(self, ['records', 'compactness'], value)
    },
    /**
     * #action
     * `records.collapsed`, every record on one row.
     */
    setRecordsCollapsed(value: boolean) {
      setConf(self, ['records', 'collapsed'], value)
    },
    /**
     * #action
     * Show or hide one label kind of the records.
     */
    setRecordsLabelShow(kind: 'name' | 'description', show: boolean) {
      setConf(self, ['records', 'labels', kind, 'show'], show)
    },
    /**
     * #action
     * Split the records into sections by `field`, `''` for none,
     * keeping the order and hidden sections while it is the field
     * already grouping.
     */
    recordsFacetByField(field: string) {
      facetByFieldOn(self.configuration.records, field)
    },
    /**
     * #action
     * The order the record sections take, the ones it names first,
     * while a field splits them.
     */
    setRecordsFacetSort(sort: readonly string[]) {
      setFacetSortOn(self.configuration.records, sort)
    },
    /**
     * #action
     * Drop a record section from the band; `showAllRecordsGroups`
     * brings it back.
     */
    hideRecordsGroup(key: string) {
      hideGroupOn(
        self.configuration.records,
        getConf(self, ['records', 'facet', 'field']),
        key,
      )
    },
    /**
     * #action
     */
    showAllRecordsGroups() {
      setHiddenGroupsOn(self.configuration.records, [])
    },
    /**
     * #action
     * The whole hidden set of record sections at once.
     */
    setRecordsHiddenGroups(keys: readonly string[]) {
      setHiddenGroupsOn(self.configuration.records, keys)
    },
  }
}

/** What {@link recordsSectionHost} reads and writes. */
export interface RecordsSectionsModel {
  configuration: RecordsSettingsHost['configuration']
  recordsFacet: FeatureFacet | undefined
  recordsHiddenGroups: ReadonlySet<string>
  recordsKnownSections: readonly GroupId[]
  setRecordsFacetSort: (sort: readonly string[]) => void
  hideRecordsGroup: (key: string) => void
  showAllRecordsGroups: () => void
  setRecordsHiddenGroups: (keys: readonly string[]) => void
}

/**
 * The record sections as the section chips, the Sections dialog and the
 * menus take a display's own: `records.facet` in place of `facet`.
 */
export function recordsSectionHost(model: RecordsSectionsModel): SectionHost {
  return {
    get sectionsHeading() {
      return fieldHeading(model.recordsFacet?.field)
    },
    get knownSections() {
      return model.recordsKnownSections
    },
    get hiddenGroups() {
      return model.recordsHiddenGroups
    },
    get writtenFacet() {
      return writtenFacetOf(model.configuration.records)
    },
    setFacetSort: sort => {
      model.setRecordsFacetSort(sort)
    },
    hideGroup: key => {
      model.hideRecordsGroup(key)
    },
    showAllGroups: () => {
      model.showAllRecordsGroups()
    },
    setHiddenGroups: keys => {
      model.setRecordsHiddenGroups(keys)
    },
  }
}

/** What {@link recordColorViews} reads: the payload and its coloring. */
export interface RecordColorHost {
  cellData: CellDataResult | undefined
  cellHue: CellHue
  cellHueValuesRead: boolean
  recordsColorBySvClass: boolean
}

/** The records' colors, which the display and a static export install alike. */
export function recordColorViews(self: RecordColorHost) {
  return {
    /**
     * #getter
     * Each fetched region's record colors: the SV class or
     * `featureDefaultColor` (`svClassColors`), or under a picked
     * `encoding.color` the alt cells' hue at full dose, which neither
     * shading nor the phased mode moves.
     */
    get regionRecordColors() {
      const { cellHue, cellHueValuesRead } = self
      return mapPayloadRegions(
        self.cellData,
        self.recordsColorBySvClass
          ? data => svClassColors(data.featureInfo)
          : data => paintFeatureColors(data, cellHue, cellHueValuesRead),
      )
    },
  }
}

/** What the records band reads off the view it lays its records out in. */
export interface RecordsView {
  coarseBpPerPx: number
  displayedRegions: readonly {
    assemblyName: string
    refName: string
    start: number
    end: number
    reversed?: boolean
  }[]
  settledDynamicBlocks: readonly {
    assemblyName: string
    refName: string
    start: number
    end: number
    widthPx: number
    displayedRegionIndex?: number
  }[]
}

interface RecordsRenderHost
  extends
    RecordsSettings,
    Pick<RecordsSettingsHost, 'recordsOnly' | 'drawsGenotypeRows'> {
  cellData: CellDataResult | undefined
  recordsColorBySvClass: boolean
  regionRecordColors: ReadonlyMap<number, Uint32Array>
  drawnRows: ProcessedSource[]
  view: RecordsView
  host: { showsCanvasOnly?: boolean }
  canRender: boolean
}

export function recordsRenderViews(self: RecordsRenderHost) {
  // sorted, and kept while the set holds, so a reorder recounts nothing
  const carrierSamples = stableIdentityComputed(() =>
    [...new Set(self.drawnRows.map(resolveSampleName))].sort(),
  )
  const onScreenIdsMemo = createMembershipMemo()
  const keepVisibleLabels = sameAsLast<RecordsLabels>()
  return {
    /**
     * #getter
     * The samples a record's carrier share is out of: the ones shown as
     * rows, so it matches the matrix under it. A haplotype row counts as
     * its sample.
     */
    get recordCarrierSamples(): readonly string[] {
      return carrierSamples.get()
    },
    /**
     * #getter
     * A record's carriers among `recordCarrierSamples`, counted when a
     * drawn label or a hover first asks and held per payload and row set;
     * undefined with no rows to carry it.
     */
    get recordCarriersOf(): RecordCarrierCounter | undefined {
      const { cellData } = self
      return cellData && self.showRecords && self.drawsGenotypeRows
        ? recordCarrierCounter(cellData, this.recordCarrierSamples)
        : undefined
    },
    /**
     * #getter
     * What the band's packer reads, minus the label reservation each fit
     * rung varies. `coarseBpPerPx`, so packing does not recompute per
     * frame of a zoom.
     */
    get recordsLayoutInputs(): FeatureBandHost['layoutInputs'] {
      return {
        bpPerPx: self.view.coarseBpPerPx,
        compactness: self.recordsCompactness,
        collapsed: this.recordsPackCollapsed,
        pinnedFeatureIds: NO_FEATURE_IDS,
        expandedGeneIds: NO_FEATURE_IDS,
        facet: self.recordsFacet,
        sectionHeadPx: sectionHeadPxOn(self.host),
        hiddenGroupKeys: self.recordsHiddenGroups,
      }
    },
    /**
     * #getter
     * The spans of the records the band draws, per fetched region, once
     * per payload.
     */
    get recordsSpans() {
      const { cellData } = self
      const { displayedRegions } = self.view
      return cellData && self.showRecords
        ? Object.entries(cellData.perRegionCellData).flatMap(([k, data]) => {
            const region = displayedRegions[Number(k)]
            return region ? [recordSpans({ data, region })] : []
          })
        : []
    },
    /**
     * #getter
     * The records of the sections the user hid, as LinearBasicDisplay's
     * `hiddenGroupFeatureIds`: once per payload, facet and hidden set,
     * not per pan.
     */
    get recordsHiddenGroupIds() {
      return hiddenSectionFeatureIds(
        this.recordsSpans,
        self.recordsFacet,
        self.recordsHiddenGroups,
      )
    },
    /**
     * #getter
     * The records the band draws whose span touches the screen, as
     * LinearBasicDisplay's `onScreenFeatureIds`: what its labels gate
     * on, so records buffered off screen cost no label. None before the
     * view has a width to lay its blocks out across.
     */
    get recordsOnScreenIds(): ReadonlySet<string> {
      return self.canRender
        ? onScreenIdsMemo(
            featureIdsTouchingBlocks(
              this.recordsSpans,
              self.view.settledDynamicBlocks,
              this.recordsHiddenGroupIds,
            ),
          )
        : NO_FEATURE_IDS
    },
    /**
     * #getter
     * The records the band's fit and height measure: with no rows those
     * on screen, as a feature track measures; over rows every fetched
     * one, so the rows under the band hold still between fetches.
     */
    get recordsMeasureIds(): ReadonlySet<string> | undefined {
      return self.recordsOnly ? this.recordsOnScreenIds : undefined
    },
    /**
     * #getter
     * Records on screen per pixel of the blocks on screen, as
     * LinearBasicDisplay's `labelDensityPerPx`.
     */
    get recordsLabelDensityPerPx() {
      const widthPx = self.canRender
        ? self.view.settledDynamicBlocks.reduce(
            (sum, block) => sum + block.widthPx,
            0,
          )
        : 0
      return widthPx > 0 ? this.recordsOnScreenIds.size / widthPx : 0
    },
    /**
     * #getter
     * Whether the band packs on one row: `records.collapsed`, or over
     * rows past `records.maxFeatureScreenDensity` on screen, the density
     * at which a feature track refuses the window, as the records-only
     * display does.
     */
    get recordsPackCollapsed(): boolean {
      return (
        self.recordsCollapsed ||
        (!self.recordsOnly &&
          this.recordsLabelDensityPerPx >
            self.configuredMaxFeatureScreenDensity)
      )
    },
    /**
     * #getter
     * `recordsLabels` past LinearBasicDisplay's label density rule
     * (`labelVisibility`): names go past 0.2 records per pixel on
     * screen and descriptions past 0.1, as on a feature track.
     */
    get recordsVisibleLabels(): RecordsLabels {
      const { name, description } = self.recordsLabels
      const { showLabels, showDescriptions } = labelVisibility({
        name: name !== '',
        description: description !== '',
        collapsed: this.recordsPackCollapsed,
        density: this.recordsLabelDensityPerPx,
        geneDensity: () => undefined,
      })
      return keepVisibleLabels({
        name: showLabels ? name : '',
        description: showDescriptions ? description : '',
      })
    },
    /**
     * #getter
     * How the band letters its records: with no rows as a feature track
     * does, a name line and a description line off the label fields; over
     * rows one `recordLabel` line carrying both, built into each record.
     * `lettered` is which kinds it letters before the fit ladder, on lines
     * of their own or on the one line.
     */
    get recordsLabelPlan() {
      const shown = this.recordsVisibleLabels
      const read = labelsReadByWorker(shown, self.recordFieldReads)
      const lettered = {
        names: shown.name !== '',
        descriptions: shown.description !== '',
      }
      return self.recordsOnly
        ? {
            configLabels: read,
            recordLabels: NO_RECORD_LABELS,
            lettered,
            showLabels: lettered.names,
            showDescriptions: lettered.descriptions,
          }
        : {
            configLabels: RECORD_LABEL_LINE,
            recordLabels: read,
            lettered,
            showLabels: lettered.names || lettered.descriptions,
            showDescriptions: false,
          }
    },
    /**
     * #getter
     * The band's records as plugin-features render data, one entry per
     * fetched region, empty while the band is off. Keyed off the payload
     * and the displayed regions' bounds, never the row-placed map or
     * `visibleBlocks`, which would rebuild it per reorder or per frame.
     */
    get recordsRenderDataMap(): ReadonlyMap<number, LayoutRegionData> {
      const out = new Map<number, LayoutRegionData>()
      const cellData =
        self.canRender && self.showRecords ? self.cellData : undefined
      if (cellData) {
        const { configLabels, recordLabels } = this.recordsLabelPlan
        const config = recordsDisplayConfig({
          featureHeight: self.recordsFeatureHeight,
          labels: configLabels,
          tooltip: self.recordFieldReads.tooltip,
          faceted: self.recordsFacet !== undefined,
        })
        const { jexl } = getEnv(self).pluginManager
        const { displayedRegions } = self.view
        const featureColors = self.regionRecordColors
        const carriersOf = this.recordCarriersOf
        for (const k in cellData.perRegionCellData) {
          const displayedRegionIndex = Number(k)
          const data = cellData.perRegionCellData[k]!
          const region = displayedRegions[displayedRegionIndex]
          if (region && data.featureInfo.length) {
            out.set(
              displayedRegionIndex,
              buildRecordsRenderData({
                data: {
                  ...data,
                  featureColors: featureColors.get(displayedRegionIndex)!,
                },
                region,
                labels: recordLabels,
                carriersOf,
                config,
                jexl,
              }),
            )
          }
        }
      }
      return out
    },
    /**
     * #getter
     * The fetched records listing parts their boxes can draw, by ID: none
     * while a picked `encoding.color` paints the records, nor on one packed
     * row, where a part would cover the records drawn over its own.
     */
    get complexRecords(): ReadonlyMap<string, VariantFeatureInfo> {
      return new Map(
        self.recordsColorBySvClass && !this.recordsPackCollapsed
          ? Object.values(self.cellData?.perRegionCellData ?? {}).flatMap(
              data =>
                data.featureInfo.flatMap(info =>
                  info.parts.some(part => part.within)
                    ? [[info.featureId, info] as const]
                    : [],
                ),
            )
          : [],
      )
    },
  }
}

export type RecordsRender = ReturnType<typeof recordsRenderViews>

/** What {@link recordsColorScaleViews} reads: the band and its records. */
export interface RecordsColorScaleHost {
  showRecords: boolean
  recordsColorBySvClass: boolean
  keyedRecords: KeyedVariants
  /** The classes of the complex records' parts, where the host lays them out. */
  recordsPartSvTypes?: readonly string[]
}

/** The records band's key, which the display and a static export install alike. */
export function recordsColorScaleViews(self: RecordsColorScaleHost) {
  return {
    /**
     * #getter
     * The key to the records band's SV classes, the ones its records on
     * screen hold and the parts of the complex ones, while it colors by them.
     */
    get recordsColorScales(): ColorScale[] {
      return self.showRecords && self.recordsColorBySvClass
        ? [
            svClassScale([
              ...self.keyedRecords.svTypes,
              ...(self.recordsPartSvTypes ?? []),
            ]),
          ].filter(scale => scale.entries.length > 0)
        : []
    },
  }
}

interface RecordsLayoutHost extends RecordsRenderHost, RecordsRender {
  height: number
  atGenomicPositions: boolean
  connectorsBand: Band
  fitHeightToDisplay: boolean
  autoHeight: boolean
  fitTargetHeight: number
  scrollTop: number
  rowsContentHeight: number
  rowsTopOffset: number
  availableHeight: number
}

export function recordsLayoutViews(self: RecordsLayoutHost) {
  // LinearBasicDisplay's own feature band, hosted for the records. Its host
  // is a plain object and not this model, whose `facet` is the sample
  // facet and not a feature one.
  const host: FeatureBandHost = {
    get rpcDataMap() {
      return self.recordsRenderDataMap
    },
    get layoutReady() {
      return self.showRecords && self.canRender
    },
    get layoutInputs() {
      return self.recordsLayoutInputs
    },
    get showLabels() {
      return self.recordsLabelPlan.showLabels
    },
    get effectiveShowDescriptions() {
      return self.recordsLabelPlan.showDescriptions
    },
    get facet() {
      return self.recordsFacet
    },
    get fitMeasureFeatureIds() {
      return self.recordsMeasureIds
    },
    get fitHeightToDisplay() {
      return !self.recordsOnly || self.fitHeightToDisplay
    },
    get autoHeight() {
      return self.recordsOnly && self.autoHeight
    },
    showsEveryIsoform: true,
    reservesBelowLabelRows: false,
    get fitTargetHeight() {
      return bands.get().reserved.records
    },
    get labelFontSize() {
      return self.recordsFontSize
    },
    // over rows a record the band has no room for hides; with no rows the
    // band is the display, and squeezes as a feature track does
    get hidesOverflow() {
      return !self.recordsOnly
    },
  }
  const band = hostFeatureBand(host)
  const partsOverBoxes = computed(() => {
    const laid = band.laidOutDataMap
    const infos = self.complexRecords
    return infos.size === 0
      ? laid
      : new Map(
          [...laid].map(([index, data]) => [
            index,
            withComplexParts(data, infos, self.view.coarseBpPerPx),
          ]),
        )
  })
  const fullStackHeight = computed(() =>
    maxBottom(band.baseLaidOutDataMap, self.recordsMeasureIds),
  )
  const heldHeight = computed(() =>
    recordsBandHeightOverRows({
      recordsHeight: self.recordsHeight,
      recordsHeightHeld: self.recordsHeightHeld,
      recordsContentHeight: fullStackHeight.get(),
    }),
  )
  const overRows = computed(() =>
    boundRecordsBand({
      band: { active: self.showRecords, height: heldHeight.get() },
      written: self.recordsHeightWritten,
      trackHeight: self.fitTargetHeight,
    }),
  )
  // with the rows hidden the display's `height` reads this band, so only the
  // records-only branch, whose `height` does not, reads `height` back
  const recordsBand = computed(() => {
    const active = self.showRecords
    return self.recordsOnly
      ? { active, height: self.height }
      : self.drawsGenotypeRows
        ? overRows.get()
        : { active, height: heldHeight.get() }
  })
  const bands = computed(() =>
    variantTopBandsGeometry({
      records: recordsBand.get(),
      showChips: self.atGenomicPositions && !self.recordsOnly,
      connectors: self.connectorsBand,
    }),
  )
  return {
    /**
     * #getter
     * The bands stacked above the rows, resolved once: the layout below
     * and the painters read this instead of summing the bands
     * (`variantTopBands.ts`). Over drawn rows the records band is
     * `records.height` once written, its opening stack up to the default
     * and its share of the track before, and never so tall the rows lose
     * their floor.
     */
    get topBands() {
      return bands.get()
    },
    /**
     * #getter
     * The records band folded alone, which its seam drag is clamped
     * against.
     */
    get recordsSeamStack() {
      return recordsBandStack(recordsBand.get())
    },
    /**
     * #getter
     * The px the band takes of the track over drawn rows, answered while the
     * rows are hidden too: what a band write made then moves the slot
     * `height` from, so the rows come back at the px they left.
     */
    get recordsBandOverRows() {
      return reservedPx(overRows.get())
    },
    /**
     * #getter
     * The track at which the genotype rows under the bands show their whole
     * content, the lines leading them included: what the track handle's
     * double click grows to at genomic positions.
     */
    get rowsContentTrackHeight() {
      return trackHeightForRows({
        rowsHeight:
          self.rowsContentHeight + self.rowsTopOffset - this.topBands.bottom,
        recordsHeight: self.showRecords ? heldHeight.get() : 0,
        written: self.recordsHeightWritten,
      })
    },
    /**
     * #getter
     * `HeightModeMixin`'s hook: with no rows, the records' `full`
     * stack on screen, as LinearBasicDisplay grows to its features;
     * over rows the slot height, so `grow` keeps the track's height.
     */
    get growTargetHeight() {
      return self.recordsOnly && self.cellData !== undefined && self.canRender
        ? Math.max(MIN_GROW_HEIGHT, fullStackHeight.get())
        : self.fitTargetHeight
    },
    /**
     * #getter
     * The rung the band keeps and the scale that fits it, off
     * LinearBasicDisplay's ladder run against `recordsHeight`: under the
     * cap the `full` rung fits at scale 1; past it descriptions go, then
     * bodies thin, names decimate, names go, and the boxes squeeze.
     */
    get recordsFitStage(): FitStage {
      return band.fitStage
    },
    /**
     * #getter
     * What the band's painter, labels and hit test all read: the kept
     * stack. With no rows it is scaled when the fit squeezed it, as a
     * feature track's; over rows it never squeezes, and past the ladder's
     * last rung a record that does not fit the band hides.
     */
    get recordsLaidOutDataMap(): ReadonlyMap<number, FeatureDataResult> {
      return partsOverBoxes.get()
    },
    /**
     * #getter
     * The SV classes of the complex records' parts drawn on screen.
     */
    get recordsPartSvTypes(): readonly string[] {
      const { coarseBpPerPx, settledDynamicBlocks } = self.view
      const infos = self.complexRecords
      const windows = windowsByRegion(keyWindowsOf(settledDynamicBlocks))
      return infos.size === 0
        ? []
        : [...band.laidOutDataMap].flatMap(([index, data]) =>
            placedParts(data, infos, coarseBpPerPx)
              .filter(({ part }) =>
                touchesAny(windows.get(index) ?? [], part.start, part.end),
              )
              .map(({ part }) => part.svType),
          )
    },
    /**
     * #getter
     * How many records on screen the band leaves unplaced, past its
     * height over rows.
     */
    get recordsHiddenCount() {
      return countTruncatedFeatures(
        this.recordsLaidOutDataMap,
        self.recordsOnScreenIds,
      )
    },
    /**
     * #getter
     * The records the band placed on screen, which its key lists: none of a
     * hidden section's, nor of one past the band's height.
     */
    get recordsPlacedOnScreenIds() {
      const onScreen = self.recordsOnScreenIds
      const placed = new Set<string>()
      for (const data of this.recordsLaidOutDataMap.values()) {
        for (const { featureId, topPx } of data.flatbushItems) {
          if (isPlacedRow(topPx) && onScreen.has(featureId)) {
            placed.add(featureId)
          }
        }
      }
      return placed
    },
    /**
     * #getter
     * The band's whole stack at full size, labels included: the height
     * at which no record hides.
     */
    get recordsStackHeight() {
      return Math.ceil(fullStackHeight.get())
    },
    /**
     * #getter
     * The record sections in stacking order, each with the chip row the
     * packer reserved above it; empty while the records are one section.
     */
    get recordsGroupSections(): FeatureGroupSection[] {
      return band.groupSections
    },
    /**
     * #getter
     * Which label kinds the band paints: what the kept rung reserved, so a
     * box never claims width for a description the band had no room for.
     */
    get recordsRenderedLabels(): LabelPlacementContext {
      return band.renderedLabels
    },
    /**
     * #getter
     * The note on the records' Names and Descriptions checkboxes while the
     * band's fit ladder is not honouring them. Over rows both ride the one
     * label line, so the line's note is the descriptions' too.
     */
    get recordsLabelFitHints() {
      const hints = band.labelFitHints
      return self.recordsOnly ? hints : { ...hints, descriptions: hints.names }
    },
    /**
     * #getter
     * Per-region hit index over the band's laid-out records, off the
     * painted stack and the RENDERED label flags, a label's overhang being
     * part of its hit box. Held alive by the `RecordsHitIndexes` autorun
     * across pointer frames.
     */
    get recordsFlatbushIndexes() {
      return band.flatbushIndexes
    },
    /**
     * #getter
     * The band's record ids to the primitives they painted, per region.
     * Held by no autorun, as a feature track's: built when a hover or a
     * highlight first asks, and the per-region memo outlives the computed.
     */
    get recordsRegionInstanceIndexes() {
      return band.regionInstanceIndexes
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the records band and the connector-line
     * zone, which `rowsTopOffset` stacks the focus chip's line under.
     */
    get rowsHeaderHeight() {
      return this.topBands.bottom
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the chips' strip, which holds only
     * controls. It shows only at genomic positions, where the connectors
     * take no height, so it sits directly above the focus chip's line.
     */
    get rowsHeaderControlsHeight() {
      return this.topBands.reserved.chips
    },
    /**
     * #getter
     * Whether the records' chips head the band rather than sit in the strip:
     * while the genotype rows draw under it, so the two read as subtracks,
     * and it is taller than a chip. With the rows hidden the records have no
     * × to show.
     */
    get recordsChipsHeadBand() {
      return (
        self.drawsGenotypeRows &&
        self.showRecords &&
        this.topBands.reserved.records > GROUP_LABEL_HEIGHT
      )
    },
    /**
     * #getter
     * Whether the band's top holds its sections' chips (`records.facet`),
     * or with none on screen the way back from hidden sections, which then
     * carry the records' chips ahead of them.
     */
    get recordsSectionChipsDrawn() {
      return (
        self.recordsFacet !== undefined &&
        (this.recordsGroupSections.length > 0 ||
          self.recordsHiddenGroups.size > 0)
      )
    },
    /**
     * #getter
     * Every record section the Sections dialog lists, hidden or not; none
     * while the records stack in one section.
     */
    get recordsKnownSections() {
      const facet = self.recordsFacet
      return facet
        ? knownSections(
            self.recordsRenderDataMap.values(),
            facet,
            self.recordsHiddenGroups,
          )
        : []
    },
    /**
     * #getter
     * The rows; with no rows the records' drawn stack on screen, as a
     * feature track scrolls what `fixed` or a capped `grow` cannot show.
     */
    get scrollContentHeight() {
      return self.recordsOnly
        ? maxBottom(this.recordsLaidOutDataMap, self.recordsOnScreenIds)
        : self.rowsContentHeight
    },
    /**
     * #getter
     */
    get scrollViewportHeight() {
      return self.recordsOnly
        ? this.topBands.reserved.records
        : self.availableHeight
    },
    /**
     * #getter
     * How far the records band is scrolled: the display's `scrollTop`
     * with no rows, where the band is what scrolls, else 0.
     */
    get recordsScrollTop() {
      return self.recordsOnly ? self.scrollTop : 0
    },
    /**
     * #getter
     * `MultiRegionDisplayMixin`'s hook: whether `searchFeatureByID` has a
     * laid-out band to search, so an overlay can tell a record off the band
     * from a band not laid out yet.
     */
    get layoutReady() {
      return self.showRecords && self.canRender && self.cellData !== undefined
    },
    /**
     * #method
     * Where a record drew, `[startBp, top, endBp, bottom]`, as a feature
     * track answers it: the breakpoint split view's overlay subtracts the
     * display's `scrollTop`, so the top is the band's own, which over rows
     * does not scroll. A record the band hides is not found.
     */
    searchFeatureByID(id: string) {
      const drawn = band.searchFeatureByID(id)
      const shift = self.scrollTop - this.recordsScrollTop
      return drawn
        ? ([drawn[0], drawn[1] + shift, drawn[2], drawn[3] + shift] as const)
        : undefined
    },
  }
}

export type RecordsLayout = ReturnType<typeof recordsLayoutViews>

interface RecordsTrackHeightHost {
  recordsOnly: boolean
  drawsGenotypeRows: boolean
  autoHeight: boolean
  hostInitialized: boolean
  grownHeight: number
  fitTargetHeight: number
  topBands: RecordsLayout['topBands']
}

export function recordsTrackHeightViews(self: RecordsTrackHeightHost) {
  return {
    /**
     * #getter
     * Genotype rows hidden on a VCF with samples: the band and its chip
     * strip are all the track draws, and the slot `height` waits for the
     * rows' return.
     */
    get rowsHidden() {
      return !self.drawsGenotypeRows && !self.recordsOnly
    },
    /**
     * #getter
     * The records band as the whole track, which the R export hands over
     * as a feature track: the height it draws at, and whether it fits its
     * records into that height, as it does over hidden rows. Undefined
     * while genotype rows draw.
     */
    get recordsAlone(): { height: number; fits: boolean } | undefined {
      return self.drawsGenotypeRows
        ? undefined
        : { height: self.topBands.reserved.records, fits: this.rowsHidden }
    },
    /**
     * #getter
     * Over genotype rows the track is the slot's height, which the records
     * band and its chip strip come out of, the rows taking the rest; with
     * the rows hidden the track is the band and its chip strip. With no
     * samples, or in a ring, the band is the display, sized by
     * `heightMode`. Overrides `HeightModeMixin.height`.
     */
    get height(): number {
      return this.rowsHidden
        ? self.topBands.bottom
        : self.autoHeight && self.hostInitialized
          ? self.grownHeight
          : self.fitTargetHeight
    },
  }
}

interface RecordsTrackResizeHost {
  rowsHidden: boolean
  drawsGenotypeRows: boolean
  atGenomicPositions: boolean
  height: number
  scrollableHeight: number
  rowsContentTrackHeight: number
  topBands: RecordsLayout['topBands']
  setHeight: (height: number) => number
  resizeHeight: (distance: number) => number
  expandToContentHeight: () => number
  resizeRecordsBand: (distance: number) => number
  showAllRecordRows: () => number
}

export function recordsTrackResizeActions(self: RecordsTrackResizeHost) {
  const superSetHeight = self.setHeight
  const superResizeHeight = self.resizeHeight
  const superExpandToContentHeight = self.expandToContentHeight
  return {
    /**
     * #action
     * `TrackHeightMixin`'s, floored so the rows under the chips' strip
     * keep `MIN_BAND_HEIGHT` wherever the strip draws.
     */
    setHeight(height: number) {
      return superSetHeight(
        Math.max(height, self.topBands.reserved.chips + MIN_BAND_HEIGHT),
      )
    },
    /**
     * #action
     * With the rows hidden the track's edge resizes the records band;
     * otherwise `HeightModeMixin`'s, on the slot the track draws at.
     */
    resizeHeight(distance: number) {
      return self.rowsHidden
        ? self.resizeRecordsBand(distance)
        : superResizeHeight(distance)
    },
    /**
     * #action
     * With the rows hidden the handle's double click grows the band
     * to its whole stack, so no record hides; it never shrinks it. Over
     * rows under the records band it grows the track to where the rows
     * show their whole content, past the px they lack by what the band
     * takes of the taller track.
     */
    expandToContentHeight() {
      return self.rowsHidden
        ? self.showAllRecordRows()
        : self.drawsGenotypeRows &&
            self.atGenomicPositions &&
            self.scrollableHeight > 0
          ? self.resizeHeight(self.rowsContentTrackHeight - self.height)
          : superExpandToContentHeight()
    },
  }
}

interface RecordsLayoutActionsHost extends RecordsLayout {
  configuration: RecordsSettingsHost['configuration']
  openingHeight: number | undefined
  openingRecordsHeight: number | undefined
  recordsOnly: boolean
  drawsGenotypeRows: boolean
  rowsHidden: boolean
  configuredHeight: number
  fitTargetHeight: number
  setHeight: (height: number) => number
}

export function recordsLayoutActions(self: RecordsLayoutActionsHost) {
  // A resize the clamp leaves where it is writes nothing, so an empty band
  // pushed shut stays unwritten; one pulled open opens at least at the floor,
  // since it is empty for want of records, not set below the floor.
  function writeRecordsHeight(
    before: number,
    after: number,
    movesTrack: boolean,
  ) {
    if (after !== before) {
      const written =
        before === 0 ? boundBandHeight(after, RECORDS_BAND_BOUNDS) : after
      const overRows = self.recordsBandOverRows
      setConf(self, ['records', 'height'], written)
      if (movesTrack) {
        self.setHeight(self.configuredHeight + written - overRows)
      }
    }
    return self.topBands.reserved.records - before
  }
  function resizeRecordsBand(distance: number) {
    const before = self.topBands.reserved.records
    const target = before + distance
    return self.drawsGenotypeRows
      ? writeRecordsHeight(
          before,
          dragRecordsHeight(
            self.recordsSeamStack,
            self.fitTargetHeight,
            target,
          ),
          false,
        )
      : writeRecordsHeight(
          before,
          clampBandHeight(before, target, RECORDS_BAND_BOUNDS),
          self.rowsHidden,
        )
  }
  return {
    /**
     * #action
     * Raise the band to its whole stack, so no record row hides; it never
     * shrinks it. The `+N hidden` chip, and the track handle's double click
     * with the rows hidden. Beside rows, drawn or hidden, the slot `height`
     * rises by as much in the same action, so the band grows the track and
     * the rows keep their px.
     */
    showAllRecordRows() {
      const before = self.topBands.reserved.records
      return writeRecordsHeight(
        before,
        clampBandHeight(
          before,
          Math.max(before, self.recordsStackHeight),
          RECORDS_BAND_BOUNDS,
        ),
        !self.recordsOnly,
      )
    },
    /**
     * #action
     * Resize the band by `distance` from what it draws, answering how far
     * it moved, as `resizeHeight` answers for the track. Over drawn rows it
     * trades px with them inside the track, down to the records' floor and
     * up to the rows'. With the rows hidden the band is the track, so it
     * has no ceiling, and the slot `height` moves with it, so the rows come
     * back at the px they left.
     */
    resizeRecordsBand,
    /**
     * #action
     * The seam handle's drag: `resizeRecordsBand` to `height`.
     */
    setRecordsHeight(height: number) {
      resizeRecordsBand(height - self.topBands.reserved.records)
    },
    /**
     * #action
     * Hold the band's height over rows from its first layout of a fetched
     * record as `records.collapsed` packs it, not one collapsed past the
     * density budget: its stack up to the default, whatever the track leaves it
     * then. From then on a pan fits the records inside the band rather than
     * resizing it, and a region with no record before that spends nothing.
     * Held on this display alone, never written, so viewing a track edits
     * no session; a written `records.height` wins over it.
     */
    settleRecordsBandHeight() {
      self.openingRecordsHeight = Math.min(
        self.recordsStackHeight,
        DEFAULT_RECORDS_HEIGHT,
      )
    },
    /**
     * #action
     * Hold a records-only track's height from its first layout with a
     * record on screen: its `full` stack up to the default, so a sparse
     * window opens compact. Once for this display, so a pan into a denser
     * window fits the records inside the box rather than moving it. Held
     * on this display alone, never written, so viewing a track edits no
     * session; a written `height` wins over it.
     */
    settleRecordsOpeningHeight() {
      self.openingHeight = Math.min(
        self.growTargetHeight,
        DEFAULT_VARIANT_DISPLAY_HEIGHT,
      )
    },
  }
}

interface RecordsOpeningHeightHost
  extends RecordsLayoutHost, RecordsLayoutActionsHost {
  heightWritten: boolean
  inRing: boolean
}

/**
 * Settle the opening heights once: with no rows the track's, at the first
 * layout with a record on screen, unless `grow`, a ring or a written `height`
 * sizes it; over rows the band's, at the first layout packing a record at its
 * display mode, unless `records.height` is written.
 */
export function installRecordsOpeningHeight(
  self: RecordsOpeningHeightHost & ReturnType<typeof recordsLayoutActions>,
) {
  autorunOnReadyView(
    self,
    () => {
      if (
        self.recordsOnly &&
        self.openingHeight === undefined &&
        !self.heightWritten &&
        !self.autoHeight &&
        !self.inRing &&
        self.recordsStackHeight > 0
      ) {
        self.settleRecordsOpeningHeight()
      }
    },
    { name: 'RecordsOpeningHeight' },
  )
  autorunOnReadyView(
    self,
    () => {
      if (
        !self.recordsOnly &&
        self.showRecords &&
        !self.recordsHeightHeld &&
        self.recordsPackCollapsed === self.recordsCollapsed &&
        self.recordsStackHeight > 0
      ) {
        self.settleRecordsBandHeight()
      }
    },
    { name: 'RecordsBandHeight' },
  )
}
