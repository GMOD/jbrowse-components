import { getConf } from '@jbrowse/core/configuration'
import { annotationPaletteColorAt } from '@jbrowse/core/ui/colors'
import { capitalizeFirst } from '@jbrowse/core/util'
import { predicatesOf } from '@jbrowse/core/util/fieldPredicate'
import { groupKeyComparator } from '@jbrowse/core/util/groupKeys'

import {
  annotationColumn,
  rowAnnotationScales,
} from '../color/rowAnnotations.ts'
import {
  liftRowColor,
  pinnedColorsOf,
  rowAnnotationSettingOf,
  rowColorSettingOf,
} from '../color/rowColorChoice.ts'
import { ROW_COLOR_SCALE_ID, rowColorKeyEntries } from '../color/rowColorKey.ts'
import { rowColorFieldViews } from '../color/rowColorViews.ts'
import {
  dealValueColors,
  namedValueColors,
  resolveRowColors,
  withPinnedColors,
  withRowColors,
} from '../color/rowColors.ts'
import { rowColumnLabelsHeight } from '../sidebar/rowLabelsBoxWidth.ts'
import { SIDEBAR_HINT_LINE_PX } from '../sidebar/treeSidebarGeometry.ts'
import { computeClusterHierarchy } from '../tree/hierarchy.ts'
import {
  cutTree,
  leafNames,
  leavesToRows,
  readNewick,
  rotateTree,
  treeLists,
} from '../tree/newick.ts'
import { arrangeRows, placedRows, rowAliasOver } from './arrangeRows.ts'
import { bandRows } from './bandRows.ts'
import { narrowRows, narrows } from './narrowRows.ts'
import { rowFieldValue } from './rowFields.ts'

import type { ClusterProvenance } from '../clustering/clusterProvenance.ts'
import type {
  RowAnnotationDeal,
  RowAnnotationDrawn,
  RowAnnotationSetting,
} from '../color/rowAnnotations.ts'
import type { RowColorSnapshot } from '../color/rowColorChoice.ts'
import type { RowColorKeyInputs } from '../color/rowColorKey.ts'
import type { RowColorSetting } from '../color/rowColors.ts'
import type { SvgSidebarProps } from '../sidebar/svgSidebarWidth.ts'
import type {
  ClusterHierarchyNode,
  ClusterNodeData,
  RowAnnotationColumn,
  LabelledRow,
  Row,
} from '../types.ts'
import type { RowAlias, RowParent } from './arrangeRows.ts'
import type { RowBand, RowBanding } from './bandRows.ts'
import type { RowNarrowing } from './narrowRows.ts'
import type { ConfigModelForFields } from '@jbrowse/core/configuration'
import type { CategoricalScale } from '@jbrowse/core/ui/colorScale'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { SvgControlsStrip } from '@jbrowse/display-kit/renderDisplaySvg'
import type { rowArrangementConfigSchema } from '@jbrowse/display-kit/rowArrangementConfigSchema'
import type { IModelType, ModelProperties } from '@jbrowse/mobx-state-tree'

/**
 * The `rows` every display composing `TreeSidebarMixin` declares: MAF's
 * field-less `RowArrangement`, or a `Rows` adding `field` and the axis `grid`
 * to it.
 */
export type TreeSidebarConfigModel = ConfigModelForFields<{
  rows: typeof rowArrangementConfigSchema
}>

/**
 * What the row config views read: a display, or a plain host carrying a
 * display's config.
 */
export interface TreeSidebarRowsConfigHost {
  configuration: TreeSidebarConfigModel
}

/**
 * The arrangement members the rows are derived from, read off the display's
 * `rows` config.
 */
export function treeSidebarRowsConfigViews(self: TreeSidebarRowsConfigHost) {
  return {
    /**
     * #getter
     * The row order, `rows.sort`: the rows it names lead, in its order,
     * and the rest follow in the order they arrived in.
     */
    get rowSort(): string[] {
      return getConf(self, ['rows', 'sort'])
    },
    /**
     * #getter
     * The labels drawn in place of row names, `rows.labels`, by name.
     */
    get rowLabels(): Readonly<Record<string, string>> {
      return getConf(self, ['rows', 'labels'])
    },
    /**
     * #getter
     * The newick `rows.tree` stores, a clustering run's or one that arrived
     * as data; undefined while none is stored.
     */
    get storedRowTree(): string | undefined {
      return getConf(self, ['rows', 'tree', 'newick'])
    },
    /**
     * #getter
     * What `rowTree` was computed from, the locus and the settings; undefined
     * for a tree that arrived as data, and while no newick is stored, since
     * a provenance describes only the newick beside it.
     */
    get rowTreeProvenance(): ClusterProvenance | undefined {
      return getConf(self, ['rows', 'tree', 'newick'])
        ? getConf(self, ['rows', 'tree', 'provenance'])
        : undefined
    },
    /**
     * #getter
     * Overridable hook: the row names a focus narrows the display to,
     * `rows.kept` — a clade picked off the tree or a key row's rows — or
     * undefined while every row shows. A display that can hide its rows
     * answers undefined while they are hidden.
     */
    get rowFocus(): readonly string[] | undefined {
      const kept = getConf(self, ['rows', 'kept'])
      return kept.length ? kept : undefined
    },
    /**
     * #getter
     * Overridable hook: `rows.hidden`, the rows hidden by name.
     */
    get rowHidden(): readonly string[] {
      return getConf(self, ['rows', 'hidden'])
    },
    /**
     * #getter
     * Overridable hook: `rows.filter`, the predicates over row attributes
     * a row must pass to show. A display that can hide its rows answers
     * none while they are hidden.
     */
    get rowFilter(): readonly FieldPredicate[] {
      return predicatesOf(self.configuration.rows.filter)
    },
    /**
     * #getter
     * The `rows.color` object: the row field whose values take colors,
     * `name` where it names none, and the values with an assigned color.
     */
    get rowColorChannel(): RowColorSetting {
      return rowColorSettingOf(self.configuration.rows.color)
    },
    /**
     * #getter
     * The colors pinned on rows, `rows.colors`, by name.
     */
    get rowColorPins(): ReadonlyMap<string, string> {
      return pinnedColorsOf(getConf(self, ['rows', 'colors']))
    },
    /**
     * #getter
     * The row attribute `rows.subtitle` names, drawn after each row's
     * label; '' for none.
     */
    get rowSubtitleField(): string {
      return getConf(self, ['rows', 'subtitle'])
    },
    /**
     * #getter
     * The `rows.annotations` channels drawn, in the order listed, each read
     * as `rowColorChannel` reads `rows.color`: none while the row labels
     * they draw beside are hidden, never one on `name`, which the labels
     * already show, and none on the `rows.color` field, whose column the
     * row color already draws. Each keeps its `position` in the list.
     */
    get rowAnnotationChannels(): RowAnnotationSetting[] {
      return getConf(self, ['rows', 'axis', 'labels'])
        ? self.configuration.rows.annotations
            .map((annotation, position) =>
              rowAnnotationSettingOf(annotation, position),
            )
            .filter(
              setting =>
                setting.field !== 'name' &&
                setting.field !== this.rowColorChannel.field,
            )
        : []
    },
  }
}

/**
 * The hooks the row views read, at what a display that overrides none
 * answers.
 */
export function treeSidebarRowHookDefaults<S extends Row>() {
  return {
    /**
     * #getter
     * Overridable hook, which every display overrides: the rows as the data
     * reports them, before any arrangement. A getter, and a stable-identity
     * one wherever the rows come off region payloads, so a refetch of the
     * same rows re-derives nothing.
     */
    get discoveredRows(): S[] {
      return []
    },
    /**
     * #getter
     * Overridable hook: the row fields that are display plumbing, which the
     * arrangement drawer never lists as a column nor `rowColorFields` as an
     * attribute to color by.
     */
    get internalRowFields(): readonly string[] {
      return []
    },
    /**
     * #getter
     * Overridable hook: the guide tree the display's adapter supplies, as
     * newick, which arranges the rows where `rows.tree` stores none. It never
     * enters `rows.tree`, since the adapter re-supplies it on every load.
     * `undefined` by default.
     */
    get guideTreeNewick(): string | undefined {
      return undefined
    },
    /**
     * #method
     * Overridable hook: the row `row` refines, read off the row itself, for
     * a display whose rows stand for something named by another name (a
     * variant display's haplotype row refines its sample, a MAF copy row
     * its species), and what its label adds to that row's. An order, a
     * label, a color and a focus written against the parent reach every row
     * refining it. Undefined by default.
     */
    rowParent(_row: S): RowParent | undefined {
      return undefined
    },
    /**
     * #getter
     * Overridable hook: the rows a finer field would draw, each refining a
     * drawn row (`rowParent`), so an order or a focus naming one reaches
     * the row it refines: a sample-mode variant display's haplotype rows.
     * Empty by default.
     */
    get finerRows(): S[] {
      return []
    },
    /**
     * #getter
     * Overridable hook: the field the rows stack in bands by and the
     * bands listed first, or undefined, the default, for no bands.
     */
    get rowBanding(): RowBanding | undefined {
      return undefined
    },
    /**
     * #method
     * Overridable hook: the discovered rows as the rows drawn, the rows
     * themselves by default; a variant display's phased mode expands each
     * sample to its haplotypes.
     */
    expandRows(rows: S[]): S[] {
      return rows
    },
    /**
     * #getter
     * Overridable hook: whether the rows share one panel, so nothing but
     * color tells them apart. False by default.
     */
    get sharesPanel(): boolean {
      return false
    },
    /**
     * #getter
     * Overridable hook: whether a row's color paints its data marks, which
     * holds while nothing else colors them. True by default.
     */
    get rowColorPaintsMarks(): boolean {
      return true
    },
    /**
     * #getter
     * Overridable hook: whether the display draws the `rows.annotations`
     * columns beside its row labels at all, true by default; off where it
     * names no row, as a one-row wiggle track does. The columns, their
     * labels' lines and their keys all read it, through
     * `rowAnnotationColumns`.
     */
    get drawsRowAnnotations(): boolean {
      return true
    },
    /**
     * #getter
     * Overridable hook: what one row is called, which titles the row color
     * key where it lists the rows by name in a shared panel. "Row" by
     * default, which only a display that shares a panel would
     * show; a wiggle overlay's rows are subtracks.
     */
    get rowNoun(): string {
      return 'Row'
    },
    /**
     * #getter
     * Overridable hook: the px of bands, an axis inset or anything else the
     * display stacks above its rows, 0 by default.
     */
    get rowsHeaderHeight(): number {
      return 0
    },
    /**
     * #getter
     * Overridable hook: the px at the foot of `rowsHeaderHeight`, directly
     * above the focus chip's line, holding only controls, which an export
     * leaves out with that line. 0 by default.
     */
    get rowsHeaderControlsHeight(): number {
      return 0
    },
    /**
     * #method
     * Overridable hook: the values of the row field `field` the config
     * declares, which the palette deals first, in this order, whether or
     * not a loaded row carries them, so a row arriving later moves no
     * color. Empty by default.
     */
    rowColorDeclaredValues(_field: string): readonly string[] {
      return []
    },
    /**
     * #getter
     * Overridable hook: whether the track lists its rows before any region
     * loads (a VCF's samples, a multi-wiggle's subtracks), so a `rows.kept`
     * name no row has is a typo worth naming. False by default, for rows
     * found per window.
     */
    get rowsListedUpFront(): boolean {
      return false
    },
    /**
     * #method
     * Overridable hook: whether a row the narrowing leaves is drawn, true by
     * default. MAF leaves out its reference row while that is hidden, so
     * whatever keeps a narrowing from emptying the track counts these.
     */
    drawsRow(_row: { name: string }): boolean {
      return true
    },
    /**
     * #method
     * Overridable hook: whether a row named `name` exists only at some
     * loci even where the track lists its rows, so a `rows.kept` name
     * missing here is no typo: MAF's copy rows (`mm10~2`). False by
     * default.
     */
    rowFoundAtSomeLoci(_name: string): boolean {
      return false
    },
  }
}

/**
 * What the row views read off their host: the `rows` config and the hooks,
 * a display's overrides where it has them.
 */
export type TreeSidebarRowInputs<S extends Row> = ReturnType<
  typeof treeSidebarRowsConfigViews
> &
  ReturnType<typeof treeSidebarRowHookDefaults<S>>

type ArrangementInputsHost<S extends Row> = TreeSidebarRowInputs<S> &
  ReturnType<typeof rowArrangementInputViews<S>>
type ArrangedRowsHost<S extends Row> = ArrangementInputsHost<S> &
  ReturnType<typeof arrangedRowViews<S>>
type BandedRowsHost<S extends Row> = ArrangedRowsHost<S> &
  ReturnType<typeof bandedRowViews<S>>

/**
 * What arranging the rows reads, off the hooks and the config alone: the rows
 * at the granularity drawn and the names they answer to, the trees and the
 * order they give, the band a row stacks in, and the color deals. A layer of
 * its own because `rowAlias`, `rowOrder` and `rowBand` are hooks, which the
 * layers after it read through `self`.
 */
export function rowArrangementInputViews<S extends Row>(
  self: TreeSidebarRowInputs<S>,
) {
  return {
    /**
     * #getter
     * `discoveredRows` through `expandRows`: the rows at the granularity
     * drawn, before any arrangement.
     */
    get expandedRows(): S[] {
      return self.expandRows(self.discoveredRows)
    },
    /**
     * #method
     * Overridable hook: the band a row stacks in while `rowBanding` is set,
     * by default its value of the banding field, '' for none.
     */
    rowBand(row: S): string {
      const banding = self.rowBanding
      return banding ? rowFieldValue(row, banding.field) : ''
    },
    /**
     * #getter
     * Overridable hook: the name each row also answers to, read off
     * `rowParent`: a refining row its parent's, and a `finerRows` row the
     * drawn row it refines. Undefined while no row refines another. MAF
     * reads it off a copy row's name instead, since a copy exists at some
     * loci only and a stored name must answer where no block aligns it.
     */
    get rowAlias(): RowAlias | undefined {
      return rowAliasOver(this.expandedRows, self.finerRows, row =>
        self.rowParent(row),
      )
    },
    /**
     * #getter
     * The rows a tree leaf named `leaf` stands for: the row of that name, then
     * the rows refining it (`rowParent`), as a sample leaf stands for its
     * haplotype rows and a species leaf for the species and its copies; else
     * the row that `leaf` refines, as a haplotype leaf stands for its sample's.
     */
    get rowsOfLeaf(): (leaf: string) => readonly string[] {
      const rows = this.expandedRows
      const alias = this.rowAlias
      const drawn = new Set(rows.map(row => row.name))
      const refining = Map.groupBy(rows, row => self.rowParent(row)?.name)
      return leaf => {
        const refined = (refining.get(leaf) ?? []).map(row => row.name)
        const onto = alias?.(leaf)
        return drawn.has(leaf)
          ? [leaf, ...refined]
          : refined.length > 0
            ? refined
            : onto !== undefined && drawn.has(onto)
              ? [onto]
              : []
      }
    },
    /**
     * #getter
     * The tree the rows have, read once off its newick, or why it does not
     * read, which `rowTreeNotices` says: `rows.tree`, else the adapter's guide
     * tree.
     */
    get treeRead(): {
      newick?: string
      tree?: ClusterNodeData
      problem?: string
    } {
      const newick = self.storedRowTree ?? self.guideTreeNewick
      return newick ? { newick, ...readNewick(newick) } : {}
    },
    /**
     * #getter
     * The newick of the tree the rows have, whether or not it draws: what
     * the menus offer the tree's toggles on. Undefined for one that does not
     * read.
     */
    get rowTree(): string | undefined {
      const { newick, tree } = this.treeRead
      return tree && newick
    },
    /**
     * #getter
     * Whether the tree arrived as data, from the config or the adapter, rather
     * than from a clustering run, which leaves a provenance. A supplied tree
     * turns towards `rows.sort` and is never cleared by an order it cannot
     * list; a run's was turned as it was written, and describes that order
     * alone.
     */
    get treeIsSupplied(): boolean {
      return !!this.rowTree && !self.rowTreeProvenance
    },
    /**
     * #getter
     * What `rows.sort` places, in its order: the rows, and the leaves no
     * loaded row has, so a row coming into view neither turns the tree nor
     * hides it.
     */
    get sortedRowNames(): readonly string[] {
      const { tree } = this.treeRead
      const absent = (tree ? leafNames(tree) : []).filter(
        leaf => this.rowsOfLeaf(leaf).length === 0,
      )
      return placedRows(
        [...this.expandedRows, ...absent.map(name => ({ name }))],
        self.rowSort,
        this.rowAlias,
      )
    },
    /**
     * #getter
     * The tree that arranges the rows, over the rows its leaves stand for
     * (`rowsOfLeaf`), a supplied one turned towards `rows.sort`. None while
     * `rows.sort` holds an order no rotation of a supplied tree lists: the
     * order places the rows and the tree hides, until an order keeps its
     * clades together.
     */
    get parsedTree(): ClusterNodeData | undefined {
      const { tree } = this.treeRead
      const overRows = tree && leavesToRows(tree, this.rowsOfLeaf)
      if (!overRows || !this.treeIsSupplied) {
        return overRows
      }
      const turned = rotateTree(overRows, this.sortedRowNames)
      return treeLists(turned, this.sortedRowNames) ? turned : undefined
    },
    /**
     * #getter
     * Overridable hook: the row names in display order. A supplied tree leads
     * with its leaves, then `rows.sort` for the rows it lacks. `rows.sort`
     * alone otherwise, since a computed tree's run wrote its leaf order
     * there and a later `rows.sort` write is the reader's.
     */
    get rowOrder(): readonly string[] {
      const { parsedTree } = this
      return parsedTree && this.treeIsSupplied
        ? [...leafNames(parsedTree), ...self.rowSort]
        : self.rowSort
    },
    /**
     * #getter
     * Whether the palette deals each row a color by name: only where the
     * rows share one panel and their color paints the marks.
     */
    get rowPaletteDeals(): boolean {
      return self.sharesPanel && self.rowColorPaintsMarks
    },
    /**
     * #getter
     * `rows.color` with the pins folded in under `name`
     * (`withPinnedColors`), the shape the deal, the choice and the key
     * read.
     */
    get rowColorSetting(): RowColorSetting {
      return withPinnedColors(self.rowColorChannel, self.rowColorPins)
    },
    /**
     * #getter
     * The field that colors the rows, or '' for `name`.
     */
    get rowColorField(): string {
      const { field } = this.rowColorSetting
      return field === 'name' ? '' : field
    },
    /**
     * #getter
     * What names the row color: the title of its key and the label over
     * its column, the `rows.color` field or `rowNoun` under `name`.
     */
    get rowColorTitle(): string {
      const field = this.rowColorField
      return field ? capitalizeFirst(field) : self.rowNoun
    },
    /**
     * #getter
     * The rows the palette deals over: `expandedRows`, in the order their
     * source lists them, so no `rows.sort` (the config's or a reorder's),
     * focus or relabel recolors a row, and a tables export deals the same.
     */
    get rowColorDealRows(): readonly S[] {
      return this.expandedRows
    },
    /**
     * #method
     * The color each value takes under `setting` (`dealValueColors`),
     * which the arrangement dialog shows before it writes the setting.
     */
    dealtValueColorsFor(
      setting: RowColorSnapshot,
    ): ReadonlyMap<string, string> {
      const lifted = liftRowColor(setting)
      return dealValueColors(
        lifted,
        () => this.rowColorDealRows,
        this.rowPaletteDeals,
        self.rowColorDeclaredValues(lifted.field),
      )
    },
    /**
     * #getter
     * The color each value of the config's `rows.color` field takes,
     * in the order dealt.
     */
    get dealtValueColors(): ReadonlyMap<string, string> {
      return this.dealtValueColorsFor(this.rowColorSetting)
    },
    /**
     * #getter
     * Each `rows.annotations` entry with the color each value of its field
     * takes, dealt as `dealtValueColors` is over the rows in source order,
     * the empty value taking none, from the palette its place in
     * `rows.annotations` picks (`annotationPaletteColorAt`), so no two
     * columns and no column and the row color start on one color. None in
     * a shared panel, which stacks no rows to draw a column beside.
     */
    get rowAnnotationDeals(): RowAnnotationDeal[] {
      return self.sharesPanel
        ? []
        : self.rowAnnotationChannels.map(setting => ({
            setting,
            dealt: dealValueColors(
              setting,
              () => this.rowColorDealRows,
              this.rowPaletteDeals,
              self.rowColorDeclaredValues(setting.field),
              position => annotationPaletteColorAt(setting.position, position),
            ),
          }))
    },
  }
}

/**
 * The rows arranged, colored and narrowed, the row color's key, and whether the
 * tree draws. A layer of its own because `shownRows` is a hook, which banding
 * reads through `self`.
 */
export function arrangedRowViews<S extends Row>(
  self: ArrangementInputsHost<S>,
) {
  return {
    /**
     * #getter
     * What narrows the rows shown: `rowFilter`, `rowFocus` and `rowHidden`,
     * through `rowAlias`. The one narrowing the rows drawn, the rows a run
     * clusters, the tree, a fetch's samples and an export all read.
     */
    get rowNarrowing(): RowNarrowing {
      return {
        kept: self.rowFocus ?? [],
        hidden: self.rowHidden,
        filter: self.rowFilter,
        rowAlias: self.rowAlias,
      }
    },
    /**
     * #method
     * Overridable hook: `rows` narrowed by `narrowing`, `rowNarrowing` by
     * default. The one rule the rows shown, the tree, the notices and the
     * arrangement drawer go through. MAF narrows by its worker's.
     */
    narrowRows<T extends { name: string }>(
      rows: T[],
      narrowing?: RowNarrowing,
    ): T[] {
      return narrowRows(rows, narrowing ?? this.rowNarrowing)
    },
    /**
     * #getter
     * Each row's color, by name: its `rows.colors` entry, else its
     * `rows.color` entry, else the row's `color`, else the palette's where
     * `rowPaletteDeals`. The one answer every display paints a row's color
     * from.
     */
    get resolvedRowColors(): ReadonlyMap<string, string> {
      return resolveRowColors(
        self.expandedRows,
        self.rowColorSetting.field,
        self.dealtValueColors,
        self.rowColorPins,
        self.rowAlias,
      )
    },
    /**
     * #getter
     * The rows in the reader's arrangement, each with its resolved color
     * as `rowColor`, and with no focus or band: the list the arrangement dialog
     * edits, so a submit writes back only what the reader chose.
     * `expandedRows` itself while nothing is arranged or colored.
     */
    get arrangedRows(): S[] {
      return withRowColors(
        arrangeRows(
          self.expandedRows,
          { domain: self.rowOrder, labels: self.rowLabels },
          self,
        ),
        this.resolvedRowColors,
      )
    },
    /**
     * #getter
     * Overridable hook: `arrangedRows` narrowed to the focus, the rows a
     * clustering run clusters, and deliberately not the display's decorated
     * `drawnRows`, whose palette and band a run has no business writing back.
     */
    get shownRows(): S[] {
      return this.narrowRows(this.arrangedRows)
    },
    /**
     * #getter
     * What the row color key and its focus read of the colors.
     */
    get rowColorKeyInputs(): RowColorKeyInputs {
      const setting = self.rowColorSetting
      return {
        setting,
        named: namedValueColors(setting),
        dealt: self.dealtValueColors,
        resolved: this.resolvedRowColors,
        pinned: self.rowColorPins,
        alias: self.rowAlias,
      }
    },
    /**
     * #getter
     * The row color's key: one scale titled by the `rows.color` field, or
     * none where it has no entries. Its entries (`rowColorKeyEntries`) show
     * where the labels cannot name the colors: by a field, where a row
     * `rows.colors` pins takes an entry by its label, or by name in a
     * shared panel. By name on stacked rows the labels are the key. While
     * the rows band by the field that colors them, the entries run in the
     * order of the bands, else in the order `scale.domain` lists and then
     * sorted (`groupKeyComparator`); the colors stay as dealt.
     */
    get rowColorKeyScales(): CategoricalScale[] {
      const setting = self.rowColorSetting
      const field = self.rowColorField
      const banding = self.rowBanding
      const keyedLabels = () => {
        const labels = new Map(
          this.arrangedRows.map(row => [row.name, row.label ?? row.name]),
        )
        return rowColorKeyEntries(
          self.rowColorDealRows,
          this.rowColorKeyInputs,
          name => labels.get(name) ?? name,
          groupKeyComparator(
            banding?.field === field ? banding.sort : setting.scale.domain,
          ),
        )
      }
      const entries = field || self.sharesPanel ? keyedLabels() : []
      const rowKey: CategoricalScale = {
        kind: 'categorical',
        id: ROW_COLOR_SCALE_ID,
        title: self.rowColorTitle,
        focusesRows: true,
        entries,
      }
      return entries.length > 0 ? [rowKey] : []
    },
    /**
     * #getter
     * Whether the "Showing N of M rows" chip shows: something narrows the
     * rows, and the rows are known, so no "0 of 0" shows before the first
     * region lands.
     */
    get rowNarrowingShows(): boolean {
      return narrows(this.rowNarrowing) && self.expandedRows.length > 0
    },
    /**
     * #getter
     * The line the "Showing N of M rows" chip takes above the first row
     * while `rowNarrowingShows`, 0 otherwise.
     */
    get rowFocusLineHeight(): number {
      return this.rowNarrowingShows ? SIDEBAR_HINT_LINE_PX : 0
    },
    /**
     * #getter
     * Overridable hook: whether the dendrogram draws at all, true by
     * default; off wherever the rows it would lay against are not drawn.
     * This is the single gate: the on-screen sidebar, the SVG export,
     * `spatialIndex` (subtree hover) and the tooltip dead zone the sidebar
     * reserves all read `hierarchy`, so nothing keeps drawing or reserving
     * space when the tree is off.
     */
    get drawsTree(): boolean {
      return true
    },
  }
}

/**
 * The narrowed rows stacked in bands, and the rows drawn. A layer of its own
 * because `drawnRows` is a hook, which the drawn-row layer reads through `self`.
 */
export function bandedRowViews<S extends Row>(self: ArrangedRowsHost<S>) {
  return {
    /**
     * #getter
     * `stackedRows` and `rowBands`, from one pass over the rows.
     */
    get rowStack(): { rows: S[]; bands: readonly RowBand[] } {
      const banding = self.rowBanding
      const rows = self.shownRows
      return banding
        ? bandRows(rows, row => self.rowBand(row), banding)
        : { rows, bands: [] }
    },
    /**
     * #getter
     * `shownRows` stacked in bands by `rowBanding`, each band's rows
     * in their arranged order: the rows each display paints its palette
     * over. `shownRows` itself while nothing bands.
     */
    get stackedRows(): S[] {
      return this.rowStack.rows
    },
    /**
     * #getter
     * Each band's value, label and the rows it spans in `stackedRows`;
     * none while nothing bands.
     */
    get rowBands(): readonly RowBand[] {
      return this.rowStack.bands
    },
    /**
     * #getter
     * Overridable hook: the rows drawn, top to bottom, `stackedRows` by
     * default. MAF drops its hidden reference row.
     */
    get drawnRows(): S[] {
      return this.stackedRows
    },
  }
}

// `rows` in the order `leaves` first names them, the rows it lacks after
function arrangeByLeaves<S extends Row>(rows: S[], leaves: string[]): S[] {
  const place = new Map([...new Set(leaves)].map((name, i) => [name, i]))
  const at = (row: S) => place.get(row.name) ?? leaves.length
  return rows.toSorted((a, b) => at(a) - at(b))
}

/**
 * What reads the rows drawn: the tree and the `rows.annotations` columns beside them, the
 * row color keys, the labels over the color columns, and where the rows
 * start in the display's box.
 */
export function drawnRowViews<S extends Row>(self: BandedRowsHost<S>) {
  return {
    /**
     * #getter
     * The tree over the rows drawn: `parsedTree` cut to the leaves
     * `drawnRows` has, so a leaf no loaded row has, a row a focus or a filter
     * leaves out and one the display hides all go the one way. Undefined
     * where it keeps no leaf.
     */
    get root(): ClusterNodeData | undefined {
      const tree = self.parsedTree
      return tree && cutTree(tree, new Set(self.drawnRows.map(row => row.name)))
    },
    /**
     * #method
     * `rows`, a new order for every row, with those not drawn moved to where a
     * supplied tree has them, if some rotation of it lists the drawn ones as
     * `rows` does and none lists them all. A sort by a value on screen has none for a hidden row and
     * puts it last, which would part its clade and hide the tree.
     */
    withHiddenInClades(rows: S[]): S[] {
      const { tree } = self.treeRead
      const drawn = new Set(self.drawnRows.map(row => row.name))
      const names = rows.map(row => row.name)
      const shown = names.filter(name => drawn.has(name))
      const overRows =
        tree && self.treeIsSupplied && shown.length < names.length
          ? leavesToRows(tree, self.rowsOfLeaf)
          : undefined
      if (!overRows || treeLists(rotateTree(overRows, names), names)) {
        return rows
      }
      const turned = rotateTree(overRows, [
        ...shown,
        ...names.filter(name => !drawn.has(name)),
      ])
      return treeLists(turned, shown)
        ? arrangeByLeaves(rows, leafNames(turned))
        : rows
    },
    /**
     * #getter
     * The one decision of which `rows.annotations` columns draw: each
     * entry dealt that colors one of the rows drawn (`drawnRows`, after
     * `filter` and `kept`), while `drawsRowAnnotations`, with each drawn
     * row's color by name. The columns, the labels' lines above them and
     * the keys all read it, so none draws without the others.
     */
    get rowAnnotationColumns(): RowAnnotationDrawn[] {
      return self.drawsRowAnnotations
        ? self.rowAnnotationDeals.flatMap(deal => {
            const colors = annotationColumn(self.drawnRows, deal)
            return colors.size > 0 ? [{ ...deal, colors }] : []
          })
        : []
    },
    /**
     * #getter
     * Each drawn row's value of the `rows.subtitle` attribute, by name,
     * which the sidebar draws after the row's label: none for a row
     * lacking it, and none at all while `rows.subtitle` is empty.
     */
    get rowSubtitles(): ReadonlyMap<string, string> {
      const field = self.rowSubtitleField
      return new Map(
        field
          ? self.drawnRows.flatMap(row => {
              const value = rowFieldValue(row, field)
              return value ? [[row.name, value] as const] : []
            })
          : [],
      )
    },
    /**
     * #getter
     * The color columns the sidebar draws beside the row labels, one per
     * `rowAnnotationColumns` entry, each a row's color by name.
     */
    get rowAnnotationColors(): readonly RowAnnotationColumn[] {
      return this.rowAnnotationColumns.map(column => column.colors)
    },
    /**
     * #getter
     * The row color keys, which every display spreads into its
     * `colorScales`: the row color's (`rowColorKeyScales`), then one per
     * `rowAnnotationColumns` entry, titled as its column is labelled and
     * listing only the values the rows drawn carry, since its entries
     * focus nothing.
     */
    get rowColorScales(): CategoricalScale[] {
      return [
        ...self.rowColorKeyScales,
        ...rowAnnotationScales(self.drawnRows, this.rowAnnotationColumns),
      ]
    },
    /**
     * #getter
     * The label over each color column beside the row labels, the row
     * color's first where a row has one and then each annotation's, each
     * the title of its key. None under two columns, where the one key's
     * title names the one column.
     */
    get rowColumnLabels(): readonly string[] {
      const titles = [
        ...(self.drawnRows.some(row => row.rowColor)
          ? [self.rowColorTitle]
          : []),
        ...this.rowAnnotationColumns.map(column => column.setting.title),
      ]
      return titles.length > 1 ? titles : []
    },
    /**
     * #getter
     * The lines the sidebar stacks directly above the first row: the focus
     * chip's line, then a line per `rowColumnLabels` entry.
     */
    get rowsLeadHeight(): number {
      return (
        self.rowFocusLineHeight + rowColumnLabelsHeight(this.rowColumnLabels)
      )
    },
    /**
     * #getter
     * Where the rows start in the display's box: under the display's own
     * `rowsHeaderHeight` and `rowsLeadHeight`. Every row painter, hit
     * test, label, tree and export places the rows from here.
     */
    get rowsTopOffset(): number {
      return self.rowsHeaderHeight + this.rowsLeadHeight
    },
    /**
     * #getter
     * The lines above the rows that hold only controls, which the SVG
     * export leaves out: `rowsHeaderControlsHeight` and the focus chip's
     * line, directly above the column labels' lines, which it keeps.
     */
    get svgControlsStrip(): SvgControlsStrip {
      const height = self.rowsHeaderControlsHeight + self.rowFocusLineHeight
      return {
        top: self.rowsHeaderHeight - self.rowsHeaderControlsHeight,
        height,
      }
    },
  }
}

/** The `rows.axis` toggles the sidebar draws its tree and labels by. */
export function treeSidebarAxisConfigViews(self: TreeSidebarRowsConfigHost) {
  return {
    /**
     * #getter
     * Whether the dendrogram sidebar is drawn.
     */
    get showTree(): boolean {
      return getConf(self, ['rows', 'axis', 'tree'])
    },
    /**
     * #getter
     * Whether the tree draws nodes at their branch length (dendrogram) or
     * evenly by topology (cladogram).
     */
    get showBranchLength(): boolean {
      return getConf(self, ['rows', 'axis', 'branchLength'])
    },
    /**
     * #getter
     * Whether each row's name is drawn over the left of the plot.
     */
    get showRowLabels(): boolean {
      return getConf(self, ['rows', 'axis', 'labels'])
    },
    /**
     * #getter
     * Width in px of the sidebar the dendrogram draws in. On the config
     * rather than the display snapshot for the same reason `height` is: the
     * config node outlives the display instance, so a dragged width survives
     * unticking and reticking the track.
     */
    get treeAreaWidth(): number {
      return getConf(self, ['rows', 'axis', 'width'])
    },
  }
}

/** The height the rows stack to. */
export function rowsContentHeightViews(self: {
  drawnRows: readonly unknown[]
  effectiveRowHeight: number
}) {
  return {
    /**
     * #getter
     * The px the rows stack to, `drawnRows` × `effectiveRowHeight`, which the
     * dendrogram's leaves spread over: the content the rows scroll through,
     * never the viewport they scroll inside. It counts the mixin's rows, not
     * wiggle's grouped rows: its one reader is the tree, which grouped rows
     * do not draw.
     */
    get rowsContentHeight(): number {
      return self.drawnRows.length * self.effectiveRowHeight
    },
  }
}

/** What {@link hierarchyViews} reads: the tree, the rows and the axis. */
export interface HierarchyHost {
  drawsTree: boolean
  root: ClusterNodeData | undefined
  drawnRows: readonly { name: string }[]
  rowsContentHeight: number
  treeAreaWidth: number
  showBranchLength: boolean
  rowBands: readonly RowBand[]
}

/** The dendrogram positioned against the rows drawn. */
export function hierarchyViews(self: HierarchyHost) {
  return {
    /**
     * #getter
     * The dendrogram positioned against the rows drawn, or undefined while
     * there is no tree or `drawsTree` is off. `computeClusterHierarchy`
     * checks the tree's leaves against the drawn row names, the backstop
     * against anything reordering `drawnRows` downstream of the arrangement:
     * such a reorder drops the dendrogram rather than drawing it against
     * rows it does not name.
     */
    get hierarchy(): ClusterHierarchyNode | undefined {
      return self.drawsTree
        ? computeClusterHierarchy(
            self.root,
            self.drawnRows,
            self.rowsContentHeight,
            self.treeAreaWidth,
            self.showBranchLength,
            self.rowBands,
          )
        : undefined
    },
    /**
     * #getter
     * `data-clustered`: whether a dendrogram is positioned, never the tree.
     */
    get clustered() {
      return this.hierarchy !== undefined
    },
  }
}

/** What {@link rowSidebarViews} reads: the rows, their tree and their colors. */
export interface RowSidebarHost {
  showTree: boolean
  hierarchy: ClusterHierarchyNode | undefined
  drawnRows: LabelledRow[]
  effectiveRowHeight: number
  treeAreaWidth: number
  showRowLabels: boolean
  rowBands: readonly RowBand[]
  rowAnnotationColors: readonly RowAnnotationColumn[]
  rowColumnLabels: readonly string[]
  rowSubtitles: ReadonlyMap<string, string>
}

/** The sidebar drawn beside the rows. */
export function rowSidebarViews(self: RowSidebarHost) {
  return {
    /**
     * #getter
     * What the sidebar draws left of the rows, from the settings and the
     * rows drawn: the dendrogram, the band strip, the row labels, the
     * `rows.annotations` columns and the columns' labels. A display's `svgSidebar` is this, or a
     * spread of it with what that display changes, so the screen, the axis
     * past the panel and the export size and draw one sidebar.
     */
    get rowSidebarProps(): SvgSidebarProps {
      return {
        showTree: self.showTree,
        hierarchy: self.hierarchy,
        rows: self.drawnRows,
        rowHeight: self.effectiveRowHeight,
        treeAreaWidth: self.treeAreaWidth,
        showLabels: self.showRowLabels,
        bands: self.rowBands,
        annotations: self.rowAnnotationColors,
        columnLabels: self.rowColumnLabels,
        subtitles: self.rowSubtitles,
      }
    },
  }
}

/**
 * Installs the row chain on `model` in its one order: the hook defaults, then
 * one layer per hook a later layer reads (`rowArrangementInputViews` declares
 * `rowAlias`, `rowOrder` and `rowBand`, `arrangedRowViews`
 * `shownRows` and `drawsTree`, `bandedRowViews` `drawnRows`), then `drawnRowViews`. `TreeSidebarMixin` and each static host
 * call it after the row config views, and install their hook overrides after
 * it.
 */
export function treeSidebarRowStages<S extends Row>() {
  return <
    P extends ModelProperties,
    O extends ReturnType<typeof treeSidebarRowsConfigViews>,
    C,
    Sn,
  >(
    model: IModelType<P, O, C, Sn>,
  ) =>
    model
      .views(() => treeSidebarRowHookDefaults<S>())
      .views(self => rowArrangementInputViews<S>(self))
      .views(self => arrangedRowViews<S>(self))
      .views(self => bandedRowViews<S>(self))
      .views(self => drawnRowViews<S>(self))
      .views(self => rowColorFieldViews(self))
}
