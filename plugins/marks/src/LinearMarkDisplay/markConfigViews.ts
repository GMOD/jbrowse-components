import { getConf } from '@jbrowse/core/configuration'
import { baseDisplayConfig } from '@jbrowse/core/util/baseDisplayConfig'
import { IDENTITY_SCALE } from '@jbrowse/core/util/colorScale'
import { groupKeySpaceOf } from '@jbrowse/core/util/groupKeys'
import { DEFAULT_MARK_COLOR } from '@jbrowse/core/util/markEncoding'
import { FIT_ROWS } from '@jbrowse/core/util/resolveRowHeight'
import {
  colorSettingOf,
  featureColorEncoding,
} from '@jbrowse/display-kit/colorConfigSchema'
import { facetSettingOf } from '@jbrowse/display-kit/facetConfigSchema'
import { stableIdentityComputed } from '@jbrowse/display-kit/stableIdentityComputed'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import { paintedColorNode, saysColor } from './inheritedColor.ts'
import { markColorsOf } from './markColor.ts'
import { buildMarkList, markDrawsAt } from './markList.ts'
import { rowAttributesOf } from './markPlot.ts'
import { plotSplitOf } from './markProblems.ts'
import {
  filterStepsOf,
  lastBinEdges,
  layerRequestsOf,
  markChannelsOf,
  markEntryOf,
  markStepListsOf,
  stepsOf,
  withRootLane,
} from './markRequest.ts'
import { markSizePx, pxChannelOf } from './markSpecs.ts'
import {
  DEFAULT_HEIGHT_BAND,
  DEFAULT_POINT_DIAMETER_PX,
  markDefOf,
  markTypeOf,
} from './markVocabulary.ts'
import { compileRowGroups, tagRowGroups } from './rowGroups.ts'

import type {
  LinearMarkDisplayConfig,
  MarkConfig,
  MarkTransformStepConfig,
  MarkType,
} from './configSchema.ts'
import type { ColorSource, HiddenCategory } from './markColor.ts'
import type { MarkEntry, TextMarkEntry } from './markList.ts'
import type { MarkDefSnapshot } from './markVocabulary.ts'
import type { RowGroup } from './rowGroups.ts'
import type { StepChannels } from './stepChannels.ts'
import type {
  FacetSpec,
  LayerRequest,
  MarkEncoding,
  TransformStep,
} from '@jbrowse/core/util/markEncoding'
import type { RowStep } from '@jbrowse/core/util/resolveRowHeight'
import type { FacetSetting } from '@jbrowse/display-kit/facetConfigSchema'
import type { RowBanding, Row } from '@jbrowse/tree-sidebar'

// A mark's px, its `encoding.size` or `encoding.strokeWidth` number by its
// type, or its type's default where none is written.
export function markSizeOf({
  mark,
  encoding,
}: Pick<MarkConfig, 'mark' | 'encoding'>) {
  const px = pxChannelOf(mark.type)
  return markSizePx(mark.type, px && encoding[px].value)
}

/**
 * A span with a height: one at band 0 draws a line, as a spliced feature's
 * does under its blocks, and Row height leaves it a line.
 */
export function isSizedRect({ mark }: Pick<MarkConfig, 'mark'>) {
  return mark.type === 'rect' && mark.height.band > 0
}

/** The marks at the view's zoom: which draw. */
export interface MarkView {
  visible: boolean[]
}

/** What every mark views function reads first: the display's config. */
export interface MarkConfHost {
  configuration: LinearMarkDisplayConfig
  adapterConfig: Record<string, unknown>
}

/** What a mark host reads off its view: the zoom. */
export interface MarkZoomHost {
  host: { bpPerPx: number }
}

/** The mark display's reads of its config alone. */
export function markConfigViews(self: MarkConfHost) {
  return {
    /**
     * #getter
     * The declared marks' types, in draw order.
     */
    get markTypes(): MarkType[] {
      return self.configuration.marks.map(m => m.mark.type)
    },
    /**
     * #getter
     * The `facet` object as written, or undefined while unfaceted.
     */
    get declaredFacet(): FacetSetting | undefined {
      return facetSettingOf({
        field: getConf(self, ['facet', 'field']),
        sort: getConf(self, ['facet', 'sort']),
      })
    },
    /**
     * #getter
     * The `rows.groups` entries, each slot filled in.
     */
    get rowGroups(): RowGroup[] {
      return getSnapshot<Partial<RowGroup>[]>(
        self.configuration.rows.groups,
      ).map(({ match = '', group = '' }) => ({ match, group }))
    },
    /**
     * #getter
     * The fields a row has besides its name, which a facet bands the
     * rows by: `group` where `rows.groups` declares groups. Config alone, so
     * whether a facet bands or splits is known before a feature loads.
     */
    get rowAttributeFields(): readonly string[] {
      return rowAttributesOf(self.configuration)
    },
    /**
     * #getter
     * Whether the adapter has a samples table, whose columns a facet bands the
     * rows by. Config alone, as `rowAttributeFields` is.
     */
    get hasSamplesTable(): boolean {
      return !!self.adapterConfig.samplesTsvLocation
    },
    /**
     * #getter
     * Each mark's px, a point's `encoding.size` or a stroked mark's
     * `encoding.strokeWidth` number, its type's default where none is
     * written, and 0 for a bar, span or text, which draw none.
     */
    get markSizes(): number[] {
      return self.configuration.marks.map(markSizeOf)
    },
    /**
     * #getter
     * Each mark's `mark.height.band`, which a span alone reads.
     */
    get markRowProportions(): number[] {
      return self.configuration.marks.map(m => m.mark.height.band)
    },
    /**
     * #getter
     * The display's row proportion, which the Row height presets set and
     * its dialog shows: the tallest sized span's band, or undefined where no
     * span has a height, so the dialog asks for none.
     */
    get rowProportion(): number | undefined {
      const bands = self.configuration.marks
        .filter(isSizedRect)
        .map(m => m.mark.height.band)
      return bands.length > 0 ? Math.max(...bands) : undefined
    },
    /**
     * #getter
     * `rowProportion` as the config states it, before any Row height preset:
     * the menu's Fit returns to it.
     */
    get baseRowProportion(): number {
      const { marks = [] } = baseDisplayConfig(self) as {
        marks?: { mark?: MarkDefSnapshot }[]
      }
      const tallest = Math.max(
        ...marks
          .filter(entry => markTypeOf(entry) === 'rect')
          .map(entry => markDefOf(entry).height?.band ?? DEFAULT_HEIGHT_BAND),
      )
      return tallest > 0 ? tallest : DEFAULT_HEIGHT_BAND
    },
    /**
     * #getter
     * Whether any mark is a link, whose feet place through the view's
     * regions rather than the block's own range.
     */
    get hasLinkMark(): boolean {
      return self.configuration.marks.some(m => m.mark.type === 'link')
    },
    /**
     * #getter
     * The size the Point size menu shows: the first point mark's, or the
     * default where no mark is a point.
     */
    get pointSize(): number {
      const first = self.configuration.marks.find(m => m.mark.type === 'point')
      return first ? markSizeOf(first) : DEFAULT_POINT_DIAMETER_PX
    },
    /**
     * #getter
     * The steps every mark runs before its own `transform`: the
     * display's, then the facet's.
     */
    get sharedSteps(): MarkTransformStepConfig[] {
      return [
        ...self.configuration.transform,
        ...self.configuration.facet.transform,
      ]
    },
    /**
     * #getter
     */
    get origin(): number {
      return getConf(self, 'origin')
    },
    /**
     * #getter
     * The `filter` list as the worker's steps: each expression its own
     * step, and the field tests one step of predicates.
     */
    get filterSteps(): TransformStep[] {
      return filterStepsOf(self.configuration.filter)
    },
    /**
     * #getter
     * `rows.field` as written: the field each value of which takes a row.
     */
    get rowsField(): string {
      return getConf(self, ['rows', 'field'])
    },
    /**
     * #getter
     * Whether a line runs between rows, `rows.axis.grid`.
     */
    get showRowSeparators(): boolean {
      return getConf(self, ['rows', 'axis', 'grid'])
    },
    /**
     * #getter
     * Whether every other group the facet makes is tinted, `facet.shade`.
     */
    get showFacetShade(): boolean {
      return getConf(self, ['facet', 'shade'])
    },
    /**
     * #getter
     * `tooltip.show`: whether hovering a mark opens its box.
     */
    get showTooltip(): boolean {
      return getConf(self, ['tooltip', 'show'])
    },
    /**
     * #getter
     * The field naming the hovered feature on the box's first line, which
     * the worker reads into each layer's `tooltip` lane: `tooltip.field`
     * while the box shows, and empty, asking for no lane, while it does not.
     */
    get tooltipField(): string {
      return this.showTooltip ? getConf(self, ['tooltip', 'field']) : ''
    },
  }
}

type MarkConfigHost = MarkConfHost & ReturnType<typeof markConfigViews>

/** Whether the facet bands the rows, and each mark's steps and channels. */
export function markChannelViews(self: MarkConfigHost) {
  return {
    /**
     * #getter
     * How the facet and `rows` split the features, as the rule list
     * reads them (`plotSplitOf`).
     */
    get plotSplit() {
      return plotSplitOf({
        facetField: self.declaredFacet?.field,
        rowsField: self.rowsField,
        rowAttributes: self.rowAttributeFields,
        samplesTable: self.hasSamplesTable,
      })
    },
    /**
     * #getter
     * Whether the facet stacks the rows in bands: `rows` drawn and the
     * facet on a row attribute.
     */
    get bandsRows(): boolean {
      return this.plotSplit.bandsRows
    },
    /**
     * #getter
     * The steps that run before each mark's encode, in order: the
     * display's, the facet's, then the mark's own.
     */
    get markStepLists(): MarkTransformStepConfig[][] {
      return markStepListsOf(self.configuration.marks, self.sharedSteps)
    },
    /**
     * #getter
     * The channels each mark's steps fill where its encoding leaves them
     * unwritten.
     */
    get markChannels(): StepChannels[] {
      return markChannelsOf(self.configuration.marks, self.sharedSteps)
    },
  }
}

/** What {@link markFacetViews} reads beside the config. */
export type MarkChannelHost = MarkConfigHost &
  ReturnType<typeof markChannelViews> &
  MarkZoomHost & {
    hiddenCategories: readonly HiddenCategory[] | undefined
    unsetColor: ColorSource | undefined
  }

/**
 * The facet the worker splits by, each mark's entry and color, and the
 * worker's layer requests.
 */
export function markFacetViews(self: MarkChannelHost) {
  const requestsAt = (bpPerPx: number | undefined) =>
    layerRequestsOf(
      self.configuration.marks,
      self.markChannels,
      bpPerPx,
      self.sharedSteps,
      self.configuration.encoding.color,
      self.unsetColor,
      self.tooltipField,
    )
  // Identity-stable, since the plot's body reads it through `encodings` and
  // re-renders on a new one: the zoom only moves an `auto` bin's step, so a
  // frame that moves none hands back the same requests.
  const layerRequests = stableIdentityComputed(() =>
    requestsAt(self.host.bpPerPx),
  )
  // The same requests with no zoom to resolve an `auto` bin at, which reads
  // no `bpPerPx` at all, so the settings fetch key holds still through a
  // zoom gesture.
  const settingsLayerRequests = stableIdentityComputed(() =>
    requestsAt(undefined),
  )
  return {
    /**
     * #getter
     * The facet the worker splits the features into sections by:
     * `declaredFacet`, unless it bands the rows, which are split by
     * `rows` alone and banded here.
     */
    get facet(): FacetSetting | undefined {
      return self.plotSplit.faceted ? self.declaredFacet : undefined
    },
    /**
     * #getter
     * Each mark's type and zoom range, what the mark list is built from.
     */
    get markEntries(): MarkEntry[] {
      const { markChannels } = self
      return self.configuration.marks.map((m, i) =>
        markEntryOf(m, markChannels[i]!),
      )
    },
    /**
     * #getter
     * Where each mark's color comes from (`markColor.ts`), read from the
     * config alone, so editing a color recolors the loaded regions
     * rather than fetching them again.
     */
    get markColors(): ColorSource[] {
      return markColorsOf(
        self.configuration.marks,
        self.markChannels,
        self,
        self.hiddenCategories,
        self.configuration.encoding.color,
        self.unsetColor,
      )
    },
    /**
     * #getter
     * Which marks paint each row in the row's color: a mark naming no color
     * under a display naming none, and a categorical color over the rows'
     * own field (ADR-251).
     */
    get marksTakingRowColor(): boolean[] {
      const { marks, encoding } = self.configuration
      const declared = saysColor(encoding.color)
      return marks.map((m, i) => {
        const source = this.markColors[i]
        return (
          (!declared && !saysColor(m.encoding.color)) ||
          (source?.kind === 'categories' &&
            source.encoding.field === self.rowsField)
        )
      })
    },
    /**
     * #getter
     * The color a row with none of its own draws in, for the row arrangement
     * drawer's swatch: the default mark color where some mark names no color
     * under a display naming none, and none where the file's colors or a
     * scale paint.
     */
    get uncoloredRowColor(): string | undefined {
      const { marks, encoding } = self.configuration
      return self.unsetColor === undefined &&
        !saysColor(encoding.color) &&
        marks.some(m => !saysColor(m.encoding.color))
        ? DEFAULT_MARK_COLOR
        : undefined
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: while some mark takes the row's color.
     */
    get rowColorPaintsMarks(): boolean {
      return this.marksTakingRowColor.includes(true)
    },
    /**
     * #getter
     * The facet's own steps as the worker takes them, run over each section
     * before any mark's; where the facet does not do the splitting — it names
     * no field, or it bands the rows `rows` draws — they run after the
     * display's own steps and before the split.
     */
    get facetSteps(): TransformStep[] {
      return stepsOf(
        self.configuration.facet.transform,
        self.host.bpPerPx,
        lastBinEdges(self.configuration.transform),
      )
    },
    /**
     * #getter
     * The facet's steps as the settings fetch key states them: the same
     * steps with an `auto` bin's width left to the zoom tier.
     */
    get settingsFacetSteps(): TransformStep[] {
      return stepsOf(
        self.configuration.facet.transform,
        undefined,
        lastBinEdges(self.configuration.transform),
      )
    },
    /**
     * #getter
     * The worker request, one layer per mark: its encoding and the lanes
     * its type reads. Every mark is sent, the one outside its zoom range
     * included, so the worker encodes a layer the view will not draw:
     * measured at 280 ns a feature, 28 ms per 100,000, for the excluded
     * half of the default multiscale pair (`encodeFeatures.bench.ts`, the
     * pair table), against a parse in the hundreds of milliseconds. An
     * empty slot for it would make the zoom a fetch input and refetch the
     * pair on every crossing, so there is none (ADR-112). Its `auto` bin
     * resolves at the bound it next draws at, so a zoom outside its range
     * refetches nothing.
     */
    get layerRequests(): LayerRequest[] {
      return layerRequests.get()
    },
    /**
     * #getter
     * The layer requests as the settings fetch key states them: each `auto`
     * bin's width left to the zoom tier, which states the resolved one, so a
     * rung the reader zooms across never reads as a settings change.
     */
    get settingsLayerRequests(): LayerRequest[] {
      return settingsLayerRequests.get()
    },
  }
}

type MarkFacetHost = MarkChannelHost & ReturnType<typeof markFacetViews>

/**
 * What the facet and the mark entries decide: the hidden sections' key
 * space, the text layer's entries, which marks draw at this zoom, and
 * whether the display draws rows.
 */
export function markEntryViews(self: MarkFacetHost) {
  const markView = stableIdentityComputed((): MarkView => {
    const { bpPerPx } = self.host
    return {
      visible: self.markEntries.map(entry => markDrawsAt(entry, bpPerPx)),
    }
  })
  return {
    /**
     * #getter
     * `HiddenGroupsMixin`'s hook: a section key means nothing outside the
     * facet that issued it, so moving the field drops what was hidden.
     */
    get groupKeySpace(): string {
      return groupKeySpaceOf(self.facet)
    },
    /**
     * #getter
     * Each mark as the text layer places it: the entry with whether it
     * names a `y` and whether its color is written, a constant or a
     * scale, or paints the display's `unsetColor`. Its own getter so a
     * slot only a label reads never remakes the mark list.
     */
    get textMarkEntries(): TextMarkEntry[] {
      const { marks, encoding } = self.configuration
      return self.markEntries.map((entry, i) => {
        const painted = paintedColorNode(marks[i]!, encoding.color)
        const color = colorSettingOf(painted)
        return {
          ...entry,
          ownColor:
            featureColorEncoding(color) !== undefined ||
            color.scale.type === IDENTITY_SCALE ||
            (self.unsetColor !== undefined && !saysColor(painted)),
        }
      })
    },
    /**
     * #getter
     * The marks at the view's zoom: whether each draws, inside its
     * `minBpPerPx`..`maxBpPerPx` range where 0 is no bound.
     */
    get markView(): MarkView {
      return markView.get()
    },
    /**
     * #getter
     * The declared marks' encodings, as the worker takes them.
     */
    get encodings(): MarkEncoding[] {
      return self.layerRequests.map(request => request.encoding)
    },
    /**
     * #getter
     * The mark list the marks declare — one `defineMark` per config entry
     * with a shape, reading `layers[markIndex]`, off outside its zoom range.
     * A text mark has no shape and is the text layer's, so the list is
     * shorter than `marks` where one is declared. Recomputed only when the
     * entries move, so the component can key its backend factory on it.
     */
    get markList() {
      return buildMarkList(self.markEntries)
    },
    /**
     * #getter
     * Whether the display draws one row per value: a `rows` field and no
     * `facet` splitting the features, which draws in the rows' place.
     */
    get drawsRows(): boolean {
      return self.plotSplit.drawsRows
    },
    /**
     * #getter
     * The `rows.groups` entries whose `match` compiles.
     */
    get rowGroupMatchers() {
      return compileRowGroups(self.rowGroups)
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the facet's bands where it bands the
     * rows, its `sort` first and then the `rows.groups` groups in the order
     * they are declared.
     */
    get rowBanding(): RowBanding | undefined {
      const facet = self.declaredFacet
      return self.bandsRows && facet
        ? {
            field: facet.field,
            sort: [...facet.sort, ...self.rowGroups.map(g => g.group)],
          }
        : undefined
    },
  }
}

/** What {@link markRowsViews} reads beside the entries. */
export type MarkEntryHost = MarkFacetHost &
  ReturnType<typeof markEntryViews> & { rowStep: RowStep }

/**
 * The row step drawn, the field the worker splits on, the rows tagged with
 * their groups, the marks drawing at this zoom and the worker's request.
 */
export function markRowsViews(self: MarkEntryHost) {
  return {
    /**
     * #getter
     * The `rows.step` the drawn rows take: `rows.step` while the display
     * draws rows, else fit, since a facet's bands have no scroll to reach
     * past the plot's foot.
     */
    get drawnRowStep(): RowStep {
      return self.drawsRows ? self.rowStep : FIT_ROWS
    },
    /**
     * #getter
     * The field the worker splits the features on: the facet's, else the
     * rows'. One split serves both, so `rows` sends it as `facet`.
     */
    get splitField(): string | undefined {
      return self.plotSplit.split
    },
    /**
     * #method
     * `TreeSidebarMixin`'s hook: each row tagged with the group of the
     * first `rows.groups` entry its name matches.
     */
    expandRows(rows: Row[]): Row[] {
      return tagRowGroups(rows, self.rowGroupMatchers)
    },
    /**
     * #getter
     * Every mark drawing at this zoom, in list order: what folds into the y
     * domain and what the plot's inset and row count are read from.
     */
    get drawingMarkIndices(): number[] {
      const { visible } = self.markView
      return self.markTypes.flatMap((_, i) => (visible[i] ? [i] : []))
    },
  }
}

/** What {@link markRequestViews} reads. */
export type MarkRowsHost = MarkEntryHost & ReturnType<typeof markRowsViews>

/**
 * The plot a fetch sends, beside the adapter and the region: one layer per
 * mark, the steps shared ahead of them all, and the field the features are
 * split by.
 */
export interface PlotRequest {
  layers: LayerRequest[]
  transform: TransformStep[]
  facet?: FacetSpec
}

/** The plot as the worker reads it. */
export function markRequestViews(self: MarkRowsHost) {
  // The two requests below differ in one thing, whether an `auto` bin's width
  // is resolved, so the assembly is written once and handed each one's layers
  // and facet steps.
  const requestOf = (
    layers: LayerRequest[],
    transform: TransformStep[],
    facetSteps: TransformStep[],
  ): PlotRequest => {
    const field = self.splitField
    return withRootLane({
      layers,
      transform: [
        ...self.filterSteps,
        ...transform,
        ...(self.facet ? [] : facetSteps),
      ],
      ...(field === undefined
        ? {}
        : {
            facet: {
              field,
              ...(self.facet && facetSteps.length > 0
                ? { transform: facetSteps }
                : {}),
            },
          }),
    })
  }
  // Computed, and identity-stable with it: `regionHasData` reads the request
  // for every block the fetch plan covers and `dataCurrent` reads it again,
  // and the zoom tier is snapshotted off it.
  const plotRequest = stableIdentityComputed(() =>
    requestOf(
      self.layerRequests,
      stepsOf(self.configuration.transform, self.host.bpPerPx),
      self.facetSteps,
    ),
  )
  const settingsPlotRequest = stableIdentityComputed(() =>
    requestOf(
      self.settingsLayerRequests,
      stepsOf(self.configuration.transform, undefined),
      self.settingsFacetSteps,
    ),
  )
  return {
    /**
     * #method
     * The plot as the worker reads it: each mark's encoding and lanes, and
     * the filters as transform steps. Every field and expression the plot
     * names is in it, and `adapterOptions` is not, so a display may
     * derive its options from what the plot reads.
     *
     * Every `auto` bin is resolved at this zoom, which is why the fetch
     * states it through `zoomFetchArgs` and keys the settings tier on
     * `settingsPlotRequest` instead.
     */
    plotRequest(): PlotRequest {
      return plotRequest.get()
    },
    /**
     * #method
     * The plot as the fetch's settings tier states it: the same request with
     * every `auto` bin's width left to the zoom tier, and so the same from
     * one end of a zoom gesture to the other. Never sent — the call spreads
     * `zoomFetchArgs()` over it, which states each resolved width.
     */
    settingsPlotRequest(): PlotRequest {
      return settingsPlotRequest.get()
    },
  }
}
