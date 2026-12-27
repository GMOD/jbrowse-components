import { fullConfSnapshot } from '@jbrowse/core/configuration'
import { tablesFeatureAdapter } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import {
  DEFAULT_BYTE_LIMIT,
  numberByFirstAppearance,
  overRowLimitError,
} from '@jbrowse/core/data_adapters/tables'
import { ungatedResult } from '@jbrowse/core/rpc/byteBudget'
import { colorKeyTables } from '@jbrowse/core/ui/rampKey'
import { isObject } from '@jbrowse/core/util'
import { abgrToHex, cssColorToHex } from '@jbrowse/core/util/colorBits'
import {
  fitTargetHeightViews,
  grownHeightViews,
  heightModeViews,
} from '@jbrowse/display-kit/HeightModeMixin'
import ParkedColorMixin from '@jbrowse/display-kit/ParkedColorMixin'
import TrackHeightMixin from '@jbrowse/display-kit/TrackHeightMixin'
import { keyWindowsOf, touchesAny } from '@jbrowse/display-kit/keyWindows'
import {
  byteGatedFetchRegions,
  regionBlocks,
  windowFrames,
} from '@jbrowse/display-kit/regionHost'
import { types } from '@jbrowse/mobx-state-tree'
import {
  featureBandTables,
  tablesBlocks,
} from '@jbrowse/plugin-features/tables'
import { RowHeightMixin } from '@jbrowse/tree-sidebar/RowHeightMixin'
import { ROW_COLOR_SCALE_ID } from '@jbrowse/tree-sidebar/rowColorKey'
import { rowNoticeViews } from '@jbrowse/tree-sidebar/rowNoticeViews'
import {
  rowsContentHeightViews,
  treeSidebarRowsConfigViews,
  treeSidebarRowStages,
} from '@jbrowse/tree-sidebar/treeSidebarRowViews'
import { runInAction } from 'mobx'

import BcfAdapterF from './BcfAdapter/index.ts'
import {
  cellHueInputViews,
  cellHueValuesReadViews,
  cellHueViews,
  cellKeyViews,
  regionCellColorViews,
  variantDataKeyViews,
} from './LinearVariantDisplay/cellColorViews.ts'
import configSchemaFactory from './LinearVariantDisplay/configSchema.ts'
import {
  densityRung,
  recordDensityAlpha,
} from './LinearVariantDisplay/densityFade.ts'
import {
  keyedRecordViews,
  keyedVariantViews,
  otherAltHueViews,
} from './LinearVariantDisplay/keyedVariants.ts'
import {
  recordColorViews,
  recordsColorScaleViews,
  recordsKeyViews,
  recordsLayoutViews,
  recordsRenderViews,
  recordsSettingsViews,
  recordsTrackHeightViews,
} from './LinearVariantDisplay/recordsBandViews.ts'
import { variantRpcPropsViews } from './LinearVariantDisplay/rpcPropsViews.ts'
import {
  variantColorSettingViews,
  variantDrawnRowViews,
  variantFetchViews,
  variantGenotypeRowViews,
  variantGenotypesShowViews,
  variantHeightViews,
  variantRowConfigViews,
  variantRowHookViews,
  variantRowsHeightViews,
} from './LinearVariantDisplay/variantRowViews.ts'
import {
  boundHeldRecordsBand,
  variantTopBandsGeometry,
} from './LinearVariantDisplay/variantTopBands.ts'
import SplitVcfTabixAdapterF from './SplitVcfTabixAdapter/index.ts'
import { sourcesAndWarnings } from './VariantRPC/MultiSampleVariantGetSources.ts'
import { genotypeMatrixOf } from './VariantRPC/buildGenotypeMatrix.ts'
import { variantCellData } from './VariantRPC/executeVariantCellData.ts'
import { fetchVariantFeatures } from './VariantRPC/fetchVariantFeatures.ts'
import {
  readAltDosages,
  readPhasedAlleleIndicators,
} from './VariantRPC/genotypeMatrixEncoding.ts'
import { altColumnCount } from './VariantRPC/getGenotypeMatrix.ts'
import { matrixWalkOf } from './VariantRPC/matrixWalk.ts'
import VcfAdapterF from './VcfAdapter/index.ts'
import VcfTabixAdapterF from './VcfTabixAdapter/index.ts'
import { buildSampleIndex, decodeGenotype } from './shared/genotypeCodec.ts'
import {
  maskSpanningDeletion,
  spanningDeletionAllele,
} from './shared/getPhasedColor.ts'
import { hasSampleCount } from './shared/hasProcessGenotypes.ts'
import {
  placeSites,
  readSiteGenotypes,
  withSiteGenotypes,
} from './shared/siteGenotypes.ts'

import type { RecordsView } from './LinearVariantDisplay/recordsBandViews.ts'
import type { WalkColors } from './LinearVariantDisplay/walkColors.ts'
import type { CellDataResult } from './VariantRPC/executeVariantCellData.ts'
import type { SiteGenotypes } from './shared/siteGenotypes.ts'
import type { ProcessedSource, Source } from './shared/types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { TablesRegion } from '@jbrowse/core/data_adapters/tables'
import type { Feature, Region } from '@jbrowse/core/util'
import type { KeyWindow } from '@jbrowse/display-kit/keyWindows'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type { FeatureTablesArgs } from '@jbrowse/plugin-features/tables'

const base = types
  .compose(
    'VariantTablesHost',
    TrackHeightMixin(),
    ParkedColorMixin(),
    RowHeightMixin(),
    types.model({ configuration: configSchemaFactory() }),
  )
  .volatile(
    (): {
      adapterSamples: Source[] | undefined
      siteGenotypes: SiteGenotypes
      keyWindows: readonly KeyWindow[]
      cellData: CellDataResult | undefined
    } => ({
      adapterSamples: undefined,
      siteGenotypes: {},
      keyWindows: [],
      cellData: undefined,
    }),
  )
  .actions(self => ({
    setAdapterSamples(samples: Source[], sites: SiteGenotypes) {
      self.adapterSamples = withSiteGenotypes(samples, sites)
      self.siteGenotypes = sites
    },
    setKeyWindows(windows: readonly KeyWindow[]) {
      self.keyWindows = windows
    },
    setCellData(cellData: CellDataResult) {
      self.cellData = cellData
    },
  }))
  .views(self => ({
    get samplePloidy(): Readonly<Record<string, number>> | undefined {
      return self.cellData?.samplePloidy
    },
    /**
     * No fade: the tables give each record's alpha apart
     * (`variantDensityAlpha`), for a host drawing at its own scale.
     */
    get regionRecordAlpha(): ReadonlyMap<number, Float32Array | undefined> {
      return new Map()
    },
  }))
  .views(self => variantRowConfigViews(self))
  .views(self => variantGenotypesShowViews(self))
  .views(self => variantColorSettingViews(self))
  .views(self => cellHueInputViews(self))
  .views(self => cellHueValuesReadViews(self))
  .views(self => cellHueViews(self))
  .views(self => variantGenotypeRowViews(self))
  .views(self => keyedVariantViews(self))
  .views(self => otherAltHueViews(self))
  .views(self => treeSidebarRowsConfigViews(self))

const variantHostRows = treeSidebarRowStages<ProcessedSource>()(base)
  .views(self => variantDrawnRowViews(self))
  .views(self => variantFetchViews(self))
  .views(() => ({
    /**
     * No walk colors: the table's `color` column is each row's own color,
     * never a graph track's beside it in some view.
     */
    get walkColors(): readonly WalkColors[] {
      return []
    },
  }))
  .views(self => variantRowHookViews(self))
  .views(self => variantHeightViews(self))
  .views(self => variantRowsHeightViews(self))
  .views(self => recordsKeyViews(self))
  .views(() => ({
    get gateActive() {
      return false
    },
    get aboveForceLoadFloor() {
      return false
    },
    get openingRecordsHeight() {
      return undefined
    },
  }))

/**
 * The variant display reduced to what its tables read: the display's config,
 * the samples the adapter lists, the windows the regions show and the
 * payload the fetch reports, under the row views the display installs, its
 * row hooks, what it fetches, its cell coloring, whether it draws its
 * genotype rows, the height its rows divide and what it keys. No session and
 * no view, so no window whose records stack: its `height` is the track, and
 * its rows take what the chips' strip and a records band at its stated or
 * default height leave (`rowsHeaderHeight`). Its env holds the
 * `pluginManager` the jexl filters evaluate through.
 */
const VariantTablesHost = variantHostRows
  .views(self => ({
    /** The records the band keys: with no layout, every keyed record. */
    get keyedRecords() {
      return self.keyedVariants
    },
  }))
  .views(self => cellKeyViews(self))
  .views(self => recordColorViews(self))
  .views(self => recordsColorScaleViews(self))
  .views(self => regionCellColorViews(self))
  .views(self => variantDataKeyViews(self))
  .views(self => recordsSettingsViews(self))
  .views(self => ({
    /**
     * `TreeSidebarMixin`'s hook, as the display answers it while rows draw:
     * its top bands' bottom (`variantTopBandsGeometry`), the chips' strip
     * under the records band, no connectors at genomic positions. With no
     * layout the band's stack is the height it states, `records.height`
     * else its default, bound against the track as the display binds it
     * (`boundHeldRecordsBand`), which is the display's band wherever the
     * records in view stack to the default.
     */
    get rowsHeaderHeight() {
      return self.drawsGenotypeRows
        ? variantTopBandsGeometry({
            records: boundHeldRecordsBand({
              active: self.showRecords,
              written: self.recordsHeightWritten,
              trackHeight: self.height,
              recordsHeight: self.recordsHeight,
              recordsHeightHeld: self.recordsHeightHeld,
              recordsContentHeight: self.recordsHeight,
            }),
            showChips: self.atGenomicPositions && !self.recordsOnly,
            connectors: { active: false, height: 0 },
          }).bottom
        : 0
    },
  }))
  .views(variantRpcPropsViews)
  .views(self => rowNoticeViews<ProcessedSource>(self))

const NO_RECORDS_VIEW: RecordsView = {
  coarseBpPerPx: 1,
  displayedRegions: [],
  settledDynamicBlocks: [],
}

const NO_HOST = {}

/**
 * The variant display with no sample rows, as a VCF read as sites: its
 * records band is the whole track, laid out, lettered, colored, keyed and
 * sized by the display's own views over the view frame and payload set on
 * it. As the feature static host, nothing is pinned, scrolled or gated on
 * density, and it never sits in a ring.
 */
const VariantRecordsTablesHost = variantHostRows
  .volatile(() => ({
    view: NO_RECORDS_VIEW,
  }))
  .actions(self => ({
    setView(view: RecordsView) {
      self.view = view
    },
  }))
  .views(self => heightModeViews(self))
  .views(self => fitTargetHeightViews(self))
  .views(() => ({
    get host() {
      return NO_HOST
    },
    get canRender() {
      return true
    },
    get hostInitialized() {
      return true
    },
    get connectorsBand() {
      return { active: false, height: 0 }
    },
  }))
  .views(self => rowsContentHeightViews(self))
  .views(self => recordsSettingsViews(self))
  .views(self => recordColorViews(self))
  .views(self => recordsRenderViews(self))
  .views(self => recordsLayoutViews(self))
  .views(self => keyedRecordViews(self))
  .views(self => cellKeyViews(self))
  .views(self => recordsColorScaleViews(self))
  .views(self => grownHeightViews(self))
  .views(self => recordsTrackHeightViews(self))
  .views(self => variantDataKeyViews(self))
  .views(variantRpcPropsViews)

/** Registers the adapters `variantTables` reads through: VCF, tabixed or not. */
export function registerVariantAdapters(pluginManager: PluginManager) {
  VcfAdapterF(pluginManager)
  VcfTabixAdapterF(pluginManager)
  BcfAdapterF(pluginManager)
  SplitVcfTabixAdapterF(pluginManager)
}

export interface VariantTablesArgs {
  adapterConfig: Record<string, unknown>
  /** The assembly's sequence adapter, which a reference-reading file is keyed on. */
  sequenceAdapter?: Record<string, unknown>
  /**
   * The regions read as a view lays them side by side: one set of rows
   * and one key across them. A record crossing regions is listed in each.
   */
  regions: TablesRegion[]
  /**
   * The regions the view displays, which `regions` are windows into: one
   * locus's whole contig, as the browser shows a locus. The display fetches
   * over each window and the view's margin around it, clamped to the region
   * displayed, which the rows and the key are drawn from, and the tables list the records the windows show. Unset, `regions` themselves.
   */
  displayedRegions?: TablesRegion[]
  /**
   * The display's config as a track's `displays` entry writes it for a
   * `LinearVariantDisplay`: `encoding`, `rows.field` (`'sample'` or
   * `'haplotype'`), `filter` (a predicate list, `minorAlleleFrequency` and
   * `missingness` among its fields), `genotypes.reference.show`, the
   * arrangement `rows` and `facet` and the rest of its slots. Unset reads the
   * default display.
   */
  display?: Record<string, unknown>
  /**
   * The most compressed bytes the regions may need together, refused off the
   * index before any record is fetched.
   */
  byteLimit?: number
  /**
   * The most heap the records may fill, as `VcfFeature.heapBytes` estimates
   * it, for a host whose heap is fixed and whose process ends with it. Unset,
   * none.
   */
  heapLimit?: number
}

/** What a tables host learns of the samples before it fetches. */
interface SampleListing {
  sources: Source[]
  warnings: string[]
}

const NO_SAMPLES: SampleListing = { sources: [], warnings: [] }

/**
 * The display's cell-data fetch, run for a tables host: the adapter, refused
 * where `regions` and the view's margin around them (`fetchRegions`) need
 * more than `byteLimit`, then the samples `listSamples` reads off it and the
 * windows the regions show set on `host`, then the payload it fetches with
 * the host's `rpcProps`, set on it too. `what` names what a refusal over
 * `byteLimit` would have read.
 */
async function fetchCellPayload(
  pluginManager: PluginManager,
  host: Instance<typeof variantHostRows> &
    ReturnType<typeof variantRpcPropsViews>,
  {
    adapterConfig,
    sequenceAdapter,
    regions,
    displayedRegions,
    byteLimit = DEFAULT_BYTE_LIMIT,
    heapLimit,
  }: Omit<VariantTablesArgs, 'display'>,
  {
    what,
    listSamples,
  }: {
    what: string
    listSamples: (
      adapter: BaseFeatureDataAdapter,
      fetchRegions: Region[],
    ) => Promise<SampleListing>
  },
) {
  const adapter = await tablesFeatureAdapter(
    pluginManager,
    adapterConfig,
    sequenceAdapter,
  )
  const { fetchRegions } = await byteGatedFetchRegions({
    adapter,
    regions,
    displayedRegions,
    byteLimit,
    what,
  })
  const listing = await listSamples(adapter, fetchRegions)
  const placed = placeSites(
    runInAction(() => host.rowSites),
    fetchRegions[0]?.assemblyName ?? '',
  )
  const { genotypes, warnings } = await readSiteGenotypes(
    adapter,
    placed.sites,
    placed.regions,
    {},
  )
  host.setAdapterSamples(listing.sources, genotypes)
  host.setKeyWindows(keyWindowsOf(regionBlocks(regions)))
  const result = ungatedResult(
    await variantCellData({
      pluginManager,
      args: runInAction(() => ({
        sessionId: 'tables',
        adapterConfig,
        regions: fetchRegions,
        heapLimit,
        ...host.rpcProps(),
        statusCallback: () => {},
      })),
    }),
    'MultiSampleVariantGetCellData',
  )
  host.setCellData(result.value)
  return {
    adapter,
    fetchRegions,
    listing: {
      ...listing,
      warnings: [...listing.warnings, ...placed.warnings, ...warnings],
    },
    result,
  }
}

/**
 * The variant display's host over what it fetched for `regions`: each
 * region's records its window shows in start order, then in the order they
 * were fetched (`perRegion`, their features in `records`), and the rows it
 * draws (`drawn`), top to bottom.
 */
async function fetchedVariantHost(
  pluginManager: PluginManager,
  { regions, display = {}, ...fetchArgs }: VariantTablesArgs,
) {
  const host = VariantTablesHost.create(
    {
      configuration: {
        ...display,
        variantLayout: 'genomic',
        type: 'LinearVariantDisplay',
        displayId: 'tables',
      },
    },
    { pluginManager },
  )
  const { adapter, listing, result } = await fetchCellPayload(
    pluginManager,
    host,
    { regions, ...fetchArgs },
    {
      what: 'variants',
      listSamples: (adapter, fetchRegions) =>
        sourcesAndWarnings(adapter, fetchRegions, {}),
    },
  )
  const value = result.value
  const fetchOrder = new Map(result.records.map((r, i) => [r.id(), i]))
  const perRegion = regions.flatMap((region, i) => {
    const data = value.perRegionCellData[i]
    const windows = [region]
    return data
      ? [
          {
            region: i,
            data,
            shown: data.featureInfo
              .flatMap((_, f) =>
                touchesAny(
                  windows,
                  data.featurePositions[f * 2]!,
                  data.featurePositions[f * 2 + 1]!,
                )
                  ? [f]
                  : [],
              )
              .sort(
                (a, b) =>
                  data.featurePositions[a * 2]! -
                    data.featurePositions[b * 2]! ||
                  fetchOrder.get(data.featureInfo[a]!.featureId)! -
                    fetchOrder.get(data.featureInfo[b]!.featureId)!,
              ),
          },
        ]
      : []
  })
  const recordOf = new Map(result.records.map(r => [r.id(), r]))
  const records = perRegion.flatMap(({ data, shown }) =>
    shown.map(f => recordOf.get(data.featureInfo[f]!.featureId)!),
  )
  const fetched = new Set(value.rowNames)
  const drawn = runInAction(() =>
    host.drawnRows.filter(row => fetched.has(row.name)),
  )
  return {
    host,
    adapter,
    listing,
    value,
    perRegion,
    recordOf,
    records,
    drawn,
  }
}

/**
 * #api
 * A region of a multi-sample VCF as the variant display fetches,
 * filters and paints it, as tables: `variants`, each record the display
 * keeps, with its `color` as the records band paints it (its SV class's,
 * else `featureDefaultColor`, under no picked `encoding.color` and under
 * `phaseSet`; else the alt cells' hue at full dose) and its `filter`;
 * `info`, each INFO key's
 * values aligned to `variants`, and `infoFields`, the header's declaration
 * of each key; `annotations`, each record's SnpEff `ANN` or VEP `CSQ`
 * consequences, a row per record and consequence, which then leave `info`
 * (`consequenceTables`); `cells`, each sample's (or under
 * `rows.field: 'haplotype'` each haplotype's) cell at each record, with its
 * genotype, its `dosage` and the fill the display paints it; `rows`, the
 * rows the cells name, top to bottom as the display arranges them by `rows`
 * and stacks them in `facet`'s bands, each with its label and band; `bands`,
 * each band's value and label, in stacking order; `legend`, `legendTitle`
 * and `ramps`, the key the display shows; `rowBackground`, the fill the
 * display paints behind its rows; `height`, the display's `height` slot
 * resolved (as written, else its default, 390 for a VCF with genotype rows
 * and 200 for one with none), which while rows draw is the whole track, the
 * records band and its chips' strip inside it; `rowHeight`, the px each row
 * draws at, `rows.step` or what the track leaves the rows divided between
 * them, under a records band at `records.height`, or unset at its default up
 * to its share of the track, which is the display's band wherever the
 * records in view stack that high; and `warnings`, the samples file's, then
 * the display's notices on its rows' banding and narrowing, such as a
 * `rows.kept` naming no sample, and on a `filter` field no variant carries. With
 * `genotypes.reference.show` off, the default, a
 * reference call draws no cell, and `rowBackground` is the reference call's
 * color, standing in for every one; on, `rowBackground` is `''`. With
 * `genotypes.show` off, and unset on a one-sample VCF, no row draws, so
 * `rows` and `cells` are empty, the key is the records', and no genotype is
 * read, so `minorAlleleFrequency` and `missingness` filter nothing, as on a
 * sites-only VCF. The records sit at their genomic positions whatever
 * `variantLayout` says. Several regions share the rows and the key, as the
 * display's regions do: a record crossing regions is listed in each, under
 * one `key`, with its `annotations` once, under its first listing; every
 * `variants` and `cells` row names its `region`'s index, and `cells.variant`
 * indexes the joined `variants`. For a host that draws them itself, such as
 * R through V8. The adapters must be registered on `pluginManager`
 * (`registerVariantAdapters`).
 */
export async function variantTables(
  pluginManager: PluginManager,
  variantArgs: VariantTablesArgs,
) {
  const { host, adapter, listing, value, perRegion, records, drawn } =
    await fetchedVariantHost(pluginManager, variantArgs)
  const sampleIndex = buildSampleIndex(value.sampleNames)
  const {
    band,
    color,
    rowKey,
    rowBands,
    recordColors,
    cellColors,
    scales,
    rowBackground,
    height,
    rowHeight,
    rowWarnings,
  } = runInAction(() => {
    const rowColors = host.resolvedRowColors
    return {
      band: drawn.map(row => host.rowBand(row)),
      color: drawn.map(row => {
        const rowColor = rowColors.get(row.name)
        return rowColor ? cssColorToHex(rowColor) : ''
      }),
      rowKey: colorKeyTables(
        host.rowColorScales.filter(scale => scale.id === ROW_COLOR_SCALE_ID),
      ),
      rowBands: host.rowBands,
      recordColors: host.regionRecordColors,
      cellColors: host.regionCellColors,
      scales: host.dataColorScales,
      rowBackground: host.rowBackground,
      height: host.height,
      rowHeight: host.effectiveRowHeight,
      rowWarnings: [
        ...host.rowSettingNotices,
        ...(value.unreadFilterFields ?? []).map(field =>
          host.unreadFilterFieldNotice(field, 'variant'),
        ),
      ],
    }
  })
  const rows = {
    name: drawn.map(row => row.name),
    label: drawn.map(row => row.label ?? row.name),
    sample: drawn.map(row => row.sampleName),
    haplotype: drawn.map(row => (row.HP === undefined ? 0 : row.HP + 1)),
    ploidy: drawn.map(row => value.samplePloidy[row.sampleName] ?? 0),
    band,
    color,
  }
  const rowIndex = new Map(rows.name.map((name, i) => [name, i]))

  const variants = {
    start: [] as number[],
    end: [] as number[],
    id: [] as string[],
    name: [] as string[],
    ref: [] as string[],
    alt: [] as string[],
    type: [] as string[],
    color: [] as string[],
    filter: records.map(filterOf),
    region: [] as number[],
    key: [] as number[],
  }
  const cells = {
    variant: [] as number[],
    row: [] as string[],
    genotype: [] as string[],
    dosage: [] as (number | null)[],
    color: [] as string[],
    region: [] as number[],
  }
  const keyOf = numberByFirstAppearance<string>()
  const phased = host.rowsField === 'haplotype'
  for (const { region: regionIndex, data, shown } of perRegion) {
    const offset = variants.start.length
    const featureColors = recordColors.get(regionIndex)!
    const variantOf = new Map(shown.map((f, i) => [f, offset + i]))
    for (const f of shown) {
      const info = data.featureInfo[f]!
      variants.start.push(data.featurePositions[f * 2]!)
      variants.end.push(data.featurePositions[f * 2 + 1]!)
      variants.id.push(info.featureId)
      variants.name.push(info.name)
      variants.ref.push(info.ref)
      variants.alt.push(info.alt.join(','))
      variants.type.push(info.type)
      variants.color.push(abgrToHex(featureColors[f]!))
      variants.region.push(regionIndex)
      variants.key.push(keyOf(info.featureId))
    }
    const colors = cellColors.get(regionIndex)!
    for (let i = 0; i < data.numCells; i++) {
      const f = data.cellFeatureIndices[i]!
      const name = value.rowNames[data.cellRowIndices[i]!]!
      const row = rowIndex.get(name)
      const variant = variantOf.get(f)
      if (row === undefined || variant === undefined) {
        continue
      }
      cells.variant.push(variant)
      cells.row.push(name)
      const { alt, genotypeCodes } = data.featureInfo[f]!
      const genotype =
        decodeGenotype(
          value.genotypeDict,
          sampleIndex,
          genotypeCodes,
          rows.sample[row]!,
        ) ?? ''
      cells.genotype.push(genotype)
      cells.dosage.push(
        cellDosage(
          // `*` as missing, which is how the cell is drawn
          phased
            ? genotype
            : maskSpanningDeletion(genotype, spanningDeletionAllele(alt)),
          alt.length,
          phased ? rows.haplotype[row]! - 1 : undefined,
          rows.ploidy[row]!,
        ),
      )
      cells.color.push(abgrToHex(colors[i]!))
      cells.region.push(regionIndex)
    }
  }

  return {
    variants,
    ...infoColumns(records, (await vcfDeclarationsOf(adapter)).info, 'variant'),
    cells,
    rows,
    ...colorKeyTables(scales),
    rowLegend: { label: rowKey.legend.label, color: rowKey.legend.color },
    rowLegendTitle: rowKey.legendTitle,
    bands: {
      key: rowBands.map(b => b.key),
      label: rowBands.map(b => b.label),
    },
    rowBackground,
    height,
    rowHeight,
    config: fullConfSnapshot(host.configuration),
    warnings: [...listing.warnings, ...rowWarnings],
  }
}

/**
 * A record's FILTER as the file writes it, the failed filters joined by `;`,
 * and null for `.`, a record no filter was applied to.
 */
function filterOf(record: Feature) {
  const filter = record.get('FILTER') as string | string[] | undefined
  return Array.isArray(filter) ? filter.join(';') : (filter ?? null)
}

/**
 * A section's keys the header declares, in its order, and the parser's
 * declaration of each, which holds the VCF spec's reserved keys too.
 */
interface Declarations {
  declared: string[]
  meta: Record<string, unknown>
}

function declarationOf(
  meta: Record<string, unknown>,
  key: string,
  field: 'Number' | 'Type' | 'Description',
) {
  const declaration = meta[key]
  return isObject(declaration) ? declaration[field] : undefined
}

async function vcfDeclarationsOf(adapter: BaseFeatureDataAdapter) {
  const header = await adapter.getHeader()
  const metadata = await adapter.getMetadata()
  const section = (field: 'INFO' | 'FORMAT'): Declarations => {
    const meta = isObject(metadata) ? metadata[field] : undefined
    return {
      declared:
        typeof header === 'string'
          ? [
              ...header.matchAll(new RegExp(`^##${field}=<ID=([^,>]+)`, 'gm')),
            ].map(m => m[1]!)
          : [],
      meta: isObject(meta) ? meta : {},
    }
  }
  return { info: section('INFO'), format: section('FORMAT') }
}

type FieldValue = true | (string | number | undefined)[] | undefined

/**
 * Each key's values, one per row, typed by the key's header line: a flag as
 * a boolean, false where the row lacks it; a `Number=1` key as its value; any
 * other `Number` (`A`, `R`, `G`, `.`, 2) as an array, an entry per value. A
 * row lacking a non-flag key, or giving `.`, has null. The keys are the
 * header's, in its order, then any other a row uses, typed as the VCF spec
 * reserves it, else read as a flag where every use is bare and as a
 * `Number=.` string otherwise, as is a key every row gives as `.`. `fields`
 * lists each key's declaration.
 */
function typedColumns(
  rows: readonly (Record<string, FieldValue> | undefined)[],
  { declared, meta }: Declarations,
) {
  const keys = new Set(declared)
  for (const row of rows) {
    for (const key of Object.keys(row ?? {})) {
      keys.add(key)
    }
  }
  const fields = {
    key: [] as string[],
    number: [] as string[],
    type: [] as string[],
    description: [] as string[],
  }
  const columns: Record<string, unknown[]> = {}
  for (const key of keys) {
    const values = rows.map(row => row?.[key])
    const bare =
      values.includes(true) && values.every(v => v === undefined || v === true)
    const type = String(
      declarationOf(meta, key, 'Type') ?? (bare ? 'Flag' : 'String'),
    )
    const number = String(
      declarationOf(meta, key, 'Number') ?? (type === 'Flag' ? 0 : '.'),
    )
    const numeric = type === 'Integer' || type === 'Float'
    fields.key.push(key)
    fields.number.push(number)
    fields.type.push(type)
    fields.description.push(
      String(declarationOf(meta, key, 'Description') ?? ''),
    )
    columns[key] = values.map(v =>
      type === 'Flag' || number === '0'
        ? v !== undefined
        : v === undefined || v === true
          ? null
          : number !== '1'
            ? v.map(x => x ?? null)
            : numeric || v.length === 1
              ? (v[0] ?? null)
              : v.map(x => x ?? '.').join(','),
    )
  }
  return { columns, fields }
}

/**
 * Each record's INFO as `typedColumns` types it, `info` and `infoFields`, less
 * the consequence keys `consequenceTables` parses into `annotations`, each row
 * naming its record's index under `index`.
 */
function infoColumns(
  records: readonly Feature[],
  declarations: Declarations,
  index: 'variant' | 'feature',
) {
  const consequences = consequenceTables(records, declarations, index)
  const parsed = new Set(consequences.annotationFields.key)
  const { columns, fields } = typedColumns(
    records.map(r => {
      const info = r.get('INFO') as Record<string, FieldValue> | undefined
      return info && parsed.size
        ? Object.fromEntries(
            Object.entries(info).filter(([key]) => !parsed.has(key)),
          )
        : info
    }),
    {
      declared: declarations.declared.filter(key => !parsed.has(key)),
      meta: declarations.meta,
    },
  )
  return { info: columns, infoFields: fields, ...consequences }
}

/** The INFO keys SnpEff (ANN) and VEP (CSQ) write a record's consequences under. */
const CONSEQUENCE_KEYS = ['ANN', 'CSQ']

/**
 * The fields a consequence key's header line names: VEP's after `Format:`,
 * SnpEff's after the description's colon, each `|`-separated.
 */
function consequenceFieldNames(description: string) {
  const at = description.indexOf('Format:')
  return description
    .slice(at >= 0 ? at + 'Format:'.length : description.indexOf(':') + 1)
    .replaceAll(/^[\s"']+|[\s"']+$/g, '')
    .split('|')
    .map(name => name.trim())
}

/**
 * Each record's index at its first listing in `records`, which list a record
 * crossing regions once per region.
 */
function firstListings(records: readonly Feature[]) {
  const first = new Map<string, number>()
  records.forEach((record, r) => {
    if (!first.has(record.id())) {
      first.set(record.id(), r)
    }
  })
  return [...first.values()]
}

/**
 * Each record's ANN or CSQ consequences as a table, a row per record and
 * consequence, once per record however many regions list it: `index` names
 * the record's first listing, `key` the INFO key, then a column per
 * field the key's header line names, in its order, each value as the record
 * writes it and null where empty. The header names the fields and types none,
 * so every one is text. `annotationFields` lists each key's fields. A key whose
 * header line names no fields stays in INFO.
 */
function consequenceTables(
  records: readonly Feature[],
  { meta }: Declarations,
  index: 'variant' | 'feature',
) {
  const rows: number[] = []
  const keys: string[] = []
  const columns: Record<string, (string | null)[]> = {}
  const annotationFields = { key: [] as string[], field: [] as string[] }
  const listed = firstListings(records)
  for (const key of CONSEQUENCE_KEYS) {
    const names = consequenceFieldNames(
      String(declarationOf(meta, key, 'Description') ?? ''),
    )
    if (names.length < 2) {
      continue
    }
    for (const name of names) {
      columns[name] ??= rows.map(() => null)
      annotationFields.key.push(key)
      annotationFields.field.push(name)
    }
    for (const r of listed) {
      const info = records[r]!.get('INFO') as
        | Record<string, unknown>
        | undefined
      const entries = info?.[key]
      for (const entry of Array.isArray(entries) ? entries : []) {
        if (typeof entry === 'string' && entry !== '') {
          const parts = entry.split('|')
          rows.push(r)
          keys.push(key)
          for (const column of Object.values(columns)) {
            column.push(null)
          }
          names.forEach((name, i) => {
            const value = parts[i]?.trim()
            columns[name]![rows.length - 1] = value ? value : null
          })
        }
      }
    }
  }
  return {
    annotations: { [index]: rows, key: keys, ...columns },
    annotationFields,
  }
}

/** The adapters a VCF reads through, whose records `variantRecordTables` serves. */
export const VCF_ADAPTER_TYPES = [
  'VcfAdapter',
  'VcfTabixAdapter',
  'BcfAdapter',
  'SplitVcfTabixAdapter',
]

/**
 * #api
 * A VCF's records over `regions` as the variant display draws them with no
 * sample rows, its records band the whole track, in the tables
 * `featureTables` gives a feature track: `display` is the
 * `LinearVariantDisplay`'s config as a VariantTrack's `displays` entry writes
 * it, its record settings under `records` (`compactness`, `collapsed`,
 * `mark`, `labels`, `facet`, `tooltip.field`), `encoding.color`, `filter`, `heightMode`,
 * `height` and `growMaxHeight` top-level. Each record takes the band's color,
 * its SV class's or `featureDefaultColor` under no picked `encoding.color`,
 * and the key lists the classes the placed records hold, as the browser's
 * does. The display's own views lay the band out, run on a static host over
 * the payload the display fetches, which reads no genotype, so every record
 * the filter admits is listed, a record calling none included. The band
 * packs `regions` and the view's margin around each (`fetchRegions`). No
 * density gate refuses a dense window. The adapters must be registered on
 * `pluginManager` (`registerVariantAdapters`).
 */
export async function variantFeatureTables(
  pluginManager: PluginManager,
  {
    regions,
    display = {},
    bpPerPx,
    ...fetchArgs
  }: VariantTablesArgs & Pick<FeatureTablesArgs, 'bpPerPx'>,
) {
  const host = VariantRecordsTablesHost.create(
    {
      configuration: {
        ...display,
        type: 'LinearVariantDisplay',
        displayId: 'tables',
      },
    },
    { pluginManager },
  )
  const { fetchRegions } = await fetchCellPayload(
    pluginManager,
    host,
    { regions, ...fetchArgs },
    { what: 'features', listSamples: () => Promise.resolve(NO_SAMPLES) },
  )
  host.setView({
    coarseBpPerPx: bpPerPx,
    displayedRegions: windowFrames(regions, fetchArgs.displayedRegions).map(
      frame => ({ ...frame, assemblyName: '' }),
    ),
    settledDynamicBlocks: tablesBlocks(regions, bpPerPx),
  })
  const band = runInAction(() => ({
    rpcDataMap: host.recordsRenderDataMap,
    laid: host.recordsLaidOutDataMap,
    renderedLabels: host.recordsRenderedLabels,
    groupSections: host.recordsGroupSections,
    facet: host.recordsFacet,
    hiddenGroupFeatureIds: host.recordsHiddenGroupIds,
    scales: host.dataColorScales,
    showChevrons: true,
    fontSize: host.recordsFontSize,
    onScreen: host.recordsOnScreenIds,
  }))
  return {
    ...featureBandTables(band, regions, bpPerPx),
    bpPerPx,
    config: fullConfSnapshot(host.configuration),
    fetchRegions,
  }
}

/**
 * #api
 * The VCF columns of the records a feature table lists, by its `features.id`,
 * for a host drawing a VCF's records as the variant display's records band
 * does (`variantFeatureTables`), every record, one calling no genotype
 * included:
 * - `records`: each one's `ref`, `alt` (its alleles joined by `,`) and
 *   `filter`, aligned to `ids`.
 * - `info` and `infoFields`: its INFO, as `variantTables` gives them.
 * - `samples`: a row per record and each sample its own file lists, in that
 *   file's header order (a split VCF's per-contig files may differ), `feature` (an
 *   index into `ids`) and `sample`; `format`, a column per FORMAT key aligned
 *   to it, typed as INFO is; and `formatFields`, each key's declaration.
 * - `annotations` and `annotationFields`: its ANN or CSQ consequences, as
 *   `variantTables` gives them, `feature` an index into `ids`.
 *
 * A record `ids` lists more than once, as a feature table lists one crossing
 * regions in each, has its `samples` and `annotations` rows once, `feature`
 * its first index. More `samples` rows than `rowLimit` are refused before any
 * sample is decoded.
 */
export async function variantRecordTables(
  pluginManager: PluginManager,
  {
    adapterConfig,
    sequenceAdapter,
    regions,
    ids,
    rowLimit = Infinity,
  }: {
    adapterConfig: Record<string, unknown>
    sequenceAdapter?: Record<string, unknown>
    regions: { refName: string; start: number; end: number }[]
    ids: readonly string[]
    rowLimit?: number
  },
) {
  const adapter = await tablesFeatureAdapter(
    pluginManager,
    adapterConfig,
    sequenceAdapter,
  )
  const fetched = await fetchVariantFeatures(
    adapter,
    regions.map(r => ({ assemblyName: '', ...r })),
    {},
  )
  const byId = new Map(fetched.map(f => [f.id(), f]))
  const records = ids.map(id => {
    const record = byId.get(id)
    if (!record) {
      throw new Error(`no VCF record ${id} in the regions read`)
    }
    return record
  })
  const listed = firstListings(records)
  const sampleRows = listed.reduce((rows, f) => {
    const record = records[f]!
    return rows + (hasSampleCount(record) ? record.sampleCount() : 0)
  }, 0)
  if (sampleRows > rowLimit) {
    throw overRowLimitError('samples', sampleRows, rowLimit)
  }
  const declarations = await vcfDeclarationsOf(adapter)
  const samples = { feature: [] as number[], sample: [] as string[] }
  const sampleValues: Record<string, FieldValue>[] = []
  for (const f of listed) {
    const values = records[f]!.get('samples') as
      | Record<string, Record<string, FieldValue>>
      | undefined
    for (const [sample, value] of Object.entries(values ?? {})) {
      samples.feature.push(f)
      samples.sample.push(sample)
      sampleValues.push(value)
    }
  }
  const format = typedColumns(sampleValues, declarations.format)
  return {
    records: {
      ref: records.map(r => String(r.get('REF') ?? '')),
      alt: records.map(r =>
        ((r.get('ALT') as string[] | undefined) ?? []).join(','),
      ),
      filter: records.map(filterOf),
    },
    ...infoColumns(records, declarations.info, 'feature'),
    samples,
    format: format.columns,
    formatFields: format.fields,
  }
}

/**
 * A cell's dosage as the cell is drawn: a sample's share of its called alleles
 * that are any ALT, or under `haplotype` that haplotype's allele, 1 for an ALT
 * and 0 for the reference. `*` reads as missing here, where clustering keeps it
 * as a column of its own.
 * null where nothing was called, and for a haplotype of an unphased call,
 * which says a sample carries an ALT but not on which haplotype: null, not
 * NaN, so a JSON host reads what the engine answers.
 */
function cellDosage(
  genotype: string,
  numAlts: number,
  haplotype: number | undefined,
  ploidy: number,
) {
  let dosage = 0
  if (haplotype !== undefined) {
    const out = new Float32Array(Math.max(ploidy, haplotype + 1))
    readPhasedAlleleIndicators(genotype, 0, genotype.length, out, 0, ploidy)
    dosage = out[haplotype]!
  } else if (numAlts > 0) {
    const out = new Float32Array(numAlts)
    readAltDosages(genotype, 0, genotype.length, out, 0, numAlts)
    dosage = out.reduce((sum, d) => sum + d, 0) / 2
  } else if (!/\d/.test(genotype)) {
    return null
  }
  return Number.isNaN(dosage) ? null : dosage
}

/**
 * #api
 * Each record's alpha factor where records too short to see share pixels at
 * `bpPerPx`, as the variant display fades a zoomed-out row
 * (`recordDensityAlpha`) at the power of two `bpPerPx` rounds to: 1 where a
 * record covers its pixels alone. For a host that draws the cells at its own
 * scale. A column may be a number, read as one record, as R's jsonlite
 * unboxes a one-row table.
 */
export function variantDensityAlpha({
  start,
  end,
  bpPerPx,
}: {
  start: number | readonly number[]
  end: number | readonly number[]
  bpPerPx: number
}) {
  const starts = typeof start === 'number' ? [start] : start
  const ends = typeof end === 'number' ? [end] : end
  const positions = new Uint32Array(starts.length * 2)
  for (let f = 0; f < starts.length; f++) {
    positions[2 * f] = starts[f]!
    positions[2 * f + 1] = ends[f]!
  }
  const alpha = recordDensityAlpha(positions, densityRung(bpPerPx))
  return alpha ? Array.from(alpha) : starts.map(() => 1)
}

export type VariantTables = Awaited<ReturnType<typeof variantTables>>

/**
 * #api
 * The matrix the variant display's "Cluster rows by genotype" clusters, over
 * the records and rows `variantTables` gives for the same args
 * (`genotypeMatrixOf`): `rows`, named and ordered as its `rows`; `columns`,
 * each record in `variants.key` order, its key as `variant`, and its `name`,
 * that key 1-based. With a row per sample, a record takes a column per ALT,
 * `allele` its 1-based index and named `<key>.<allele>` where it has several,
 * scored 0 to 2 as twice that allele's share of the called alleles
 * (`readAltDosages`); with a row per haplotype, one column, `allele` 0, 1
 * where the haplotype carries any ALT. `values` holds them row-major, NaN for
 * a no-call, an unphased call's haplotype, and a sample the record's file
 * does not list.
 */
export async function variantGenotypeMatrix(
  pluginManager: PluginManager,
  variantArgs: VariantTablesArgs,
) {
  const { host, value, perRegion, recordOf, drawn } = await fetchedVariantHost(
    pluginManager,
    variantArgs,
  )
  const records = [
    ...new Set(
      perRegion.flatMap(({ data, shown }) =>
        shown.map(f => data.featureInfo[f]!.featureId),
      ),
    ),
  ].map(id => recordOf.get(id)!)
  const { rowsField } = host
  const phased = rowsField === 'haplotype'
  const matrix = await genotypeMatrixOf(matrixWalkOf(records, {}), {
    sources: drawn,
    rowsField,
    samplePloidy: value.samplePloidy,
  })
  const columns = {
    name: [] as string[],
    variant: [] as number[],
    allele: [] as number[],
  }
  records.forEach((record, key) => {
    const alleles = phased ? 0 : altColumnCount(record)
    if (alleles < 2) {
      columns.name.push(String(key + 1))
      columns.variant.push(key)
      columns.allele.push(alleles)
    } else {
      for (let allele = 1; allele <= alleles; allele++) {
        columns.name.push(`${key + 1}.${allele}`)
        columns.variant.push(key)
        columns.allele.push(allele)
      }
    }
  })
  const width = columns.name.length
  const values = new Float32Array(drawn.length * width)
  drawn.forEach(({ name }, row) => {
    values.set(matrix.get(name)!, row * width)
  })
  return { rows: drawn.map(row => row.name), columns, values }
}

export type VariantGenotypeMatrix = Awaited<
  ReturnType<typeof variantGenotypeMatrix>
>
