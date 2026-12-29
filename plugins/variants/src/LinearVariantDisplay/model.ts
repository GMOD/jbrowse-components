import {
  ConfigurationReference,
  getConf,
  setConf,
} from '@jbrowse/core/configuration'
import { BaseDisplay } from '@jbrowse/core/pluggableElementTypes/models'
import {
  canonicalizeViewRefName,
  fetchAdapterRecord,
  getDialogHost,
  getSession,
  SimpleFeature,
} from '@jbrowse/core/util'
import { createAdapterMetadataFetch } from '@jbrowse/core/util/adapterMetadata'
import { baseDisplayConfig } from '@jbrowse/core/util/baseDisplayConfig'
import { createAbortRotation } from '@jbrowse/core/util/createAbortRotation'
import { deepEqual } from '@jbrowse/core/util/deepEqual'
import {
  lowerBoundOf,
  predicatesOf,
  upperBoundOf,
  withLowerBound,
  withUpperBound,
} from '@jbrowse/core/util/fieldPredicate'
import {
  isCurrentRead,
  readFor,
} from '@jbrowse/core/util/installPrerequisiteFetch'
import { DEFAULT_CANONICAL_TRANSCRIPTS } from '@jbrowse/core/util/isoformRank'
import { writeJexlFilters } from '@jbrowse/core/util/jexlFilters'
import { runLazyAfterAttach } from '@jbrowse/core/util/lazyAfterAttach'
import ColorWritesMixin from '@jbrowse/display-kit/ColorWritesMixin'
import { ContextMenuMixin } from '@jbrowse/display-kit/ContextMenuMixin'
import FacetWritesMixin from '@jbrowse/display-kit/FacetWritesMixin'
import HeightModeMixin from '@jbrowse/display-kit/HeightModeMixin'
import LegendMixin from '@jbrowse/display-kit/LegendMixin'
import MultiRegionDisplayMixin from '@jbrowse/display-kit/MultiRegionDisplayMixin'
import StoredHoverMixin from '@jbrowse/display-kit/StoredHoverMixin'
import { autorunOnReadyView } from '@jbrowse/display-kit/displayAutoruns'
import { fetchRegionsBatched } from '@jbrowse/display-kit/fetchEachRegion'
import {
  inJunctionReadingView,
  onTrackAssembly,
} from '@jbrowse/display-kit/foundationView'
import { keyWindowsOf } from '@jbrowse/display-kit/keyWindows'
import { editPlotMenuItems } from '@jbrowse/display-kit/plotMenu'
import { rpcArgs } from '@jbrowse/display-kit/rpcArgs'
import { stableIdentityComputed } from '@jbrowse/display-kit/stableIdentityComputed'
import { addDisposer, types } from '@jbrowse/mobx-state-tree'
import {
  createFeatureDetailsOpener,
  FeatureGateMixin,
  FeatureHighlightModel,
  featureHighlightListActions,
} from '@jbrowse/plugin-features/band'
import { containingLgv } from '@jbrowse/plugin-linear-genome-view'
import { installUpload } from '@jbrowse/render-core/installUpload'
import { inkOfInstances, shiftInk } from '@jbrowse/render-core/marks'
import {
  RowHeightMixin,
  TreeSidebarMixin,
  regionCoversColumn,
  rowFieldValue,
} from '@jbrowse/tree-sidebar'

import {
  connectorsBandActions,
  connectorsBandViews,
} from '../shared/connectorsBandViews.ts'
import {
  HIDDEN_ROW,
  HAPLOTYPE_ROW_FIELDS,
  INTERNAL_SOURCE_KEYS,
  VARIANT_DISPLAY,
} from '../shared/constants.ts'
import { buildSampleIndex, decodeGenotype } from '../shared/genotypeCodec.ts'
import { spanningDeletionAllele } from '../shared/getPhasedColor.ts'
import {
  haplotypeNameCollisions,
  parseRowName,
  resolveSampleName,
} from '../shared/getSources.ts'
import { CellSolidColorDialog } from '../shared/lazyDialogs.ts'
import {
  rowGenotypeClass,
  sortGenotypeClasses,
  unnamedSiteField,
  withSiteGenotypes,
} from '../shared/siteGenotypes.ts'
import {
  sitesBySpan,
  sortSourcesAroundVariant,
} from './anchoredHaplotypeSort.ts'
import {
  cellHueInputViews,
  cellHueValuesReadViews,
  cellHueViews,
  cellKeyViews,
  regionCellColorViews,
  variantDataKeyViews,
} from './cellColorViews.ts'
import { cellGlyphs } from './components/cellGlyphs.ts'
import { withClickedSample } from './components/enrichFeatureFromClick.ts'
import { tooltipPlainText } from './components/getTooltipRows.ts'
import { VARIANT_MARKS } from './components/variantMarks.ts'
import {
  densityRung,
  recordDensityAlpha,
  sameRegionRecordAlpha,
} from './densityFade.ts'
import {
  keyedRecordViews,
  keyedVariantViews,
  otherAltHueViews,
} from './keyedVariants.ts'
import { loadedRegionIndexOverlapping } from './loadedRegionIndexOverlapping.ts'
import { VARIANT_MATRIX_MARKS } from './matrix/variantMatrixMarks.ts'
import {
  matrixColumnGeometryViews,
  matrixColumnViews,
  matrixConnectorLineViews,
  matrixLayoutViews,
} from './matrixLayoutViews.ts'
import { mapPayloadRegions } from './payloadRegions.ts'
import { placeVariantRows } from './placeVariantRows.ts'
import {
  installRecordsOpeningHeight,
  recordsBandActions,
  recordsColorScaleViews,
  recordColorViews,
  recordsKeyViews,
  recordsLayoutActions,
  recordsLayoutViews,
  recordsRenderViews,
  recordsSettingsViews,
  recordsTrackHeightViews,
  recordsTrackResizeActions,
} from './recordsBandViews.ts'
import { recordCountMeasurements } from './recordsDensityGate.ts'
import { recordsHighlightViews } from './recordsHighlightViews.ts'
import { variantRpcPropsViews } from './rpcPropsViews.ts'
import {
  variantContextMenuItems,
  variantTrackMenuItems,
} from './variantDisplayMenuItems.ts'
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
} from './variantRowViews.ts'
import { variantWalkColorViews } from './walkColors.ts'

import type { SimplifiedVariantFeature } from '../VariantRPC/analyzeVariants.ts'
import type { CellDataResult } from '../VariantRPC/executeVariantCellData.ts'
import type { VariantRowsField } from '../shared/constants.ts'
import type {
  RowSite,
  SiteGenotypes,
  SiteGenotypesRead,
} from '../shared/siteGenotypes.ts'
import type {
  ProcessedSource,
  Source,
  VariantContextMenuInfo,
  VariantFeatureInfo,
} from '../shared/types.ts'
import type { HoveredCell } from './components/VariantComponent.tsx'
import type { CellGlyphs } from './components/cellGlyphs.ts'
import type { VariantCellData } from './components/computeVariantCells.ts'
import type { VariantRenderingBackend } from './components/variantRenderingBackendTypes.ts'
import type { LinearVariantDisplayConfigModel } from './configSchema.ts'
import type { MatrixHoveredCell } from './matrix/VariantMatrixComponent.tsx'
import type { VariantMatrixRenderingBackend } from './matrix/variantMatrixRenderingBackendTypes.ts'
import type { Placed } from './placeVariantRows.ts'
import type { SequenceHoverPosition } from '@jbrowse/core/BaseFeatureWidget'
import type { RpcHandles } from '@jbrowse/core/rpc/RpcRegistry'
import type { MenuItem } from '@jbrowse/core/ui'
import type { ColorScale } from '@jbrowse/core/ui/colorScale'
import type { Feature, Region } from '@jbrowse/core/util'
import type { AdapterRead } from '@jbrowse/core/util/installPrerequisiteFetch'
import type { CanonicalTranscripts } from '@jbrowse/core/util/isoformRank'
import type { JunctionRecord, JunctionSource } from '@jbrowse/core/util/svAlt'
import type {
  HighlightRect,
  HighlightStyle,
} from '@jbrowse/display-kit/highlightHost'
import type { IndexedRegion } from '@jbrowse/display-kit/planRegionFetch'
import type { RegionHost } from '@jbrowse/display-kit/regionHost'
import type { ExportSvgDisplayOptions } from '@jbrowse/display-kit/types'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type {
  FeatureMenuHit,
  HitFeatureResult,
} from '@jbrowse/plugin-features/band'
import type { SvgSidebarProps } from '@jbrowse/tree-sidebar'

type VariantHoverFields = Record<string, unknown> & {
  genotype: string
  name: string
}

type PayloadFacts = Pick<
  CellDataResult,
  | 'samplePloidy'
  | 'hasPhasedOrHaploid'
  | 'hasPhaseSet'
  | 'hasConsequence'
  | 'hasSvType'
>

function payloadFactsOf(self: {
  cellData: CellDataResult | undefined
  payloadFacts: AdapterRead<PayloadFacts> | undefined
  adapterConfig: Record<string, unknown>
}) {
  return self.cellData ?? readFor(self, self.payloadFacts)
}

const NO_SITES: SiteGenotypes = {}

// Warned as the sample list lands rather than from a computed, which would
// warn per menu render.
function warnUnknownSampleFields(
  fields: (readonly [setting: string, field: string | undefined])[],
  sources: Source[],
) {
  for (const [setting, field] of fields) {
    if (field && sources.length && !sources.some(s => field in s)) {
      console.warn(
        `${setting} attribute "${field}" not found in sample metadata. ` +
          `Available attributes: ${[...new Set(sources.flatMap(Object.keys))].join(', ')}`,
      )
    }
  }
}

// A sample named as another's haplotype row, `X HP1` beside `X`, shares that
// row's name in phased mode
function warnHaplotypeNameCollisions(samples: readonly string[]) {
  const collisions = haplotypeNameCollisions(samples)
  if (collisions.length > 0) {
    console.warn(
      `Sample ${collisions.map(name => `"${name}"`).join(', ')} is also the name of another sample's haplotype row, so in phased mode the name is ambiguous: an order, label, color or focus naming it may mean that sample or the other sample's haplotype`,
    )
  }
}

// Columns fetch the visible regions only: they are laid out by feature index
// across the visible width, so a buffered feature would be crammed into the
// viewport. Genomic positions clip, and fetch the buffered regions.
function fetchRegionsForLayout(
  view: RegionHost,
  onTrack: (assemblyName: string) => boolean,
  layout: 'genomic' | 'columns',
): IndexedRegion[] {
  if (layout === 'columns') {
    return view.visibleBlocks
      .filter(vr => onTrack(vr.assemblyName))
      .map(vr => ({
        region: {
          refName: vr.refName,
          start: Math.floor(vr.start),
          end: Math.ceil(vr.end),
          assemblyName: vr.assemblyName,
          // carried so the worker can put the columns in screen order inside a
          // reversed region (orderByScreenPosition)
          reversed: vr.reversed,
        },
        displayedRegionIndex: vr.displayedRegionIndex,
      }))
  }
  return view.bufferedVisibleRegions.filter(b => onTrack(b.region.assemblyName))
}

/** The mark under the pointer, by the band it sits in. */
export type VariantHover =
  | { kind: 'cell'; cell: HoveredCell }
  | { kind: 'record'; record: HitFeatureResult }
  | { kind: 'matrixCell'; cell: MatrixHoveredCell }

/**
 * The GPU program each layout draws with, tagged so the one upload lifecycle
 * sends each payload to the backend that can draw it.
 */
export type VariantLayoutBackend =
  | (VariantRenderingBackend & { columns: false })
  | (VariantMatrixRenderingBackend & { columns: true })

/**
 * #stateModel LinearVariantDisplay
 * #displayFoundation MultiRegionDisplayMixin
 * #category display
 * The variant display: a VCF's records stacked as a feature track stacks
 * them, over one genotype row per sample, with the feature widget on a click
 * on a record or a cell. With no sample rows the records are the display.
 *
 * #example
 * `rows` and `filter` are
 * config (see the display's config schema), read at runtime through `getConf`
 * and written as session edits to the track's config — they are not plain MST
 * properties. Set them in a track's `displays` array to change the default:
 * ```js
 * displays: [
 *   {
 *     type: 'LinearVariantDisplay',
 *     displayId: 'my-cohort',
 *     rows: {
 *       field: 'haplotype',
 *       sort: ['NA12878', 'NA12891'],
 *       color: 'population',
 *     },
 *     filter: [{ field: 'minorAlleleFrequency', gte: 0.05 }],
 *   },
 * ]
 * ```
 *
 * `runClustering` is a transient declarative launch spec, the same idea as
 * `LinearGenomeView`'s `init`: set it to run the real "Cluster rows by genotype"
 * RPC once automatically (no dialog) as soon as sources are available, and it
 * clears itself afterwards so a saved session never re-triggers it.
 * ```js
 * displays: [
 *   {
 *     type: 'LinearVariantDisplay',
 *     runClustering: true,
 *   },
 * ]
 * ```
 *
 * ## How the rows are arranged
 *
 * The arrangement is config: `rows` holds the order, the labels, the colors
 * pinned on rows, the cluster tree with its provenance and the focus, each by
 * row name at the mode's granularity — a sample in allele-count mode, a
 * haplotype (`"<sample> HP<n>"`) in phased mode, where a sample name stands
 * for its haplotypes. A drag, the arrangement dialog, "Sort rows by genotype here" and
 * a clustering run write it; the rows are derived from it on every read:
 *
 * 1. `rows.filter` and then `rows.kept` narrow the adapter's samples
 *    (`adapterSamples`) to the set the fetch asks for (`sourcesBase`,
 *    `sampleFilter`),
 * 2. phased mode expands each sample to its haplotypes (`expandedRows`), and
 *    `rows.sort` orders them, `rows.labels` relabels them and each row has
 *    its resolved color (`arrangedRows`, the dialog's list), each from
 *    `TreeSidebarMixin` over this display's hooks,
 * 3. the same narrowing narrows those (`shownRows`, what a run
 *    clusters),
 * 4. `facet` stacks those in bands (`stackedRows`), each band's rows in their
 *    arranged order,
 * 5. the result is `drawnRows`, each row's resolved color its label bar.
 *
 * **`rows.color` wins over a color the row already has**, a `samplesTsv`
 * `color` column, else its walk's color in a graph track of the view
 * (`walkColors`): a channel bound to a variable beats a per-row constant, so
 * "Color by… → (none)" restores the row's color from that column. A color
 * the dialog pins on a row (`rows.colors`) wins over both.
 *
 * **The `facet` bands win over a tree**: a band draws the clade of the tree
 * whose leaves are exactly its rows in order, and a clustering run under bands
 * clusters each band apart and writes one forest. A whole-cohort tree under a
 * facet set afterwards draws where a band happens to be a clade, and the hint
 * counts the bands without one.
 */
export function stateModelFactory(
  configSchema: LinearVariantDisplayConfigModel,
) {
  return (
    types
      .compose(
        VARIANT_DISPLAY,
        BaseDisplay,
        HeightModeMixin(),
        types.compose(MultiRegionDisplayMixin(), FeatureGateMixin()),
        LegendMixin(),
        types.compose(ColorWritesMixin(), FacetWritesMixin()),
        RowHeightMixin(),
        StoredHoverMixin<VariantHoverFields>(),
        TreeSidebarMixin<ProcessedSource>(),
        ContextMenuMixin<VariantContextMenuInfo>(),
        types.model({
          type: types.literal(VARIANT_DISPLAY),
          configuration: ConfigurationReference(configSchema),
          /**
           * #property
           * The records a search hit, a right-click or the `highlight=`
           * param boxes on the records band, as on a feature track.
           */
          featureHighlights: types.stripDefault(
            types.array(FeatureHighlightModel),
            [],
          ),
        }),
      )
      .volatile(() => ({
        /**
         * #volatile
         * The adapter's sample list, stamped with the adapter config it
         * answers.
         */
        sampleListing: undefined as AdapterRead<Source[]> | undefined,
        /**
         * #volatile
         * What the samples table disagreed with the VCF's samples about, as
         * the sample list came back with it.
         */
        sampleWarnings: [] as string[],
        /**
         * #volatile
         * The genotypes read at `rows.sites`, stamped with the sites and the
         * adapter config they answer.
         */
        siteRead: undefined as
          | (AdapterRead<SiteGenotypesRead> & { sites: RowSite[] })
          | undefined,
        /**
         * #volatile
         * The fetched per-display data, replaced whole by each fetch.
         */
        cellData: undefined as CellDataResult | undefined,
        /**
         * #volatile
         * What the last payload that read genotypes reported, standing in
         * for `cellData` across the clear a settings change makes, so the
         * haplotype rows and the choices these gate stay put until the
         * refetch lands.
         */
        payloadFacts: undefined as AdapterRead<PayloadFacts> | undefined,
        /**
         * #volatile
         * The displayed regions the current `cellData` was fetched for. The
         * payload does not list them: a region with no variants gets no
         * `perRegionCellData` entry, and the columns payload is one entry
         * for every region.
         */
        cellDataRegionIndices: new Set<number>() as ReadonlySet<number>,
        /**
         * #volatile
         * The zoom the current `cellData` was fetched at, set in columns
         * alone. The columns are the features of exactly the span on
         * screen, so after a zoom inside the loaded span the held payload
         * still lays out features the view no longer shows. Undefined answers
         * at every zoom, as the position-drawn payload does.
         */
        cellDataBpPerPx: undefined as number | undefined,
        /**
         * #volatile
         * The mark under the pointer, in whichever band it sits: a genotype
         * cell, a record on the records band or a matrix cell. One slot, so
         * a hover in one band ends the last one's highlight.
         */
        hovered: undefined as VariantHover | undefined,
        /**
         * #volatile
         * The records-only height this display opened at
         * (`settleRecordsOpeningHeight`), held while no `height` is written.
         */
        openingHeight: undefined as number | undefined,
        /**
         * #volatile
         * The records band's height over rows at its opening
         * (`settleRecordsBandHeight`), held while no `records.height` is
         * written.
         */
        openingRecordsHeight: undefined as number | undefined,
        /**
         * #volatile
         * Whether a records-only track still holds the height genotype rows
         * open at, from before its samples were listed: until its records
         * land or a banner says why they will not, so it shrinks once.
         */
        holdsRowsHeight: true,
        /**
         * #volatile
         * Keeps the too-large banner's height until the first records size the
         * track, so a zoom in moves it once.
         */
        holdsBannerHeight: false,
      }))
      .volatile(self => ({
        /**
         * #volatile
         * The record read a split view launch waits on, apart from
         * `clickRotation` so that opening a details panel meanwhile leaves
         * the launch running.
         */
        launchRotation: createAbortRotation(self, {
          statusWindow: self.statusWindow,
        }),
      }))
      .actions(self => {
        const { clearHoveredFeature: superClearHoveredFeature } = self
        return {
          /**
           * #action
           */
          setHovered(hovered?: VariantHover) {
            self.hovered = hovered
          },
          /**
           * #action
           * `StoredHoverMixin`'s clears the tooltip; the highlight boxes go
           * with it.
           */
          clearHoveredFeature() {
            superClearHoveredFeature()
            self.hovered = undefined
          },
        }
      })
      .views(self => variantRowConfigViews(self))
      .views(self => ({
        /**
         * #getter
         * Whether the attached backend draws columns, so the upload sends it
         * the payload it can draw across the swap a layout change makes.
         */
        get backendDrawsColumns() {
          const backend = self.currentRenderingBackend
          return (
            typeof backend === 'object' &&
            backend !== null &&
            'columns' in backend &&
            backend.columns === true
          )
        },
        /**
         * #getter
         * The genotype cell under the pointer.
         */
        get hoveredCell() {
          return self.hovered?.kind === 'cell' ? self.hovered.cell : undefined
        },
        /**
         * #getter
         * The record under the pointer on the records band, plugin-features's
         * hit result, so `hoverInk` lights the box the band painted.
         */
        get hoveredRecord() {
          return self.hovered?.kind === 'record'
            ? self.hovered.record
            : undefined
        },
        /**
         * #getter
         * The matrix cell under the pointer, in the equal-width column layout.
         */
        get hoveredMatrixCell() {
          return self.hovered?.kind === 'matrixCell'
            ? self.hovered.cell
            : undefined
        },
        /**
         * #getter
         * The genotypes at each of `rows.sites`, by its `field` and sample,
         * undefined until every site is read.
         */
        get siteGenotypes(): SiteGenotypes | undefined {
          const { rowSites, siteRead } = self
          return rowSites.length === 0
            ? NO_SITES
            : isCurrentRead(self, siteRead) &&
                deepEqual(siteRead.sites, rowSites)
              ? siteRead.value.genotypes
              : undefined
        },
        /**
         * #getter
         * The samples the adapter lists, each with its genotype at every one
         * of `rows.sites`, undefined until the current adapter config's list
         * and those genotypes land, so no `rows.filter` tests an attribute
         * still loading.
         */
        get adapterSamples(): Source[] | undefined {
          const samples = readFor(self, self.sampleListing)
          const sites = this.siteGenotypes
          return samples && sites && withSiteGenotypes(samples, sites)
        },
      }))
      .views(self => {
        let held:
          | {
              cellData: CellDataResult
              info: Map<string, VariantFeatureInfo>
              positional: Map<string, SimplifiedVariantFeature>
              sampleIndex: Map<string, number>
            }
          | undefined
        // keyed on the payload rather than a computed: pointer handlers read
        // these untracked, where a computed would rebuild per call
        function recordsOf(cellData: CellDataResult) {
          if (held?.cellData !== cellData) {
            const info = new Map<string, VariantFeatureInfo>()
            for (const data of Object.values(cellData.perRegionCellData)) {
              for (const record of data.featureInfo) {
                info.set(record.featureId, record)
              }
            }
            held = {
              cellData,
              info,
              positional: new Map(
                cellData.simplifiedFeatures.map(f => [f.id, f]),
              ),
              sampleIndex: buildSampleIndex(cellData.sampleNames),
            }
          }
          return held
        }
        return {
          /**
           * #method
           * The payload's record behind a cell.
           */
          featureInfoById(featureId: string) {
            return self.cellData
              ? recordsOf(self.cellData).info.get(featureId)
              : undefined
          },
          /**
           * #method
           * The record a click on the rows or the matrix resolved to,
           * positional fields only: its genotypes are in the cell payload.
           */
          featureById(featureId: string): Feature | undefined {
            const hit = self.cellData
              ? recordsOf(self.cellData).positional.get(featureId)
              : undefined
            return hit && new SimpleFeature(hit)
          },
          /**
           * #getter
           * sampleName -> column of each feature's interned `genotypeCodes`,
           * for the tooltips (genotypeCodec.ts).
           */
          get genotypeSampleIndex() {
            return self.cellData
              ? recordsOf(self.cellData).sampleIndex
              : undefined
          },
        }
      })
      .views(self => ({
        get view() {
          return containingLgv(self)
        },
        /**
         * #method
         * Whether the held payload was fetched for this region: a batched fetch
         * replaces the whole payload, so a region an earlier batch loaded keeps
         * its `loadedRegions` entry with nothing behind it. In columns, also
         * whether it was fetched at the zoom on screen.
         */
        regionHasData(displayedRegionIndex: number): boolean {
          const fetchedAt = self.cellDataBpPerPx
          return (
            self.cellDataRegionIndices.has(displayedRegionIndex) &&
            (fetchedAt === undefined || fetchedAt === self.host.bpPerPx)
          )
        },
        /**
         * #getter
         * Whether any called genotype is phased or haploid (no `/`), which
         * gates the per-haplotype rows; a pangenome callset writes bare `0`/`1`
         * with no `|` anywhere.
         */
        get hasPhasedOrHaploid() {
          return payloadFactsOf(self)?.hasPhasedOrHaploid ?? false
        },
        /**
         * #getter
         * Whether any visible variant has a SnpEff/VEP annotation, gating
         * the "Color by→Consequence impact" menu option.
         */
        get hasConsequence() {
          return payloadFactsOf(self)?.hasConsequence ?? false
        },
        /**
         * #getter
         * Whether any visible variant is a structural variant, gating the "Color
         * by...→SV type" menu option.
         */
        get hasSvType() {
          return payloadFactsOf(self)?.hasSvType ?? false
        },
        /**
         * #getter
         * Whether any visible variant declares a phase set (PS in FORMAT),
         * gating the "Color by→Phase set" menu option.
         */
        get hasPhaseSet() {
          return payloadFactsOf(self)?.hasPhaseSet ?? false
        },
      }))
      .views(self => {
        const ploidy = stableIdentityComputed(
          () => payloadFactsOf(self)?.samplePloidy,
        )
        return {
          /**
           * #getter
           * Each sample's ploidy as the payload on screen reports it, or
           * across a refetch the last one that read genotypes, the same
           * object while a region arrival reports the same ploidies, so the
           * phased rows are expanded again only when one changes.
           */
          get samplePloidy(): Readonly<Record<string, number>> | undefined {
            return ploidy.get()
          },
        }
      })
      .views(self => variantGenotypesShowViews(self))
      .views(self => variantColorSettingViews(self))
      .views(self => ({
        /**
         * #getter
         * Whether `genotypesShowDefault` is the answer rather than a guess
         * made before the samples loaded, and the track entry the display
         * came from leaves `genotypes.show` unset. Only then is a value equal
         * to the default the same state as unset.
         */
        get genotypesShowClearable(): boolean {
          const { genotypes } = baseDisplayConfig(self)
          return (
            self.adapterSamples !== undefined &&
            (!(
              typeof genotypes === 'object' &&
              genotypes !== null &&
              'show' in genotypes
            ) ||
              genotypes.show === undefined)
          )
        },
        /**
         * #getter
         */
        get showRowSeparators(): boolean {
          return getConf(self, ['rows', 'axis', 'grid'])
        },
        /**
         * #getter
         * Whether a hover draws the tooltip table. The crosshairs, the
         * hovered-cell highlight and `hoveredFeature` keep working with it off.
         */
        get showTooltips(): boolean {
          return getConf(self, ['tooltip', 'show'])
        },

        /**
         * #getter
         * What the samples table disagreed with the VCF's samples about,
         * `rowNotices`, and each `filter` field no loaded variant carries,
         * pointing at `rows.filter` where it is a row attribute.
         */
        get liveNotices(): string[] {
          return [
            ...(self.adapterSamples ? self.sampleWarnings : []),
            ...(self.rowSites.length > 0 && self.siteGenotypes
              ? (self.siteRead?.value.warnings ?? [])
              : []),
            ...self.rowNotices,
            ...(self.cellData?.unreadFilterFields ?? []).map(field =>
              self.unreadFilterFieldNotice(field, 'variant'),
            ),
          ]
        },
        /**
         * #getter
         * The noun the feature menu rows name a record by: "Zoom to
         * variant".
         */
        get featureNoun() {
          return 'variant'
        },
        /**
         * #getter
         * "Save track data" off a file with no export of its own (BEDPE,
         * STAR-Fusion) writes every fetched record: the filter runs in the
         * worker beside the genotype analysis, which the export does not
         * fetch, so the dialog says it is not applied where one is set.
         */
        get exportUnfiltered() {
          return predicatesOf(self.configuration.filter).length > 0
        },
        /**
         * #getter
         * The sequence dialog's isoform tags; a record has no isoforms, so
         * the defaults.
         */
        get canonicalTranscripts(): CanonicalTranscripts {
          return DEFAULT_CANONICAL_TRANSCRIPTS
        },
        /**
         * #method
         * The right-clicked record as the hit plugin-features's feature menu
         * rows act on, in the displayed region the hit was drawn in, else the
         * first loaded one it overlaps.
         */
        recordMenuHit(
          feature: Feature,
          drawnIn?: number,
        ): FeatureMenuHit | undefined {
          const start: number = feature.get('start')
          const displayedRegionIndex =
            drawnIn !== undefined
              ? drawnIn
              : loadedRegionIndexOverlapping(
                  self.loadedRegions,
                  canonicalizeViewRefName(self, feature.get('refName')),
                  start,
                  feature.get('end'),
                )
          return displayedRegionIndex === undefined
            ? undefined
            : {
                item: {
                  featureId: feature.id(),
                  startBp: start,
                  endBp: feature.get('end'),
                  name: feature.get('name'),
                  type: feature.get('type'),
                },
                displayedRegionIndex,
              }
        },
      }))
      .views(self => ({
        /**
         * #getter
         * Whether the track opens at the least height and grows to its
         * records: in a view that draws junctions across stacked panels, where
         * a taller guess moves every panel under it once the records land.
         */
        get opensCompact(): boolean {
          return inJunctionReadingView(self)
        },
        /**
         * #getter
         * Whether nothing read yet says the file has samples, so no genotype
         * grid, chip or key draws in the room held for them.
         */
        get samplesUnread(): boolean {
          return self.sampleListing === undefined && self.cellData === undefined
        },
      }))
      .views(self => variantGenotypeRowViews(self))
      .views(self => variantDrawnRowViews(self))
      .views(self =>
        connectorsBandViews(self, {
          trackHeight: () => self.fitTargetHeight,
          active: () =>
            !self.atGenomicPositions && getConf(self, ['connectors', 'show']),
        }),
      )
      .actions(self =>
        connectorsBandActions(self, {
          trackHeight: () => self.fitTargetHeight,
        }),
      )
      .views(recordsKeyViews)
      .views(recordsSettingsViews)
      .actions(self => {
        const fetchMetadata = createAdapterMetadataFetch(self)
        const openDetails = createFeatureDetailsOpener(self)
        async function fullRecordOf(feature: Feature, handles: RpcHandles) {
          const full = await fetchAdapterRecord(self, feature, handles)
          return full ? withClickedSample(full, feature) : feature
        }
        return {
          /**
           * #action
           * Write the `filter` list's expressions, its other entries kept;
           * undefined returns them to what the track's config declares.
           */
          setFilter(filters?: string[]) {
            writeJexlFilters(self, filters)
          },
          /**
           * #action
           * The adapter's header metadata, fetched once per adapter config.
           */
          fetchAdapterMetadata() {
            return fetchMetadata()
          },
          /**
           * #action
           * The clicked record as the adapter holds it, INFO and every sample
           * included, as LinearBasicDisplay's `fetchFullFeature` reads it: the
           * cell payload carries positions and genotype codes, no INFO. The
           * clicked cell's sample card rides along; the click's own record
           * where the adapter finds none.
           */
          fetchFullRecord(feature: Feature) {
            return self.launchRotation.run(handles =>
              fullRecordOf(feature, handles),
            )
          },
          /**
           * #action
           */
          selectFeature(feature: Feature) {
            void openDetails(handles => fullRecordOf(feature, handles))
          },
          /**
           * #action
           */
          clearSelection() {
            self.clickRotation.cancel()
            getSession(self).clearSelection()
          },
          /**
           * #action
           * A drawn record as the adapter holds it, INFO and every sample
           * included, as LinearBasicDisplay's `fetchFullFeature` answers its
           * feature menu's copy and sequence rows.
           */
          async fetchFullFeature(
            featureId: string,
            _displayedRegionIndex: number,
            opts: { signal?: AbortSignal } = {},
          ) {
            const feature = self.featureById(featureId)
            return feature ? fetchAdapterRecord(self, feature, opts) : undefined
          },
          /**
           * #action
           * Where the sequence dialog's pointer is, which a feature track
           * boxes on its glyph. A record's sequence is its REF span, so
           * nothing here draws it.
           */
          setSequenceHoverPosition(_pos: SequenceHoverPosition | undefined) {},
          /**
           * #action
           */
          setSources(
            sources: Source[],
            adapterConfig = self.adapterConfig,
            warnings: string[] = [],
          ) {
            if (!deepEqual(warnings, self.sampleWarnings)) {
              self.sampleWarnings = warnings
            }
            const held = self.sampleListing?.value
            if (held !== undefined && deepEqual(sources, held)) {
              self.sampleListing = { adapterConfig, value: held }
              return
            }
            // An order none of whose names is a current row is a previous
            // dataset's. A partial overlap is the same cohort with samples
            // added or removed, and keeps the reader's order.
            const names = new Set(sources.map(resolveSampleName))
            const domain = self.rowSort
            const arrangementIsStale =
              self.rowArrangementIsCustom &&
              domain.length > 0 &&
              !domain.some(name => parseRowName(name, names))
            self.sampleListing = { adapterConfig, value: sources }
            if (arrangementIsStale) {
              self.resetRowArrangement()
            }
            warnHaplotypeNameCollisions([...names])
            warnUnknownSampleFields(
              [
                ['rows.color', self.rowColorField] as const,
                ['facet', self.facet?.field] as const,
              ].filter(([, f]) => !self.rowSites.some(s => s.field === f)),
              sources,
            )
          },
          /**
           * #action
           * The genotypes read at `sites`, with the notices about the ones no
           * record answers.
           */
          setSiteGenotypes(
            value: SiteGenotypesRead,
            sites: RowSite[],
            adapterConfig: Record<string, unknown>,
          ) {
            self.siteRead = { adapterConfig, value, sites }
          },
          /**
           * #action
           */
          setMinMinorAlleleFrequency(arg: number) {
            setConf(
              self.configuration,
              'filter',
              withLowerBound(
                predicatesOf(self.configuration.filter),
                'minorAlleleFrequency',
                arg > 0 ? arg : undefined,
              ),
            )
          },
          /**
           * #action
           */
          setMaxMissingness(arg: number) {
            setConf(
              self.configuration,
              'filter',
              withUpperBound(
                predicatesOf(self.configuration.filter),
                'missingness',
                arg < 1 ? arg : undefined,
              ),
            )
          },
          /**
           * #action
           */
          setShowReference(arg: boolean) {
            setConf(self, ['genotypes', 'reference', 'show'], arg)
          },
          /**
           * #action
           */
          setShowRowSeparators(arg: boolean) {
            setConf(self, ['rows', 'axis', 'grid'], arg)
          },
          /**
           * #action
           */
          setShowTooltips(arg: boolean) {
            setConf(self, ['tooltip', 'show'], arg)
          },
          /**
           * #action
           * the picker Color by's Solid color... opens
           */
          openSolidColorDialog() {
            getDialogHost(self).queueDialog(handleClose => [
              CellSolidColorDialog,
              { model: self, handleClose },
            ])
          },
          /**
           * #action
           */
          setVariantLayout(arg: 'genomic' | 'columns') {
            setConf(self, 'variantLayout', arg)
            // the other layout mounts a backend of its own; a failure of this
            // one's must not keep the banner up in its place
            self.setRenderError(undefined)
          },
          /**
           * #action
           * Draw the genotype rows, or the records alone. In columns this
           * swaps the backend as `setVariantLayout` does, so it clears the
           * render error the same way. A value the slot resolves to unset is
           * cleared rather than written, since a written `false` keeps the
           * band's look over rows (ADR-254). That holds only once the samples
           * are known and the track entry the display came from sets no
           * `genotypes.show`: a value the entry sets is written, so returning
           * to it leaves no delta against it.
           */
          setShowGenotypes(arg: boolean) {
            setConf(
              self,
              ['genotypes', 'show'],
              self.genotypesShowClearable && arg === self.genotypesShowDefault
                ? undefined
                : arg,
            )
            self.setRenderError(undefined)
          },
          /**
           * #action
           * The records band repainted its own canvas, the one a ring
           * samples: counted as a paint so the ring takes the new picture,
           * which the rows' backend never repaints for. `canvasDrawn` stays
           * that backend's answer.
           */
          markRecordsBandPainted() {
            self.paintCount += 1
          },
        }
      })
      .actions(recordsBandActions)
      .views(self => variantFetchViews(self))
      .actions(self => ({
        /**
         * #action
         * Store a payload and the regions it covers. One payload serves every
         * region of a fetch and replaces the last one whole, so this is also
         * where the previous batch's regions stop having data behind them, and
         * where a hover indexing the old payload's cells goes.
         */
        setCellData(
          data: CellDataResult | undefined,
          displayedRegionIndices: Iterable<number> = [],
          bpPerPx?: number,
        ) {
          self.cellData = data
          if (data && self.sampleFilter?.length !== 0) {
            self.payloadFacts = {
              adapterConfig: self.adapterConfig,
              value: {
                samplePloidy: data.samplePloidy,
                hasPhasedOrHaploid: data.hasPhasedOrHaploid,
                hasPhaseSet: data.hasPhaseSet,
                hasConsequence: data.hasConsequence,
                hasSvType: data.hasSvType,
              },
            }
          }
          self.cellDataRegionIndices = new Set(displayedRegionIndices)
          self.cellDataBpPerPx = bpPerPx
          self.clearHoveredFeature()
        },
      }))
      .views(self => ({
        /**
         * #getter
         * The floor the filter puts on `minorAlleleFrequency`, 0 for none: the
         * slider's value
         */
        get minMinorAlleleFrequency(): number {
          return lowerBoundOf(self.siteFilter, 'minorAlleleFrequency') ?? 0
        },

        /**
         * #getter
         * The ceiling the filter puts on `missingness`, 1 for none: the
         * slider's value
         */
        get maxMissingness(): number {
          return upperBoundOf(self.siteFilter, 'missingness') ?? 1
        },

        /**
         * #getter
         * `TreeSidebarMixin`'s hook: a haplotype row's `sampleName`, `HP` and `sole`,
         * which the arrangement dialog lists as no column.
         */
        get internalRowFields(): readonly string[] {
          return HAPLOTYPE_ROW_FIELDS
        },
        /**
         * #getter
         * `TreeSidebarMixin`'s hook: the samplesTsv attributes, the ones
         * "Color by" and "Group by" offer — every sample key except internal
         * ones.
         */
        get rowColorFields(): readonly string[] {
          const keys = new Set<string>()
          for (const source of self.adapterSamples ?? []) {
            for (const key in source) {
              if (!INTERNAL_SOURCE_KEYS.has(key)) {
                keys.add(key)
              }
            }
          }
          return [...keys]
        },
        /**
         * #getter
         * `TreeSidebarMixin`'s hook: a tree clustered per haplotype hides in
         * sample mode, and says so.
         */
        get finerTreeHint(): { text: string; title: string } {
          return {
            text: 'Tree hidden — clustered per haplotype',
            title:
              'The tree was clustered on haplotype rows. Show rows per haplotype to draw it, or re-run clustering per sample. Click to dismiss.',
          }
        },
      }))
      .views(self => variantWalkColorViews(self))
      .views(self => variantRowHookViews(self))
      .views(self => ({
        /**
         * #getter
         * Whether the rows are at the granularity they draw, which clustering
         * and the arrangement dialog need: phased mode draws haplotypes, which
         * needs the `samplePloidy` a fetch brings, from the payload on
         * screen rather than one held across a refetch.
         */
        get clusteringReady() {
          return (
            !!self.adapterSamples &&
            (self.rowsField !== 'haplotype' ||
              (!!self.cellData && !!self.samplePloidy))
          )
        },
        /**
         * #getter
         * Whether the declarative `runClustering: true` path may fire: the fetched
         * inputs have landed and two or more rows are on screen.
         */
        get autoClusterReady() {
          return this.clusteringReady && self.shownRows.length > 1
        },
      }))
      .views(self => cellHueInputViews(self))
      .views(self => cellHueValuesReadViews(self))
      .views(self => cellHueViews(self))
      .views(variantRpcPropsViews)
      .views(self => {
        const keyWindows = stableIdentityComputed(() =>
          self.view.initialized
            ? keyWindowsOf(self.view.settledDynamicBlocks)
            : [],
        )
        return {
          /**
           * #getter
           * The bp each displayed region shows once a pan settles, which the
           * key lists what is present in. Compared by value, so a pan that
           * settles where it was rebuilds no key.
           */
          get keyWindows() {
            return keyWindows.get()
          },
        }
      })
      .views(self => keyedVariantViews(self))
      .views(self => otherAltHueViews(self))
      .views(self => recordColorViews(self))
      .views(recordsRenderViews)
      .views(
        self =>
          ({
            /**
             * #getter
             * The records shown that name another end, less those in a
             * hidden section: what the breakpoint split view draws its
             * junctions from (`JunctionSource`).
             */
            get junctionRecords(): readonly JunctionRecord[] {
              const hidden = self.recordsHiddenGroupIds
              const junctions = self.cellData?.junctions ?? []
              return hidden
                ? junctions.filter(j => !hidden.has(j.id))
                : junctions
            },
          }) satisfies JunctionSource,
      )
      .views(self => {
        // the last placement handed out, so a change that moves no row (a
        // relabel, a tint) returns the same array and re-places nothing
        let lastRowRemap: Uint32Array | undefined
        return {
          /**
           * #getter
           * Row name -> source, for the hover tooltip. A Map because row names
           * come from the file, and on a plain object a sample called
           * `constructor` resolves to something inherited rather than to a miss.
           */
          get sourceMap() {
            return new Map(self.drawnRows.map(source => [source.name, source]))
          },
          /**
           * #getter
           * Worker row -> screen row. The cells arrive numbered against the
           * worker's `rowNames`, so rebuilding this is all a reorder costs, and
           * a change that moves no row hands back the previous array. A worker
           * row the display isn't drawing maps to `HIDDEN_ROW`, which every
           * painter's Y-cull puts below the canvas. Undefined until data lands:
           * never fall back to identity: the worker's order is not the screen order.
           */
          get rowRemap(): Uint32Array | undefined {
            const rowNames = self.cellData?.rowNames
            if (!rowNames) {
              return undefined
            }
            const drawnRows = self.drawnRows
            const screenRowByName = new Map<string, number>()
            for (let i = 0; i < drawnRows.length; i++) {
              screenRowByName.set(drawnRows[i]!.name, i)
            }
            const out = new Uint32Array(rowNames.length)
            for (let i = 0; i < rowNames.length; i++) {
              out[i] = screenRowByName.get(rowNames[i]!) ?? HIDDEN_ROW
            }
            const last = lastRowRemap
            if (
              last?.length === out.length &&
              out.every((row, i) => row === last[i])
            ) {
              return last
            }
            lastRowRemap = out
            return out
          },
          /**
           * #getter
           */
          get svgSidebar(): SvgSidebarProps {
            return self.rowSidebarProps
          },
        }
      })
      .views(self => variantRowsHeightViews(self))
      .views(recordsLayoutViews)
      .views(self => keyedRecordViews(self))
      .views(self => cellKeyViews(self))
      .views(recordsColorScaleViews)
      .views(self => variantHeightViews(self))
      .views(recordsTrackHeightViews)
      .actions(recordsLayoutActions)
      .actions(recordsTrackResizeActions)
      .views(recordsHighlightViews)
      .actions(featureHighlightListActions)
      .views(self => {
        // keyed on the remap rather than a computed: pointer handlers read
        // it untracked, where a computed would rebuild per call
        let held:
          | { remap: Uint32Array; rows: number; unmap: Int32Array }
          | undefined
        function unmapOf(remap: Uint32Array, rows: number) {
          let unmap =
            held?.remap === remap && held.rows === rows ? held.unmap : undefined
          if (!unmap) {
            unmap = new Int32Array(rows).fill(-1)
            for (let workerRow = 0; workerRow < remap.length; workerRow++) {
              const screenRow = remap[workerRow]!
              if (screenRow < rows) {
                unmap[screenRow] = workerRow
              }
            }
            held = { remap, rows, unmap }
          }
          return unmap
        }
        return {
          /**
           * #getter
           * Screen row -> worker row, `-1` for a screen row the data has no cells
           * for. The cell arrays stay in the worker's numbering, which
           * `findCellIndex` binary-searches, so the hit test converts its row.
           */
          get rowUnmap(): Int32Array | undefined {
            const remap = self.rowRemap
            return remap ? unmapOf(remap, self.drawnRows.length) : undefined
          },
          /**
           * #method
           * A hit as the tooltip table reads it: the record's fields, and the
           * hit row's sample metadata beside them.
           */
          tooltipSourceOf(hit: VariantHoverFields) {
            return { ...hit, sample: self.sourceMap.get(hit.name) }
          },
          /**
           * #method
           * The tooltip a hit shows, as plain text, for "Copy tooltip text";
           * undefined with `tooltip.show` off.
           */
          tooltipTextOf(hit: VariantHoverFields) {
            return self.showTooltips
              ? tooltipPlainText(this.tooltipSourceOf(hit))
              : undefined
          },
          /**
           * #getter
           * The hovered thing as the tooltip table reads it. Undefined with
           * `tooltip.show` off.
           */
          get hoveredTooltipSource() {
            const { hoveredFeature } = self
            return hoveredFeature && self.showTooltips
              ? this.tooltipSourceOf(hoveredFeature)
              : undefined
          },
        }
      })
      .actions(self => ({
        /**
         * #action
         * Order the rows by their genotype at one variant, then at the other
         * records spanning its reference interval (a site split one record
         * per ALT), then by how far each row agrees with its neighbours to
         * either side. Sorts `arrangedRows`, so the order written names
         * every row.
         */
        sortByGenotype(featureId: string) {
          const { cellData } = self
          const sources = self.arrangedRows
          // fewer than two rows has nothing to order, and `setRowOrder` would
          // drop the cluster tree
          let sorted: ProcessedSource[] | undefined
          if (cellData && sources.length > 1) {
            sorted = sortSourcesAroundVariant({
              sources,
              sampleNames: cellData.sampleNames,
              genotypeDict: cellData.genotypeDict,
              sites: sitesBySpan(cellData.simplifiedFeatures),
              genotypeCodesOf: featureId =>
                self.featureInfoById(featureId)?.genotypeCodes,
              altOf: featureId => self.featureInfoById(featureId)?.alt,
              anchorFeatureId: featureId,
              phased: self.rowsField === 'haplotype',
            })
            if (sorted) {
              self.setRowOrder(self.withHiddenInClades(sorted))
            }
          }
          return sorted !== undefined
        },
        /**
         * #action
         * Band the rows by their genotype at one record: adds the record to
         * `rows.sites` and facets by it, the most alt alleles first. The
         * genotypes come off the payload on screen, so nothing is fetched.
         * Returns whether the record is loaded.
         */
        groupRowsByGenotype(featureId: string) {
          const { cellData, rowSites, sampleListing } = self
          const info = self.featureInfoById(featureId)
          const feature = self.featureById(featureId)
          if (!cellData || !sampleListing || !info || !feature) {
            return false
          }
          const refName = canonicalizeViewRefName(self, feature.get('refName'))
          const locus = `${refName}:${feature.get('start') + 1}`
          const taken = rowSites.find(s => s.field === info.name)
          const named =
            info.name !== '' &&
            !INTERNAL_SOURCE_KEYS.has(info.name) &&
            (taken === undefined || taken.locus === locus)
          const site: RowSite = {
            field: named
              ? info.name
              : unnamedSiteField(locus, info.ref, info.alt),
            locus,
            ref: info.ref,
            alt: info.alt.join(','),
          }
          const sites = [...rowSites.filter(s => s.field !== site.field), site]
          const genotypes = Object.fromEntries(
            cellData.sampleNames.flatMap((name, i) => {
              const code = info.genotypeCodes[i]!
              return code === 0
                ? []
                : [[name, cellData.genotypeDict[code - 1]!]]
            }),
          )
          const held = self.siteGenotypes
          if (held) {
            self.setSiteGenotypes(
              {
                genotypes: {
                  ...held,
                  [site.field]: {
                    genotypes,
                    spanning: spanningDeletionAllele(info.alt),
                  },
                },
                warnings: self.siteRead?.value.warnings ?? [],
              },
              sites,
              sampleListing.adapterConfig,
            )
          }
          setConf(
            self,
            ['rows', 'sites'],
            sites.map(({ ref, alt, ...rest }) => ({
              ...rest,
              ...(ref ? { ref } : {}),
              ...(alt ? { alt } : {}),
            })),
          )
          self.facetByField(site.field)
          self.setFacetSort(
            sortGenotypeClasses(
              self.expandedRows.flatMap(row => {
                const value = rowFieldValue(row, site.field)
                return value ? [value] : []
              }),
            ),
          )
          return true
        },
      }))
      .actions(self => ({
        /**
         * #action
         * `sortByGenotype` at a genomic column, the declarative `sortRowsBy`
         * entry point. Anchors on the shortest record covering the column,
         * the later of two as short in screen order. Returns whether it
         * sorted, so `sortRowsBy` stays set for the fetch that brings a
         * record to the column. Declines on a loaded region the held payload
         * has nothing for (`regionHasData`), which the shared gate cannot
         * tell. `refName` arrives canonical; a record's is whatever the file
         * spelled.
         */
        sortRowsByGenotypeAt(refName: string, pos: number) {
          const features = self.cellData?.simplifiedFeatures
          const covered = [...self.loadedRegions.entries()].some(
            ([index, region]) =>
              regionCoversColumn(region, refName, pos) &&
              self.regionHasData(index),
          )
          let hit: { id: string; length: number } | undefined
          if (features && covered) {
            for (const { id, data } of features) {
              const { start, end } = data
              if (
                typeof start === 'number' &&
                typeof end === 'number' &&
                start <= pos &&
                pos < end &&
                end - start <= (hit?.length ?? Infinity) &&
                canonicalizeViewRefName(self, String(data.refName)) === refName
              ) {
                hit = { id, length: end - start }
              }
            }
          }
          return hit ? self.sortByGenotype(hit.id) : false
        },
      }))
      .views(self => ({
        /**
         * #method
         * The genotype each named row draws at a locus, as
         * `groupRowsByGenotype` classes them (`0/1`, `no call`), one entry
         * per row and record: the records starting at `start`, or where none
         * does every one covering the span. A screenshot callout checks its
         * claim against it.
         */
        rowGenotypesAt(
          rowNames: readonly string[],
          { refName, start, end }: Omit<Region, 'assemblyName'>,
        ) {
          const { cellData, genotypeSampleIndex } = self
          const canonical = canonicalizeViewRefName(self, refName)
          const covering = (cellData?.simplifiedFeatures ?? []).filter(
            ({ data }) =>
              Number(data.start) < Math.max(end, start + 1) &&
              Number(data.end) > start &&
              canonicalizeViewRefName(self, String(data.refName)) === canonical,
          )
          const starting = covering.filter(({ data }) => data.start === start)
          const named = new Set(rowNames)
          const rows = self.drawnRows.filter(row => named.has(row.name))
          return (starting.length ? starting : covering).flatMap(({ id }) => {
            const info = self.featureInfoById(id)
            return info && cellData && genotypeSampleIndex
              ? rows.map(row => ({
                  row: row.name,
                  record: info.name || id,
                  genotype: rowGenotypeClass(
                    decodeGenotype(
                      cellData.genotypeDict,
                      genotypeSampleIndex,
                      info.genotypeCodes,
                      row.sampleName,
                    ) ?? '.',
                    row.HP,
                    spanningDeletionAllele(info.alt),
                  ),
                }))
              : []
          })
        },
      }))
      .views(self => matrixLayoutViews(self))
      .views(self => matrixColumnGeometryViews(self))
      .views(self => matrixColumnViews(self))
      .views(self => matrixConnectorLineViews(self))
      .views(self => ({
        // Resolved geometry, never undefined. "The view isn't measured yet" is
        // the mixin-wide `canRender` gate, and "no payload" falls out of an
        // empty cell map — neither is a nullable state.
        get renderState() {
          return {
            canvasWidth: self.atGenomicPositions
              ? self.canvasWidthPx
              : self.matrixWidth,
            canvasHeight: self.availableHeight,
            rowHeight: self.effectiveRowHeight,
            scrollTop: self.scrollTop,
          }
        },
      }))
      .actions(self => ({
        /**
         * #action
         * What one row is, `rows.field`. A haplotype row is named by its
         * sample name, so the arrangement is kept across the switch either
         * way and a read interprets it at the field in force.
         */
        setRowsField(field: VariantRowsField) {
          setConf(self, ['rows', 'field'], field)
        },
      }))
      .views(self => {
        const { trackMenuItems: superTrackMenuItems } = self
        return {
          /**
           * #method
           */
          trackMenuItems(): MenuItem[] {
            return [
              ...superTrackMenuItems(),
              ...variantTrackMenuItems(self as LinearVariantDisplayModel),
              ...editPlotMenuItems(self),
            ]
          },
          /**
           * #method
           * Items for the right-click menu, built from the record in
           * `contextMenuInfo`.
           */
          contextMenuItems(): MenuItem[] {
            return variantContextMenuItems(self as LinearVariantDisplayModel)
          },
        }
      })
      .views(self => ({
        /**
         * #getter
         * Opt into RegionTooLargeMixin's byte gate.
         */
        get gateEnabled() {
          return true
        },
        /**
         * #getter
         * Genotype rows fill the track, so an overlapping track label would
         * sit on top of a sample's genotypes. With none the records band is
         * the track and takes the offset as a feature track does, while its
         * sections' chips sit where the label would.
         */
        get prefersOffset() {
          return self.drawsGenotypeRows || self.recordsFacet !== undefined
        },
        /**
         * #getter
         * `fetchNeeded` declines until `sourcesBase` lands, so the retry
         * contract is judged on the run that follows
         * (`FetchMixin.awaitingPrerequisite`).
         */
        get awaitingPrerequisite(): boolean {
          return !self.sourcesBase
        },
      }))
      .actions(self => ({
        clearDisplaySpecificData() {
          self.setCellData(undefined)
        },

        // the payload is one matrix over every visible region, so nothing stale
        // is left to draw under
        clearSettingsBakedData() {
          self.clearDisplaySpecificData()
        },

        // Ignores `needed`: one RPC returns every visible region, so the set
        // derived here is both what it is sent and what the commit names.
        async fetchNeeded(_needed: IndexedRegion[]) {
          if (!self.sourcesBase) {
            return
          }
          const view = self.host
          const { variantLayout } = self
          const regions = fetchRegionsForLayout(
            view,
            onTrackAssembly(self),
            variantLayout,
          )
          if (regions.length === 0) {
            return
          }
          // resolved before the await, so the RPC sends what is marked loaded
          const args = rpcArgs(self)
          const { bpPerPx } = view
          const fetchedAt = variantLayout === 'columns' ? bpPerPx : undefined
          const { maxFeatureDensity } = self
          await fetchRegionsBatched(self, regions, {
            call: (batch, ctx) =>
              ctx.callRpc('MultiSampleVariantGetCellData', {
                ...args,
                regions: batch.map(r => r.region),
                displayedRegionIndices: batch.map(r => r.displayedRegionIndex),
                bpPerPx,
                maxFeatureDensity,
              }),
            onComplete: (issued, result) => {
              self.commitGateMeasurements(
                recordCountMeasurements(regions, result),
                issued,
              )
            },
            commit: result => {
              self.setCellData(
                result,
                regions.map(r => r.displayedRegionIndex),
                fetchedAt,
              )
            },
          })
        },
      }))
      .views(self => {
        let lastRegionRecordAlpha:
          | Map<number, Float32Array | undefined>
          | undefined
        return {
          /**
           * #getter
           * The power-of-two zoom the density fade is computed at, so a zoom
           * inside one rung repaints and re-uploads no cell.
           */
          get densityRung() {
            return densityRung(self.host.bpPerPx)
          },
          /**
           * #getter
           * Each fetched region's records' alpha factors where they share
           * pixels at genomic positions (`recordDensityAlpha`), so a zoomed-out
           * row shades by the share of its records that are alt instead of
           * filling wherever any is. The previous map while every alpha is
           * the same, so a zoom across a rung that fades nothing new
           * re-uploads no cell.
           */
          get regionRecordAlpha() {
            const { cellData } = self
            const out =
              cellData && self.atGenomicPositions
                ? mapPayloadRegions(cellData, data =>
                    recordDensityAlpha(data.featurePositions, this.densityRung),
                  )
                : new Map<number, Float32Array | undefined>()
            const last = lastRegionRecordAlpha
            lastRegionRecordAlpha =
              last && sameRegionRecordAlpha(last, out) ? last : out
            return lastRegionRecordAlpha
          },
        }
      })
      .views(self => regionCellColorViews(self))
      .views(self => ({
        /**
         * #getter
         * Each fetched region with its rows placed on screen. A computed apart
         * from the colors, so a recolor leaves it standing.
         */
        get placedRegionRows() {
          const { cellData, rowRemap } = self
          // never identity placement: the worker's row order is its own
          return rowRemap
            ? mapPayloadRegions(cellData, data =>
                placeVariantRows(data, rowRemap),
              )
            : new Map<number, Placed<VariantCellData>>()
        },
        /**
         * #getter
         * Each fetched region's cells as the `cell` mark's attributes:
         * the record's span and glyph, which the payload holds once per
         * record, dealt to each of its cells. Off `cellData` alone, since
         * neither a reorder nor a recolor moves a cell's span.
         */
        get regionCellGlyphs() {
          return mapPayloadRegions(self.cellData, data => cellGlyphs(data))
        },
      }))
      .views(self => ({
        /**
         * #getter
         * Each fetched region placed (`placedRegionRows`) and painted
         * (`regionCellColors`), the cells both layouts draw. A reorder or a
         * recolor changes an entry's identity and `installUpload` re-uploads
         * with no RPC. A computed, because the overlay draws in an effect where
         * nothing is tracked.
         */
        get paintedRegionRows() {
          const { placedRegionRows, regionCellColors } = self
          const out = new Map<number, Placed<VariantCellData>>()
          for (const [k, placed] of placedRegionRows) {
            out.set(k, { ...placed, cellColors: regionCellColors.get(k)! })
          }
          return out
        },
      }))
      .views(self => ({
        /**
         * #getter
         * The one walk of the payload every genomic-position consumer reads:
         * `paintedRegionRows` with the `cell` mark's attributes.
         */
        get perRegionCellMap() {
          const { paintedRegionRows, regionCellGlyphs } = self
          const out = new Map<number, Placed<VariantCellData> & CellGlyphs>()
          for (const [k, painted] of paintedRegionRows) {
            out.set(k, { ...painted, ...regionCellGlyphs.get(k)! })
          }
          return out
        },
      }))
      // separate block so these see perRegionCellMap
      .views(self => ({
        /**
         * #getter
         * The band record the hover box lights: the one a menu opened on
         * while it is open, else the one under the pointer, as
         * LinearBasicDisplay's `hoverBoxFeature` picks.
         */
        get litRecordId() {
          return (
            self.contextMenuInfo?.bandRecordId ??
            self.hoveredRecord?.feature.featureId
          )
        },
        /**
         * #getter
         * The box of the lit record, over its glyph and its labels as
         * LinearBasicDisplay boxes a feature, else of the hovered genotype
         * cell.
         */
        get hoverInk(): HighlightRect[] {
          const id = this.litRecordId
          return id === undefined
            ? this.genotypeHoverInk
            : self.recordsInk([id])
        },
        /**
         * #getter
         * The box of the hovered genotype cell: its instance through the cell
         * mark's ink, moved down by the bands above the rows.
         */
        get genotypeHoverInk(): HighlightRect[] {
          const { hoveredCell: cell, hoveredMatrixCell: matrixCell } = self
          if (matrixCell) {
            const { left } = self.columnGeometry
            const top = self.rowsTopOffset
            return inkOfInstances(
              VARIANT_MATRIX_MARKS,
              self.matrixBlocks,
              index => self.paintedRegionRows.get(index),
              self.renderState,
              () => [{ mark: 0, index: matrixCell.cellIndex }],
            ).map(r => shiftInk(r, left, top))
          }
          if (cell) {
            return inkOfInstances(
              VARIANT_MARKS,
              self.renderBlocks,
              idx => self.perRegionCellMap.get(idx),
              self.renderState,
              idx =>
                idx === cell.displayedRegionIndex
                  ? [{ mark: 0, index: cell.cellIndex }]
                  : undefined,
            )
              .slice(0, 1)
              .map(ink => shiftInk(ink, 0, self.rowsTopOffset))
          }
          return []
        },
        /**
         * #getter
         * A record shades as a feature track's feature does; a cell takes a
         * wash and a border, since the cell colors are the data.
         */
        get highlightStyle(): HighlightStyle {
          return this.litRecordId === undefined ? 'box' : 'shade'
        },
      }))
      .views(self => variantDataKeyViews(self))
      .views(self => ({
        /**
         * #getter
         * `LegendMixin`'s hook: the records band's SV classes, the cell
         * coloring while `cellColorKeyed`, and the row color key.
         */
        get colorScales(): ColorScale[] {
          return [...self.dataColorScales, ...self.rowColorScales]
        },
        /**
         * #getter
         * False while columns draw: the view's highlight bands leave a gap
         * over the track rather than cover columns at genomic pixels. Follows
         * the attached backend, which draws the old layout until a switch's
         * chrome hands over the new one; with none attached (an SVG export),
         * the layout the export draws.
         */
        get drawsGenomicCoordinates(): boolean {
          return self.currentRenderingBackend
            ? !self.backendDrawsColumns
            : self.atGenomicPositions
        },
        async renderSvg(opts?: ExportSvgDisplayOptions) {
          if (self.atGenomicPositions) {
            const { renderSvg } = await import('./renderSvg.tsx')
            return renderSvg(self, opts)
          }
          const { renderSvg } = await import('./matrix/renderMatrixSvg.tsx')
          return renderSvg(self, opts)
        },
      }))
      .actions(self => ({
        /**
         * #action
         * The layout's chrome hands over its backend; a layout switch mounts
         * the other chrome, whose backend replaces this one. The upload
         * lifecycle is installed once, so its cells and its render follow the
         * backend attached rather than the setting: until the other chrome's
         * backend arrives, the old one is sent nothing it cannot draw.
         */
        startRenderingBackend(backend: VariantLayoutBackend) {
          installUpload<number, Placed<VariantCellData>, VariantLayoutBackend>(
            self,
            backend,
            {
              cells: () =>
                self.backendDrawsColumns
                  ? self.paintedRegionRows
                  : self.perRegionCellMap,
              // the width follows the backend, not the setting, which the
              // outgoing backend still sees for one flush after a switch
              render: b =>
                b.columns
                  ? b.renderBlocks(self.matrixBlocks, self.paintedRegionRows, {
                      ...self.renderState,
                      canvasWidth: self.matrixWidth,
                    })
                  : b.renderBlocks(self.renderBlocks, self.perRegionCellMap, {
                      ...self.renderState,
                      canvasWidth: self.canvasWidthPx,
                    }),
            },
          )
        },
      }))
      .actions(self => ({
        afterAttach() {
          runLazyAfterAttach(
            self,
            async () =>
              (await import('./setupVariantDisplayAutoruns.ts'))
                .setupVariantDisplayAutoruns,
          )
          // read only from untracked pointer handlers, so held alive here
          autorunOnReadyView(
            self,
            () => {
              void self.recordsFlatbushIndexes
            },
            { name: 'RecordsHitIndexes' },
          )
          installRecordsOpeningHeight(self)
          addDisposer(self, () => {
            self.launchRotation.cancel()
          })
        },
      }))
  )
}

export type LinearVariantDisplayStateModel = ReturnType<
  typeof stateModelFactory
>

declare module '@jbrowse/core/PluginManager' {
  interface DisplayTypeRegistry {
    LinearVariantDisplay: LinearVariantDisplayStateModel
  }
}

export type LinearVariantDisplayModel = Instance<LinearVariantDisplayStateModel>

export default stateModelFactory
