import { lazy } from 'react'

import {
  ConfigurationReference,
  readConfObject,
  setConf,
} from '@jbrowse/core/configuration'
import { BaseDisplay } from '@jbrowse/core/pluggableElementTypes/models'
import { makeShowSubMenu } from '@jbrowse/core/ui/showSubMenu'
import {
  assembleLocString,
  canonicalizeViewRefName,
  getDialogHost,
  getEnv,
  openFeatureWidget,
  sum,
} from '@jbrowse/core/util'
import { baseDisplayConfig } from '@jbrowse/core/util/baseDisplayConfig'
import { copyText } from '@jbrowse/core/util/copyText'
import { isDataCurrent } from '@jbrowse/core/util/isDataCurrent'
import { persistTrackConfigNow } from '@jbrowse/core/util/mstUtils'
import { ContextMenuMixin } from '@jbrowse/display-kit/ContextMenuMixin'
import LegendMixin, { legendMenuItems } from '@jbrowse/display-kit/LegendMixin'
import MultiRegionDisplayMixin from '@jbrowse/display-kit/MultiRegionDisplayMixin'
import ParkedColorMixin from '@jbrowse/display-kit/ParkedColorMixin'
import {
  everyFeatureSkipped,
  skippedFeatures,
} from '@jbrowse/display-kit/SkippedFeaturesIndicator'
import StoredHoverMixin from '@jbrowse/display-kit/StoredHoverMixin'
import TrackHeightMixin from '@jbrowse/display-kit/TrackHeightMixin'
import { fetchAllRegions } from '@jbrowse/display-kit/fetchEachRegion'
import {
  editPlotMenuItems,
  openPlotDialog as queuePlotDialog,
} from '@jbrowse/display-kit/plotMenu'
import { rpcArgs } from '@jbrowse/display-kit/rpcArgs'
import { types } from '@jbrowse/mobx-state-tree'
import {
  TreeSidebarMixin,
  resetRowOrderMenuItems,
  rowOrderMenuItems,
  setupTreeSidebarAutoruns,
  showRowLabelsMenuItem,
  showRowSeparatorsMenuItem,
  sortRowsAtColumn,
  sortRowsHereMenuItem,
  treeSidebarShowMenuItems,
  clearRowFocusMenuItems,
  showsRowTable,
} from '@jbrowse/tree-sidebar'
import { YFieldConfigMixin, makeScoreAxisMenuItem } from '@jbrowse/wiggle-core'
import { matrixScaleSettled } from '@jbrowse/wiggle-core/normalize'
import { isSummaryField } from '@jbrowse/wiggle-core/summaryFields'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import MenuOpenIcon from '@mui/icons-material/MenuOpen'

import { renderingOf } from '../renderingTypes.ts'
import { installWiggleRenderingBackend } from '../shared/installWiggleRenderingBackend.ts'
import { clampResolution } from '../shared/resolution.ts'
import { scoreMarksIn } from '../shared/scoreMarksAt.ts'
import {
  UNCOLORED_ROW,
  wiggleColorProblems,
  wiggleColorSettingOf,
} from '../shared/wiggleColor.ts'
import {
  wiggleConfigViews,
  wiggleLabelViews,
  wiggleModeViews,
} from '../shared/wiggleConfigViews.ts'
import { wiggleFeatureWidgetData } from '../shared/wiggleHitTest.ts'
import {
  makeMarkSizeMenuItems,
  makeRenderingTypeSubMenu,
  makeResolutionSubMenu,
} from '../shared/wiggleMenuItems.tsx'
import { groupsSources } from '../shared/wiggleRowGroups.ts'
import { wiggleRowNoticeViews } from '../shared/wiggleRowNoticeViews.ts'
import {
  wiggleScoreStages,
  wiggleSidebarStages,
} from '../shared/wiggleStages.ts'
import { WIGGLE_Y_PATHS } from '../shared/wiggleYPaths.ts'
import { WIGGLE_PLOTS } from '../util.ts'
import { exportedWiggleFeatures } from './exportedFeatures.ts'
import { basePlotColor, plotColorOf } from './plotColorLine.ts'
import { sortSourcesByScoreAt } from './sortSourcesByScoreAt.ts'
import { sourceWarnings, sourcesFromRegionData } from './sourcesLogic.ts'

import type { LineInterpolation, WiggleMark } from '../renderingTypes.ts'
import type { SatisfiesComponentContract } from '../shared/componentContract.ts'
import type { ScoreMark } from '../shared/scoreMarksAt.ts'
import type { Source, WiggleHoveredFeature, WiggleMarkObject } from '../util.ts'
import type { WiggleContextInfo } from './components/findHit.ts'
import type { WiggleDisplayModel } from './components/wiggleDisplayTypes.ts'
import type { LinearWiggleDisplayConfigSchema } from './configSchema.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { AnyConfigurationModel, Plot } from '@jbrowse/core/configuration'
import type { ContextMenuAnchor, MenuItem } from '@jbrowse/core/ui'
import type { Feature, Region } from '@jbrowse/core/util'
import type { SkippedFeatures } from '@jbrowse/display-kit/SkippedFeaturesIndicator'
import type { IndexedRegion } from '@jbrowse/display-kit/planRegionFetch'
import type { ExportSvgDisplayOptions } from '@jbrowse/display-kit/types'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type { PlotColorControl } from '@jbrowse/tree-sidebar'
import type {
  Extent,
  WiggleDataResult,
  WiggleRenderingBackend,
} from '@jbrowse/wiggle-core'

const WiggleClusterDialog = lazy(
  () => import('./components/WiggleClusterDialog.tsx'),
)

/** The adapter config in a region's `settings` stamp, or in one made now. */
function stampedAdapterConfig(settings: unknown) {
  return (settings as { adapterConfig?: unknown } | undefined)?.adapterConfig
}

/**
 * #stateModel LinearWiggleDisplay
 * #displayFoundation MultiRegionDisplayMixin
 * #category display
 *
 * The quantitative display: one plot per rendering, drawn over one source or
 * over many. `rows: 'source'` puts each source in a separate row, with the
 * clustering sidebar, row labels and separators beside them, and holds the
 * arrangement a reader sets; unset, every source shares one plot box.
 *
 * #example
 * A complete `QuantitativeTrack` config to paste into `tracks`:
 * ```js
 * {
 *   type: 'QuantitativeTrack',
 *   trackId: 'coverage',
 *   name: 'Coverage',
 *   assemblyNames: ['hg38'],
 *   adapter: { type: 'BigWigAdapter', uri: 'https://example.com/coverage.bw' },
 *   displays: [
 *     {
 *       type: 'LinearWiggleDisplay',
 *       displayId: 'coverage-LinearWiggleDisplay',
 *       height: 100,
 *     },
 *   ],
 * }
 * ```
 *
 * #example
 * The two row-ordering triggers are display *properties*, not config slots, so
 * they go on the display node in a session — `defaultSession` here, and the
 * same shape a `session=spec-` link uses. Written in the track config's
 * `displays` entry they would be dropped as unknown slots.
 *
 * `runClustering` is a transient declarative launch spec, the same idea as
 * `LinearGenomeView`'s `init`: it runs the real "Cluster columns" RPC once
 * automatically (no dialog) as soon as subtrack data is available, then clears
 * itself so a saved session never re-triggers it. `sortRowsBy` is the other
 * one, and the declarative form of the right-click "Sort rows by score here" —
 * where clustering orders rows by the whole region in view, this ranks them by
 * the score each has at one base, so a cohort can open already ranked at a
 * candidate locus with the surrounding context still on screen. Use one or the
 * other; whichever applies last owns the row order.
 * ```js
 * defaultSession: {
 *   name: 'Copy number at CCL3L1',
 *   views: [
 *     {
 *       type: 'LinearGenomeView',
 *       assembly: 'hg38',
 *       loc: 'chr17:36,080,000-36,270,000',
 *       tracks: [
 *         {
 *           trackId: 'pur_copynumber_1000g',
 *           type: 'LinearWiggleDisplay',
 *           sortRowsBy: { refName: 'chr17', pos: 36180000 },
 *         },
 *       ],
 *     },
 *   ],
 * }
 * ```
 */
export default function stateModelFactory(
  _pluginManager: PluginManager,
  configSchema: LinearWiggleDisplayConfigSchema,
) {
  const base = types
    .compose(
      'LinearWiggleDisplay',
      BaseDisplay,
      TrackHeightMixin(),
      MultiRegionDisplayMixin(),
      YFieldConfigMixin(WIGGLE_Y_PATHS),
      StoredHoverMixin<WiggleHoveredFeature>(),
      LegendMixin(),
      ParkedColorMixin(),
      TreeSidebarMixin<Source>(),
      ContextMenuMixin<ContextMenuAnchor & { hit: WiggleContextInfo }>(),
      types.model({
        /**
         * #property
         */
        type: types.literal('LinearWiggleDisplay'),
        /**
         * #property
         */
        configuration: ConfigurationReference(configSchema),
        // `runClustering` / `clusterRegion` / `sortRowsBy` are
        // TreeSidebarMixin's. The one thing specific to this display: naming a
        // `clusterRegion` also moves where the sampling density comes from,
        // since the matrix columns are pixel bins over the span rather than
        // over the view's zoom (clusterScoreMatrixArgs).
      }),
    )
    .views(self => ({
      /**
       * #getter
       * The fetched scores, keyed by displayedRegionIndex — the foundation's
       * per-region store, narrowed.
       */
      get rpcDataMap(): ReadonlyMap<number, WiggleDataResult> {
        return self.regionPayloads as ReadonlyMap<number, WiggleDataResult>
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The scores fetched under the adapter config the track has now. An edit
       * of its subtracks leaves the others held until the first refetched region
       * lands.
       */
      get currentAdapterData(): ReadonlyMap<number, WiggleDataResult> {
        const adapterConfig = stampedAdapterConfig(self.settingsFetchInputs)
        return new Map(
          [...self.rpcDataMap].filter(([index]) =>
            isDataCurrent(
              stampedAdapterConfig(
                self.loadedRegions.get(index)?.fetchInputs.settings,
              ),
              adapterConfig,
            ),
          ),
        )
      },
    }))
    .views(self => wiggleConfigViews(self))
    .views(self => wiggleModeViews(self))
    .views(self => wiggleLabelViews(self))
    .views(() => ({
      /**
       * #getter
       * On, so an adapter answering `getRegionByteSize` is measured before
       * it reads: a GC track computes from the sequence, and zoomed out it
       * would read the whole chromosome. A bigWig answers no estimate, since
       * its zoom levels already bound a zoomed-out read, and is never gated.
       */
      get gateEnabled() {
        return true
      },
    }))
    .views(self => ({
      /**
       * #getter
       * Asked of the display's own adapter, for the GC track the synthesized
       * GCContentAdapter: the resolution slot it gates is passed to whatever
       * this display fetches from.
       */
      get hasResolution() {
        const { type } = self.adapterConfig
        const { pluginManager } = getEnv(self)
        return (
          typeof type === 'string' &&
          pluginManager.hasAdapterType(type) &&
          pluginManager
            .getAdapterType(type)
            .adapterCapabilities.includes('hasResolution')
        )
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Stage a region as fetched, with this mixin's payload shape — so a test
       * stands up a loaded display in one call. Production goes through
       * `ctx.commitRegion`.
       */
      setRpcData(
        displayedRegionIndex: number,
        data: WiggleDataResult,
        region: Region,
      ) {
        self.setLoadedRegion(displayedRegionIndex, region, data)
      },
      /**
       * #action
       */
      selectFeature(feat: WiggleHoveredFeature) {
        openFeatureWidget(self, wiggleFeatureWidgetData(feat))
      },
      /**
       * #action
       */
      setResolution(res: number) {
        setConf(self, ['data', 'resolution'], clampResolution(res))
      },
      /**
       * #action
       */
      setOrigin(val?: number) {
        setConf(self, 'origin', val)
      },
      /**
       * #action
       * The plot's `mark.type`, and a line's `mark.interpolate`; any other
       * type resets `interpolate`, which only a line reads.
       */
      setMark(mark: WiggleMark, interpolate?: LineInterpolation) {
        setConf(self, ['mark', 'type'], mark)
        setConf(
          self,
          ['mark', 'interpolate'],
          mark === 'line' ? interpolate : undefined,
        )
      },
      /**
       * #action
       * The field plotted on the value axis: a stored summary (`score`,
       * `minScore`, `maxScore`) or any feature field.
       */
      setY(field: string) {
        setConf(self, ['encoding', 'y', 'field'], field)
      },
      /**
       * #action
       */
      setExtent(val: Extent) {
        setConf(self, ['mark', 'extent'], val)
      },
      /**
       * #action
       */
      setPointSize(val?: number) {
        setConf(self, ['encoding', 'size', 'value'], val)
      },
      /**
       * #action
       */
      setStrokeWidth(val?: number) {
        setConf(self, ['encoding', 'strokeWidth', 'value'], val)
      },
    }))

  return wiggleSidebarStages(wiggleScoreStages(base))
    .views(self => wiggleRowNoticeViews(self))
    .views(self => ({
      /**
       * #getter
       * What the loaded sources said they could not serve, and
       * `rowNotices`.
       */
      get sharedNotices(): string[] {
        return [
          ...sourceWarnings(self.currentAdapterData),
          ...self.rowNotices,
          ...self.wiggleRowNotices,
        ]
      },
      /**
       * #getter
       * The loaded features holding no number in `encoding.y`'s field, for
       * the corner's chip.
       */
      get skippedFeatures(): SkippedFeatures {
        const field = isSummaryField(self.yField) ? 'score' : self.yField
        return skippedFeatures(
          [...self.rpcDataMap.values()].map(({ sources, skipped = 0 }) => [
            { count: sum(sources.map(s => s.numFeatures)), skipped, field },
          ]),
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The config's lines and `sharedNotices`. The skipped count appears in
       * a separate chip.
       */
      get cornerNotices(): string[] {
        return [...self.configNotices, ...self.sharedNotices]
      },
      /**
       * #getter
       * `sharedNotices`, and a plot whose every loaded feature was skipped.
       */
      get liveNotices(): string[] {
        return [
          ...self.sharedNotices,
          ...everyFeatureSkipped(self.skippedFeatures),
        ]
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The one color the circular view's key names this track by
       * (`CircularLegendSource`), which a ring of this display answers where
       * it draws no ramp: the color its sources share, else the positive side,
       * which is the whole plot wherever nothing parts.
       */
      get legendColor(): string {
        const [color, ...others] = new Set(self.markSources.map(s => s.color))
        return others.length === 0 && color ? color : self.wiggleColor.posColor
      },
      /**
       * #getter
       * Each drawn source and the color it paints, for the same key: a ring
       * draws no row labels, so its colors are what tells its sources apart.
       * None where they share one.
       */
      get legendSources(): { label: string; color: string }[] {
        const sources = self.markSources.map(({ label, name, color }) => ({
          label: label ?? name,
          color: color ?? self.wiggleColor.posColor,
        }))
        return new Set(sources.map(s => s.color)).size > 1 ? sources : []
      },
      /**
       * #method
       * The exported features this display draws: those of a subtrack no
       * filter, focus or subtree hides, each scored by the field plotted
       * (`exportedWiggleFeatures`). Asked of the rows hidden rather than the
       * rows shown, so an export before the first fetch lists its subtracks
       * keeps every feature.
       */
      exportedFeatures(features: Feature[]) {
        const shown = new Set(self.drawnRows.map(row => row.name))
        return exportedWiggleFeatures({
          features,
          hidden: new Set(
            self.discoveredRows
              .map(row => row.name)
              .filter(name => !shown.has(name)),
          ),
          yField: self.yField,
          jexl: getEnv(self).pluginManager.jexl,
        })
      },
      /**
       * #getter
       * Whether a summary bin's tooltip lists its min and max: where they are
       * drawn, or where the bar is one of them rather than the mean.
       */
      get tooltipShowsMinMax() {
        return (
          self.effectiveExtent === 'min-max' || self.summaryField !== 'score'
        )
      },
      /**
       * #method
       * Every value drawn at a locus, with its y in the display's own px: what
       * a screenshot callout naming a score lands on. An empty span is the
       * base after it.
       */
      scoreMarksAt({
        refName,
        start,
        end,
      }: Omit<Region, 'assemblyName'>): ScoreMark[] {
        const canonical = canonicalizeViewRefName(self, refName)
        const span = { start, end: Math.max(end, start + 1) }
        return self.host.displayedRegions.flatMap((region, index) => {
          const data = self.rpcDataMap.get(index)
          return data && region.refName === canonical
            ? scoreMarksIn(data, span, {
                markSources: self.markSources,
                summaryField: self.summaryField,
                renderState: self.renderState,
                yTop: self.plotGeometry.yTop,
              })
            : []
        })
      },
    }))
    .views(self => ({
      /**
       * #getter
       * `TreeSidebarMixin`'s hook: the display's data has landed or never
       * will, and the scale the matrix places scores through has settled.
       *
       * `dataSettled` is the wait, as the mark display's run waits, since the
       * coverage this read before is never reached by a refused or failed
       * region — which left a declared run shut for ever with no notice. The
       * scale wait stays: a log track clusters on the heights it draws
       * (`toAxisSpace`), so firing with no domain would order the rows on raw
       * scores instead.
       */
      get autoClusterReady(): boolean {
        return (
          self.shownRows.length > 1 &&
          self.dataSettled &&
          matrixScaleSettled(self, () =>
            [...self.rpcDataMap.values()].some(d =>
              d.sources.some(source => source.numFeatures > 0),
            ),
          )
        )
      },
    }))
    .views(self => {
      const superConfigProblemsOf = self.configProblemsOf
      return {
        /**
         * #method
         * The schema's rules, then what the plot cannot paint as written:
         * threshold cuts past eight, and a gradient on a line.
         */
        configProblemsOf(conf: AnyConfigurationModel): string[] {
          const own = conf as Instance<LinearWiggleDisplayConfigSchema>
          return [
            ...superConfigProblemsOf(conf),
            ...wiggleColorProblems(
              wiggleColorSettingOf(own.encoding.color),
              renderingOf(
                readConfObject(own, ['mark', 'type']),
                readConfObject(own, ['mark', 'interpolate']),
              ),
            ),
          ]
        },
      }
    })
    .volatile(() => ({
      lastGroupingField: '',
    }))
    .actions(self => ({
      /**
       * #action
       * The layout half of a Plot type leaf — `source` (`Multi-row`), a
       * source attribute (`Rows by group`) or `''` (`Overlapping`), each
       * holding the five plot names. Writes the field alone, so the
       * arrangement survives a trip through the shared plot and comes back
       * with the rows. A grouping field left behind is kept as
       * `lastGroupingField`, which the Plot type menu offers to return to.
       */
      setRowsField(field: string) {
        if (groupsSources(self.rowsField)) {
          self.lastGroupingField = self.rowsField
        }
        setConf(self, ['rows', 'field'], field)
      },
    }))
    .actions(self => ({
      /**
       * #action
       * `setRowsField` as a switch: a row per source, or one shared box.
       */
      setRowLayout(on: boolean) {
        self.setRowsField(on ? 'source' : '')
      },
    }))
    .actions(self => ({
      startRenderingBackend(backend: WiggleRenderingBackend) {
        installWiggleRenderingBackend(self, backend)
      },

      setShowRowSeparators(arg: boolean) {
        setConf(self, ['rows', 'axis', 'grid'], arg)
      },

      /**
       * #action
       * A Plot type leaf whole: `setMark` then `setRowsField` in one action,
       * so the regions encode once and never as the new plot in the old
       * layout. `rowLayout` is the older spelling (v5.0.0 betas): `true` is
       * `rowsField: 'source'`, `false` is `''`.
       */
      setPlot({
        mark,
        rowsField,
        rowLayout,
      }: {
        mark: WiggleMarkObject
        rowsField?: string
        rowLayout?: boolean
      }) {
        self.setMark(mark.type, mark.interpolate)
        self.setRowsField(rowsField ?? (rowLayout ? 'source' : ''))
      },

      /**
       * #action
       * The arrangement dialog's "Edit plot..." button: the color object and
       * the rows beside it as text, the escape for a ramp, several cut points
       * or a typed row order, none of which the dialog's own controls offer.
       */
      openPlotDialog(seed?: Plot) {
        queuePlotDialog(self, seed)
      },

      /**
       * #action
       * Rank the rows by each source's score at one genomic base. Reads the
       * region data already in hand — no refetch, no RPC — and writes the
       * order through `rows.sort`, the same channel clustering and the
       * arrangement dialog write, so "Reset row order" undoes all three.
       *
       * Named by coordinate rather than by loaded-region index because both
       * entry points are: the right-click hit resolves to one, and a session's
       * `sortRowsBy` holds one across a reload. Resolving that region and
       * refusing the two cases where a sort would only cost a `rows.sort` write
       * are `sortRowsAtColumn`'s, shared with the multi-row feature display's
       * twin, and so is the returned "did it sort" the declarative entry point
       * reads to decide whether to keep its trigger for a later fetch.
       */
      sortRowsByScoreAt(refName: string, pos: number) {
        return sortRowsAtColumn(
          self,
          refName,
          pos,
          index => self.rpcDataMap.get(index),
          (sources, data) =>
            sortSourcesByScoreAt(sources, data, pos, self.summaryField),
        )
      },
    }))
    .actions(self => ({
      fetchNeeded(needed: IndexedRegion[]) {
        const view = self.host
        // Always fetch the full (unfiltered, un-reordered) source list. A
        // subtree filter or reorder only affects client-side rendering
        // (gpuProps re-upload) and the autoscale domain — never what's
        // fetched — so every region's payload stays complete and consistent.
        // Filtering here instead would leave regions fetched under a stale
        // filter missing sources when the filter is later widened.
        //
        // The list goes along so a one-file adapter, which names only the
        // sources in the window, keeps the rows a pan leaves behind. The
        // worker takes it over the adapter's own listing, so it is never one
        // another adapter config gave.
        const sources = sourcesFromRegionData(self.currentAdapterData)
        const { bpPerPx } = view
        // Batched, not per-region: every subtrack adapter gets all the
        // visible regions in one call, so a whole-genome or
        // collapsed-intron view coalesces each file's on-disk blocks into
        // one pass instead of one pass per region per subtrack. The
        // regions land together rather than painting progressively.
        return fetchAllRegions(self, needed, {
          call: (regions, ctx) =>
            ctx.callRpc('RenderMultiWiggleData', {
              ...rpcArgs(self),
              regions,
              sources,
              bpPerPx,
            }),
          onResult: (_idx, result) => result,
        })
      },

      afterAttach() {
        setupTreeSidebarAutoruns(self, {
          name: 'Wiggle',
          // Forwarded, not swallowed: `false` is "no loaded region covers that
          // column", and it holds `sortRowsBy` for the fetch that will.
          sortRows: (refName, pos) => self.sortRowsByScoreAt(refName, pos),
          // "Cluster rows by score": the score-matrix RPC over the
          // `clusterRegion` locus if the session named one and the visible
          // blocks if not. Refuses a single row, matching the track menu's gate
          clustering: {
            run: async args => {
              const [{ runWiggleClustering }, { DEFAULT_SAMPLES_PER_PIXEL }] =
                await Promise.all([
                  import('./runWiggleClustering.ts'),
                  import('./components/clusterOptions.ts'),
                ])
              await runWiggleClustering({
                model: self,
                // the default density, not the dialog's persisted preference —
                // see DEFAULT_SAMPLES_PER_PIXEL for why this path ignores it
                samplesPerPixel: DEFAULT_SAMPLES_PER_PIXEL,
                ...args,
              })
            },
          },
        })
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The plot color line the row arrangement drawer shows above the rows,
       * writing each pick at once. Where subtrack colors paint it says so,
       * and a pick there paints the plot its own color again.
       */
      get rowArrangementPlotColor(): PlotColorControl {
        const { line, edit, parkable } = plotColorOf(self)
        return {
          above: line.above,
          below: line.below,
          cut: line.cut,
          mode: line.mode === 'hide' ? 'edit' : line.mode,
          reason:
            line.mode === 'hide'
              ? 'row colors paint the plot; a pick here replaces them'
              : line.reason,
          onSubmit: next => {
            const color = edit(next)
            self.parkColor('color', parkable, color)
            self.applyPlot({ encoding: { color } })
            persistTrackConfigNow(self)
          },
        }
      },
      /**
       * #getter
       * Whether the plot's color differs from the config's, which is when the
       * drawer of a track with one source offers "Reset to defaults".
       */
      get plotColorIsCustom(): boolean {
        const color = basePlotColor(baseDisplayConfig(self))
        return Object.keys(self.plotWrites({ encoding: { color } })).length > 0
      },
      /**
       * #getter
       * The color a subtrack no row color reaches draws in: the grey beside
       * dealt ones in a shared panel, else the plot's own.
       */
      get uncoloredRowColor(): string {
        return self.rowPaletteDeals && self.resolvedRowColors.size > 0
          ? UNCOLORED_ROW
          : self.wiggleColor.posColor
      },
      /**
       * #getter
       * Where a written plot color keeps the row colors off bars, points and
       * lines: `paintRowColors` parks it and writes none, so each subtrack
       * paints its row color, as the drawer's Color by does.
       */
      get rowColorOverride() {
        const { parkable } = plotColorOf(self)
        return !self.isDensityMode && !self.rowColorPaintsMarks
          ? {
              paintRowColors: () => {
                self.parkColor('color', parkable, {})
                self.applyPlot({ encoding: { color: {} } })
              },
            }
          : undefined
      },
    }))
    .actions(self => ({
      /**
       * #action
       * The plot's color back to the config's, and no parked one kept, which
       * the next pick would bring back.
       */
      resetPlotColor() {
        self.unparkColor('color')
        self.applyPlot({
          encoding: { color: basePlotColor(baseDisplayConfig(self)) },
        })
        persistTrackConfigNow(self)
      },
    }))
    .views(self => ({
      trackMenuItems() {
        const showItems: MenuItem[] = [
          // the tree, row labels and row separators only render in multi-row
          // modes, not overlays — an overlay is one row and names itself by
          // the track name, and draws no dendrogram (see `hierarchy`). A
          // persisted `showTree` is left untouched, so it comes back on
          // return to a row mode
          ...(self.isOverlay
            ? clearRowFocusMenuItems(self)
            : [
                ...treeSidebarShowMenuItems(self),
                showRowLabelsMenuItem(self),
                showRowSeparatorsMenuItem(self),
              ]),
          ...legendMenuItems(self),
        ]
        return [
          makeRenderingTypeSubMenu(self, WIGGLE_PLOTS),
          ...makeResolutionSubMenu(self),
          makeScoreAxisMenuItem(self),
          ...makeShowSubMenu(showItems),
          ...makeMarkSizeMenuItems(self),
          ...rowOrderMenuItems(self, {
            // a swatch waits for no row list, and a gate would grey out the
            // only color route on a plain BigWig until a fetch lands
            ready: true,
            arrangeable: showsRowTable(self),
            // a row order exists only once the sources are on rows of their
            // own: a tree over the sources has no leaf per grouped row
            cluster:
              self.rowsField === 'source'
                ? {
                    runItem: {
                      label: 'Cluster rows by score...',
                      onClick: () => {
                        getDialogHost(self).queueDialog(handleClose => [
                          WiggleClusterDialog,
                          { model: self, handleClose },
                        ])
                      },
                    },
                    rowCount: self.shownRows.length,
                  }
                : undefined,
          }),
          ...editPlotMenuItems(self),
        ]
      },

      /**
       * #method
       * Right-click menu, built from the column under the click. The
       * position is captured here rather than read inside the onClick, because
       * `closeContextMenu` runs first when an item is clicked.
       */
      contextMenuItems(): MenuItem[] {
        const info = self.contextMenuInfo?.hit
        if (!info) {
          return []
        }
        const { feature } = info
        return [
          // overlay collapses every source onto one plot, so there is no row
          // axis for a ranking to be read down
          ...(self.isOverlay
            ? []
            : [
                // Each display names its own measure here (MAF "by
                // identity", variants "by genotype", marks the field it
                // compares), so "by score" stands.
                sortRowsHereMenuItem({
                  label: 'Sort rows by score here',
                  rowCount: self.arrangedRows.length,
                  onClick: () => {
                    self.sortRowsByScoreAt(info.refName, info.bp)
                  },
                }),
              ]),
          // The two rows the multi-row painting and the variant displays offer
          // on a right-click, under the labels they use, so one action is not
          // three names across three displays. They are about the bin the
          // pointer is on where the sort is about the rows, and they need the
          // hit rather than the column — a gap has no record to open or paste.
          ...(feature
            ? [
                {
                  label: 'Open feature details',
                  icon: MenuOpenIcon,
                  onClick: () => {
                    self.selectFeature(feature)
                  },
                },
                {
                  label: 'Copy location',
                  icon: ContentCopyIcon,
                  onClick: () => {
                    void copyText(
                      self,
                      assembleLocString({
                        refName: feature.refName,
                        start: feature.start,
                        end: feature.end,
                      }),
                      'location',
                    )
                  },
                },
              ]
            : []),
          // stays in an overlay mode, where the sort doesn't: an order set in a
          // row mode is still what that display comes back to
          ...resetRowOrderMenuItems(self),
        ]
      },
    }))
    .actions(self => ({
      async renderSvg(opts?: ExportSvgDisplayOptions) {
        const { renderSvg } = await import('./renderSvg.tsx')
        return renderSvg(self, opts)
      },
    }))
}

export type LinearWiggleDisplayStateModel = ReturnType<typeof stateModelFactory>

declare module '@jbrowse/core/PluginManager' {
  interface DisplayTypeRegistry {
    LinearWiggleDisplay: LinearWiggleDisplayStateModel
  }
}

export type LinearWiggleDisplayModel = Instance<LinearWiggleDisplayStateModel>

// See SatisfiesComponentContract for why this guard exists and why it's spelled
// out in each model file rather than centralized.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
type _ModelSatisfiesComponentContract = SatisfiesComponentContract<
  WiggleDisplayModel,
  LinearWiggleDisplayModel
>
