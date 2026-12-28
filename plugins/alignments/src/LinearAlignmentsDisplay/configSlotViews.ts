import { coverageLayerProblems } from '@jbrowse/alignments-core/coverageBandConfigSchema'
import { getConf, readConfObject, setConf } from '@jbrowse/core/configuration'
import { baseDisplayConfig } from '@jbrowse/core/util/baseDisplayConfig'
import { withPreset } from '@jbrowse/core/util/colorScale'
import { predicatesOf } from '@jbrowse/core/util/fieldPredicate'
import { filterFieldNarrowing } from '@jbrowse/core/util/jexlFilters'
import { statedHeight } from '@jbrowse/display-kit/TrackHeightMixin'
import { facetSettingOf } from '@jbrowse/display-kit/facetConfigSchema'
import { inJunctionReadingView } from '@jbrowse/display-kit/foundationView'
import { stableIdentityComputed } from '@jbrowse/display-kit/stableIdentityComputed'

import {
  strokeWidthScale,
  strokeWidthSettingOf,
  strokeWidthWithBase,
} from '../features/arcs/arcLineWidth.ts'
import { ordinaryPairsShown } from '../features/arcs/arcTypes.ts'
import {
  qualityOpacityOf,
  resolvedMismatchOpacity,
} from '../features/mismatch/qualityOpacity.ts'
import {
  ALIGNMENTS_FIELD_PRESETS,
  alignmentsColorEncoding,
  alignmentsColorSettingOf,
  alignmentsColorProblems,
  baseLayerOf,
  bodyColorKind,
  paintedColorSetting,
  readColorFieldOf,
} from '../shared/alignmentsColor.ts'
import {
  connectionEntries,
  connectionFilterOf,
  filterProblems,
  junctionEntries,
  junctionFilterOf,
  mergeFilter,
  readPredicatesOf,
  withFields,
} from '../shared/alignmentsFilter.ts'
import {
  basesFilterProblems,
  basesFilterOf,
  DEFAULT_BASES_FILTER,
} from '../shared/basesFilter.ts'
import { facetUnitNotices } from '../shared/groupFeatures.ts'
import { sortOf, sortProblems } from './alignmentsSortConfigSchema.ts'
import { drawnReadConnectionsOf } from './constants.ts'
import { declaredFiltersOf } from './dialogs/layerFilters.ts'
import {
  normalInsertSizeProblems,
  pinnedInsertSizeBandOf,
} from './normalInsertSizeConfigSchema.ts'
import { resolvedTrackHeight } from './trackHeight.ts'

import type {
  MismatchOpacityField,
  QualityOpacity,
} from '../features/mismatch/qualityOpacity.ts'
import type {
  AlignmentsColorEncoding,
  AlignmentsColorSetting,
} from '../shared/alignmentsColor.ts'
import type {
  BaseLayer,
  ColorFieldKind,
  ConnectionFilter,
  Facet,
  LayoutOrder,
  BasesFilter,
  JunctionFilter,
  JunctionFilterPatch,
} from '../shared/types.ts'
import type { BaseLinearAlignmentsDisplayConfigModel } from './baseConfigSchema.ts'
import type { LinearAlignmentsDisplayConfigModel } from './configSchema.ts'
import type {
  AlignmentsUnit,
  ReadConnectionsMark,
  ReadConnectionsMode,
  ReadConnectionsPlacement,
  JunctionsPlacement,
} from './constants.ts'
import type { DeclaredFilters } from './dialogs/layerFilters.ts'
import type { Reversible } from '@jbrowse/core/ui/filterMenuItems'
import type {
  FieldPredicate,
  FieldsPatch,
} from '@jbrowse/core/util/fieldPredicate'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'
import type { LinkSizeScale } from '@jbrowse/render-core/marks'

/** The `filter` list as written, before the defaults merge in. */
export function writtenFilterOf(
  conf: BaseLinearAlignmentsDisplayConfigModel,
): FieldPredicate[] {
  return predicatesOf(conf.filter)
}

/**
 * What a config says beside the schema's rules that the reads cannot draw as
 * written: a per-base `encoding.color.field`, levels a field does not have,
 * a `facet` the `unit` cannot group by, a column `sort` with no `pos` or
 * `refName`, and a layer filter test its layer does not make.
 */
export function alignmentsConfigProblems(
  conf: BaseLinearAlignmentsDisplayConfigModel,
) {
  return [
    ...alignmentsColorProblems(alignmentsColorSettingOf(conf.encoding.color)),
    ...facetUnitNotices(
      facetSettingOf({
        field: readConfObject(conf, ['facet', 'field']),
        sort: readConfObject(conf, ['facet', 'sort']),
      }),
      readConfObject(conf, 'unit'),
    ),
    ...sortProblems(conf.sort),
    ...filterProblems(writtenFilterOf(conf)).map(line => `filter: ${line}`),
    ...coverageLayerProblems(conf.coverage),
    ...basesFilterProblems(readsConfOf(conf)?.pileup.bases.filter),
    ...normalInsertSizeProblemsOf(conf),
    ...(readsConfOf(conf)
      ? []
      : writtenFilterOf(conf)
          .filter(p => p.field.startsWith('junction.'))
          .map(
            p =>
              `filter: ${p.field} tests splice junctions, which this display does not draw`,
          )),
  ]
}

function normalInsertSizeProblemsOf(
  conf: BaseLinearAlignmentsDisplayConfigModel,
) {
  const reads = readsConfOf(conf)
  return reads ? normalInsertSizeProblems(reads.normalInsertSize) : []
}

/**
 * The band `normalInsertSize` pins, undefined while the sampled band decides
 * and on a display without the slot.
 */
export function pinnedInsertSizeBandOfConf(
  conf: BaseLinearAlignmentsDisplayConfigModel,
) {
  const reads = readsConfOf(conf)
  return reads ? pinnedInsertSizeBandOf(reads.normalInsertSize) : undefined
}

export interface ConfigSlotSelf extends IStateTreeNode {
  type: string
  configuration: BaseLinearAlignmentsDisplayConfigModel
  openingHeight?: number
}

/**
 * The display's configuration when it declares `junctions` and `pileup.bases`,
 * which LGVSyntenyDisplay's leaves out, and so draws the
 * splice junctions the `junction` filter fields test.
 * `getConf` reads an undeclared slot as undefined without failing, so every
 * read of them goes through here, and a display without them answers off.
 */
export function readsConfOf(
  conf: BaseLinearAlignmentsDisplayConfigModel,
): LinearAlignmentsDisplayConfigModel | undefined {
  return 'junctions' in conf
    ? (conf as LinearAlignmentsDisplayConfigModel)
    : undefined
}

/** `readsConfOf`, for a write or a test: a display without them throws. */
export function requireReadsConf(self: ConfigSlotSelf) {
  const conf = readsConfOf(self.configuration)
  if (!conf) {
    throw new Error(
      `${self.type} has no junctions, junction filter or pileup.bases`,
    )
  }
  return conf
}

function declaredBasesFilterOf(base: Record<string, unknown>) {
  const { pileup } = base
  const bases =
    typeof pileup === 'object' && pileup !== null && 'bases' in pileup
      ? pileup.bases
      : undefined
  return typeof bases === 'object' && bases !== null && 'filter' in bases
    ? bases.filter
    : undefined
}

const MISMATCH_OPACITY = [
  'pileup',
  'mismatches',
  'encoding',
  'opacity',
] as const

export function configSlotViews(
  self: ConfigSlotSelf & { showCoverage: boolean },
) {
  const insertSizeBand = stableIdentityComputed(() =>
    pinnedInsertSizeBandOfConf(self.configuration),
  )
  const mismatchOpacity = () =>
    resolvedMismatchOpacity({
      value: getConf(self, [...MISMATCH_OPACITY, 'value']),
      field: getConf(self, [...MISMATCH_OPACITY, 'field']),
      scale: {
        domainMin: getConf(self, [...MISMATCH_OPACITY, 'scale', 'domainMin']),
        domainMax: getConf(self, [...MISMATCH_OPACITY, 'scale', 'domainMax']),
        range: getConf(self, [...MISMATCH_OPACITY, 'scale', 'range']),
      },
    })
  return {
    /**
     * #getter
     * `tooltip.field`, read raw: '' while unset
     */
    get tooltipField(): string {
      return getConf(self, ['tooltip', 'field'])
    },
    /** #getter */
    get unit(): AlignmentsUnit {
      return getConf(self, 'unit')
    },
    /** #getter */
    get showPileup(): boolean {
      return getConf(self, ['pileup', 'show'])
    },
    /**
     * #getter
     * The `height` slot resolved (`resolvedTrackHeight`). Overrides
     * `TrackHeightMixin.configuredHeight`, so the drag, `fit` and grow read
     * it.
     */
    get configuredHeight(): number {
      return resolvedTrackHeight(
        statedHeight(self),
        this.showPileup,
        // grouped reads split the track between lanes, so they take the
        // default rather than the height one ungrouped pileup needed
        getConf(self, ['facet', 'field']) ? undefined : self.openingHeight,
      )
    },
    /**
     * #getter
     * `pileup.mark.height` as configured, independent of the fit squeeze.
     * Consumers that EDIT the size (the "Custom..." height dialog) must start
     * from it, not the fractional fit pitch `featureHeight` resolves to in fit
     * mode, or opening the dialog while compressed would bake the squeeze.
     */
    get markHeight(): number {
      return getConf(self, ['pileup', 'mark', 'height'])
    },
    /** #getter */
    get pileupMaxLayoutHeight(): number {
      return getConf(self, ['pileup', 'maxLayoutHeight'])
    },
    /** #getter */
    get showMismatches(): boolean {
      return getConf(self, ['pileup', 'mismatches', 'show'])
    },
    /** #getter */
    get showSoftClips(): boolean {
      return getConf(self, ['pileup', 'softclips', 'show'])
    },
    /** #getter */
    get showConnectors(): boolean {
      return getConf(self, ['pileup', 'connectors', 'show'])
    },
    /**
     * #getter
     * The field `pileup.mismatches.encoding.opacity` fades by, its implied
     * `baseQuality` included, unset for none: the "Show low-quality
     * mismatches faded" checkbox.
     */
    get mismatchOpacityField(): MismatchOpacityField | undefined {
      return mismatchOpacity().field
    },
    /**
     * #getter
     * `pileup.mismatches.encoding.opacity` as mismatch.slang's
     * `qualityFade` reads it.
     */
    get mismatchQualityOpacity(): QualityOpacity {
      return qualityOpacityOf(mismatchOpacity())
    },
    /**
     * #getter
     * Whether the display declares the junctions band, which a synteny block,
     * having no introns, has no use for.
     */
    get hasJunctions(): boolean {
      return readsConfOf(self.configuration) !== undefined
    },
    /** #getter */
    get showJunctions(): boolean {
      const conf = readsConfOf(self.configuration)
      return conf ? readConfObject(conf, ['junctions', 'show']) : false
    },
    /** #getter */
    get junctionsHeight(): number {
      const conf = readsConfOf(self.configuration)
      return conf ? readConfObject(conf, ['junctions', 'height']) : 0
    },
    /** #getter */
    get junctionsPlacement(): JunctionsPlacement {
      const conf = readsConfOf(self.configuration)
      return conf ? readConfObject(conf, ['junctions', 'placement']) : 'overlay'
    },
    /**
     * #getter
     * Where the arcs draw: `junctions.placement` while the coverage band shows,
     * and `below`, in a strip of their own, while it is hidden. `above` already
     * draws in a strip of its own, so it keeps it, arcs rising, either way.
     */
    get effectiveJunctionsPlacement(): JunctionsPlacement {
      return self.showCoverage || this.junctionsPlacement === 'above'
        ? this.junctionsPlacement
        : 'below'
    },
    /** #getter */
    get showJunctionLabels(): boolean {
      const conf = readsConfOf(self.configuration)
      return conf
        ? readConfObject(conf, ['junctions', 'labels', 'show'])
        : false
    },
    /**
     * #getter
     * The `filter` list as written, before the defaults merge in: what a
     * session spec reopens the display with.
     */
    get writtenFilter(): FieldPredicate[] {
      return writtenFilterOf(self.configuration)
    },
    /**
     * #getter
     * The `filter` list the display applies: what is written, merged over
     * the defaults by field.
     */
    get filterPredicates(): FieldPredicate[] {
      return mergeFilter(this.writtenFilter)
    },
    /**
     * #getter
     * The `filter` entries the display cannot apply, at the level jbrowse-img
     * fails an export on: an entry the reads ignore draws them unfiltered.
     */
    get configProblems() {
      return filterProblems(this.writtenFilter).map(message => ({
        level: 'error' as const,
        slot: 'filter',
        message,
      }))
    },
    /**
     * #getter
     * The splice junctions drawn, off the `junction` fields.
     */
    get junctionFilter(): JunctionFilter {
      return junctionFilterOf(this.filterPredicates)
    },
    /** #getter */
    get showReadConnections(): boolean {
      return getConf(self, ['readConnections', 'show'])
    },
    /** #getter */
    get readConnectionsMark(): ReadConnectionsMark {
      return getConf(self, ['readConnections', 'mark', 'type'])
    },
    /**
     * #getter
     * The mark the read-connection band draws, or 'off' while it is hidden.
     */
    get drawnReadConnections(): ReadConnectionsMode {
      return drawnReadConnectionsOf(
        this.showReadConnections,
        this.readConnectionsMark,
      )
    },
    /** #getter */
    get readConnectionsHeight(): number {
      return getConf(self, ['readConnections', 'height'])
    },
    /** #getter */
    get readConnectionsPlacement(): ReadConnectionsPlacement {
      return getConf(self, ['readConnections', 'placement'])
    },
    /**
     * #getter
     * The link mark's size scale `readConnections.encoding.strokeWidth`
     * draws.
     */
    get readConnectionsStrokeScale(): LinkSizeScale {
      return strokeWidthScale(
        strokeWidthSettingOf(self.configuration.readConnections),
      )
    },
    /**
     * #getter
     * The width a one-read connection strokes at, which the Line width menu
     * shows.
     */
    get readConnectionsStrokeWidth(): number {
      return this.readConnectionsStrokeScale.range[0]
    },
    /**
     * #getter
     * Whether the band draws its ordinary pairs: the arcs' concordant ones
     * (`isConcordantPairRead`, whose failure on a paired primary read is
     * the `svSignal` filter field's discordant clause) and the cloud's modal-insert
     * ones. Unset, arcs keep them and the cloud drops them.
     */
    get showOrdinaryPairs(): boolean {
      return ordinaryPairsShown(
        getConf(self, ['readConnections', 'ordinaryPairs', 'show']),
        this.readConnectionsMark === 'rule',
      )
    },
    /**
     * #getter
     * The connections drawn, off the `connection` and `breakpoint` fields.
     * `breakpoint.reads` counts within one fragment length on both sides of
     * a breakpoint (`clusteredInterchromSupport`), since a mate-pair
     * breakpoint is not localized to a base.
     */
    get connectionFilter(): ConnectionFilter {
      return connectionFilterOf(this.filterPredicates)
    },

    /**
     * #getter
     * `encoding.color` as the display paints it (`paintedColorSetting`): the
     * linked view's plain fill paints by `insertSizeAndOrientation`.
     */
    get colorSetting(): AlignmentsColorSetting {
      return paintedColorSetting(
        self.configuration.encoding.color,
        this.unit,
        this.baseLayer,
      )
    },
    /**
     * #getter
     * `colorSetting` as it paints, through the one resolver every display's
     * color object goes through.
     */
    get colorEncoding(): AlignmentsColorEncoding {
      return alignmentsColorEncoding(this.colorSetting)
    },
    /**
     * #getter
     * `encoding.color.scale.names` as written, read apart from
     * `colorSetting`, which every color tier keys on, so renaming a key entry
     * re-bakes no read.
     */
    get colorNames(): readonly string[] {
      return getConf(self, ['encoding', 'color', 'scale', 'names'])
    },
    /**
     * #getter
     * `encoding.color.legend.title` as written: unset keeps the key's own
     * heading, `''` draws none.
     */
    get colorTitle(): string | undefined {
      return getConf(self, ['encoding', 'color', 'legend', 'title'])
    },
    /**
     * #getter
     * The key's heading: `encoding.color.legend.title` as written, else its
     * field preset's while the color paints through the preset, so
     * `encoding.color: "mapq"` keys as "Mapping quality". Unset keeps the
     * key's own heading.
     */
    get colorKeyTitle(): string | undefined {
      return withPreset(
        { ...this.colorSetting, legend: { title: this.colorTitle } },
        ALIGNMENTS_FIELD_PRESETS,
      ).legend.title
    },
    /**
     * #getter
     * `encoding.color.legend.descending` as written, else its field preset's
     * while the color paints through the preset, so `encoding.color: "mapq"`
     * keys 30+ first. Read apart from `colorSetting`, so turning the key
     * round re-bakes no read.
     */
    get colorKeyDescending(): boolean | undefined {
      return withPreset(
        {
          ...this.colorSetting,
          legend: {
            descending: getConf(self, [
              'encoding',
              'color',
              'legend',
              'descending',
            ]),
          },
        },
        ALIGNMENTS_FIELD_PRESETS,
      ).legend.descending
    },
    /**
     * #getter
     * The band `normalInsertSize` pins, undefined while the sampled band
     * decides. Compared by value, so a write that leaves its ends alone
     * relayouts nothing.
     */
    get pinnedInsertSizeBand() {
      return insertSizeBand.get()
    },
    /**
     * #getter
     * `pileup.bases.filter` over its defaults, which the modifications and
     * bisulfite menus read while another layer draws.
     */
    get basesFilter(): BasesFilter {
      const conf = readsConfOf(self.configuration)
      return conf
        ? basesFilterOf(conf.pileup.bases.filter)
        : DEFAULT_BASES_FILTER
    },
    /**
     * #getter
     * The field the read fill paints by, undefined for the plain fill.
     */
    get colorField(): string | undefined {
      return readColorFieldOf(this.colorEncoding)
    },
    /**
     * #getter
     * The per-base layer `pileup.bases` draws; undefined while none is.
     */
    get baseLayer(): BaseLayer | undefined {
      const conf = readsConfOf(self.configuration)
      return conf ? baseLayerOf(conf.pileup.bases, this.basesFilter) : undefined
    },
    /**
     * #getter
     * What the read body paints as: `colorField`'s kind, or the modification layer's
     * own pale strand tint while the fill is plain.
     */
    get bodyColorKind(): ColorFieldKind {
      return bodyColorKind(this.colorField, this.baseLayer)
    },
    /**
     * #getter
     * The read fields of `filterPredicates`, which the worker applies.
     */
    get readPredicates(): FieldPredicate[] {
      return readPredicatesOf(this.filterPredicates)
    },
    /**
     * #method
     * How `filter` differs from what the track's config declares, as a count
     * of the fields that moved: the "Filter by" count, and what "Clear all
     * filters" writes back. `selects` narrows it to the fields in effect.
     */
    filterNarrowing(
      selects: (field: string) => boolean = () => true,
    ): Reversible {
      return filterFieldNarrowing(self, selects)
    },
    /**
     * #getter
     * `filter` and `pileup.bases.filter` as the track's config declares them,
     * merged over the defaults: what "More filters..."'s Reset returns to, as
     * "Clear all filters" does.
     */
    get declaredFilters(): DeclaredFilters {
      const base = baseDisplayConfig(self)
      return declaredFiltersOf(base.filter, declaredBasesFilterOf(base))
    },
    /**
     * #getter
     * The whole-window row order: `sort`'s type, or `position` under a column
     * sort, which lays the reads off its column out by start (a tier-2
     * relayout).
     */
    get layoutOrder(): LayoutOrder {
      return sortOf(self.configuration.sort, refName => refName).layoutOrder
    },
    /**
     * #getter
     * The `facet` object as written, undefined while ungrouped. The worker
     * partitions one fetch into a section per value of its field.
     */
    get facet(): Facet | undefined {
      return facetSettingOf({
        field: getConf(self, ['facet', 'field']),
        sort: getConf(self, ['facet', 'sort']),
      })
    },
  }
}

export function configSlotActions(self: ConfigSlotSelf) {
  function setFilterFields(patch: FieldsPatch) {
    setConf(
      self.configuration,
      'filter',
      withFields(writtenFilterOf(self.configuration), patch),
    )
  }
  return {
    /**
     * #action
     * Replaces the entries on each field the patch names, `undefined`
     * returning a field to its defaults; every other field keeps what was
     * written.
     */
    setFilterFields,

    /**
     * #action
     * Writes the height the track has before the switch, so an unset `height`
     * resolving off `pileup.show` does not resize the track now or on reload.
     * The panels of a breakpoint split view share the slot and each opened at
     * its own height, so there nothing is written, and hiding gives the room
     * back.
     */
    setShowPileup(show: boolean) {
      if (!inJunctionReadingView(self)) {
        setConf(
          self,
          'height',
          resolvedTrackHeight(
            getConf(self, 'height'),
            getConf(self, ['pileup', 'show']),
          ),
        )
      }
      setConf(self, ['pileup', 'show'], show)
    },

    /**
     * #action
     */
    setShowMismatches(show: boolean) {
      setConf(self, ['pileup', 'mismatches', 'show'], show)
    },

    /**
     * #action
     */
    setShowSoftClips(value: boolean) {
      setConf(self, ['pileup', 'softclips', 'show'], value)
    },

    /**
     * #action
     * A main-thread tier-2/4 setting, not in `rpcProps`: toggling never
     * refetches.
     */
    setShowConnectors(flag: boolean) {
      setConf(self, ['pileup', 'connectors', 'show'], flag)
    },

    /**
     * #action
     * Writes `field` and `value`, so a written domain and range survive the
     * fade being turned off and on. Unset draws every mismatch opaque, as
     * the constant `1`, since an unwritten opacity fades by `baseQuality`.
     */
    setMismatchOpacityField(field?: MismatchOpacityField) {
      setConf(self, [...MISMATCH_OPACITY, 'field'], field)
      setConf(
        self,
        [...MISMATCH_OPACITY, 'value'],
        field === undefined ? 1 : undefined,
      )
    },

    /**
     * #action
     * Writes `junctions.show` alone. Without the coverage band the arcs draw
     * in a separate strip (`effectiveJunctionsPlacement`).
     */
    setShowJunctions(show: boolean) {
      setConf(requireReadsConf(self), ['junctions', 'show'], show)
    },

    /**
     * #action
     */
    setJunctionsPlacement(placement: JunctionsPlacement) {
      setConf(requireReadsConf(self), ['junctions', 'placement'], placement)
    },

    /**
     * #action
     */
    setShowJunctionLabels(show: boolean) {
      setConf(requireReadsConf(self), ['junctions', 'labels', 'show'], show)
    },

    /**
     * #action
     */
    setJunctionFilter(patch: JunctionFilterPatch) {
      requireReadsConf(self)
      setFilterFields(
        junctionEntries(patch, writtenFilterOf(self.configuration)),
      )
    },

    /**
     * #action
     * What the "Per-read arcs" and "Read cloud" checkboxes write: 'off' hides the
     * band and keeps its mark for the way back.
     */
    setDrawnReadConnections(mode: ReadConnectionsMode) {
      if (mode === 'off') {
        setConf(self, ['readConnections', 'show'], false)
      } else {
        setConf(self, ['readConnections', 'mark', 'type'], mode)
        setConf(self, ['readConnections', 'show'], true)
      }
    },

    /**
     * #action
     */
    setReadConnectionsPlacement(placement: ReadConnectionsPlacement) {
      setConf(self, ['readConnections', 'placement'], placement)
    },

    /**
     * #action
     * Stroke a one-read connection `width` px, keeping the written field,
     * scale type and range ratio, or a constant width; undefined returns to
     * the default 1 px.
     */
    setReadConnectionsStrokeWidth(width?: number) {
      setConf(
        self,
        ['readConnections', 'encoding', 'strokeWidth'],
        width === undefined
          ? {}
          : strokeWidthWithBase(
              strokeWidthSettingOf(self.configuration.readConnections),
              width,
            ),
      )
    },

    /**
     * #action
     * A value matching the drawn mark's own default is left unwritten, so
     * only a departure from it carries across a switch of mark.
     */
    setShowOrdinaryPairs(show?: boolean) {
      const cloud =
        getConf(self, ['readConnections', 'mark', 'type']) === 'rule'
      setConf(
        self,
        ['readConnections', 'ordinaryPairs', 'show'],
        show === ordinaryPairsShown(undefined, cloud) ? undefined : show,
      )
    },

    /**
     * #action
     */
    setConnectionFilter(patch: Partial<ConnectionFilter>) {
      setFilterFields(
        connectionEntries(patch, writtenFilterOf(self.configuration)),
      )
    },
  }
}
