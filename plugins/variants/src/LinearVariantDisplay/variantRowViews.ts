import { getConf } from '@jbrowse/core/configuration'
import { identityFieldOf } from '@jbrowse/core/util/colorScale'
import { predicatesOf } from '@jbrowse/core/util/fieldPredicate'
import { statedHeight } from '@jbrowse/display-kit/TrackHeightMixin'
import { colorSnapshotOf } from '@jbrowse/display-kit/colorConfigSchema'
import { facetSettingOf } from '@jbrowse/display-kit/facetConfigSchema'
import { stableIdentityComputed } from '@jbrowse/display-kit/stableIdentityComputed'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { MIN_GROW_HEIGHT } from '@jbrowse/plugin-features/band'
import { narrowRows } from '@jbrowse/tree-sidebar/narrowRows'

import { cellColorEncodingOf, cellHueField } from '../shared/cellHue.ts'
import { REFERENCE_COLOR } from '../shared/constants.ts'
import {
  entryAliasOf,
  expandPhasedRows,
  finerHaplotypeRows,
  haplotypeRowParent,
  resolveSampleName,
} from '../shared/getSources.ts'
import { isSiteField } from '../shared/minorAlleleFrequencyUtils.ts'
import { withSiteAlleles } from '../shared/siteGenotypes.ts'
import {
  BANNER_HEIGHT,
  DEFAULT_VARIANT_DISPLAY_HEIGHT,
} from './configSchema.ts'
import { DEFAULT_ROWS_TRACK_HEIGHT } from './variantTopBands.ts'
import { withWalkColors } from './walkColors.ts'

import type { VariantRowsField } from '../shared/constants.ts'
import type { RowSite, SiteGenotypes } from '../shared/siteGenotypes.ts'
import type { ProcessedSource, Source } from '../shared/types.ts'
import type { LinearVariantDisplayConfigModel } from './configSchema.ts'
import type { WalkColors } from './walkColors.ts'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { ColorSetting } from '@jbrowse/display-kit/colorConfigSchema'
import type { FacetSetting } from '@jbrowse/display-kit/facetConfigSchema'
import type { IStateTreeNode, Instance } from '@jbrowse/mobx-state-tree'
import type { RowBanding } from '@jbrowse/tree-sidebar'
import type { RowParent } from '@jbrowse/tree-sidebar/arrangeRows'

/** What {@link variantRowConfigViews} reads: the display's config. */
export interface VariantRowConfigHost {
  configuration: Instance<LinearVariantDisplayConfigModel>
}

/**
 * The variant display's row settings as its config writes them, which the
 * display and a static export install alike.
 */
export function variantRowConfigViews(self: VariantRowConfigHost) {
  return {
    /**
     * #getter
     */
    get rowsField(): VariantRowsField {
      return getConf(self, ['rows', 'field'])
    },
    /**
     * #getter
     * The `rows.sites` entries, each slot filled in, one per `field` and
     * none on a field left empty.
     */
    get rowSites(): RowSite[] {
      const sites = new Map(
        getSnapshot<Partial<RowSite>[]>(self.configuration.rows.sites).map(
          ({ field = '', locus = '', ref = '', alt = '' }) => [
            field,
            { field, locus, ref, alt },
          ],
        ),
      )
      sites.delete('')
      return [...sites.values()]
    },
    /**
     * #getter
     * The `facet` object as written: the sample-metadata attribute whose
     * values band the rows, and the band order; undefined leaves the
     * existing order alone.
     */
    get facet(): FacetSetting | undefined {
      return facetSettingOf({
        field: getConf(self, ['facet', 'field']),
        sort: getConf(self, ['facet', 'sort']),
      })
    },
  }
}

/** What {@link variantGenotypesShowViews} reads: the config and the samples. */
export interface VariantGenotypesShowHost extends VariantRowConfigHost {
  adapterSamples: Source[] | undefined
}

/** Whether a variant display reads genotypes, `genotypes.show` resolved. */
export function variantGenotypesShowViews(self: VariantGenotypesShowHost) {
  return {
    /**
     * #getter
     * Whether `genotypes.show` is written, by config or by the menu.
     */
    get genotypesShowWritten(): boolean {
      return getConf(self, ['genotypes', 'show']) !== undefined
    },
    /**
     * #getter
     * What an unset `genotypes.show` resolves to: every VCF but a
     * one-sample one draws its rows.
     */
    get genotypesShowDefault(): boolean {
      return self.adapterSamples?.length !== 1
    },
    /**
     * #getter
     * `genotypes.show`: whether the display reads genotypes and draws a
     * row per sample. Unset, `genotypesShowDefault`.
     */
    get showGenotypes(): boolean {
      return getConf(self, ['genotypes', 'show']) ?? this.genotypesShowDefault
    },
  }
}

/** The cell coloring a variant display's config writes. */
export function variantColorSettingViews(self: VariantRowConfigHost) {
  return {
    /**
     * #getter
     * `encoding.color` as written, `value` raw: a `jexl:` callback is the
     * worker's to evaluate per variant.
     */
    get colorSetting(): ColorSetting {
      return colorSnapshotOf(self.configuration.encoding.color)
    },
    /**
     * #getter
     * What the alt cells' hue paints: undefined for the genotype colors,
     * a CSS color or `jexl:` callback, or a field through its ordinal or
     * threshold scale (`shared/cellHue.ts`).
     */
    get colorEncoding() {
      return cellColorEncodingOf(this.colorSetting)
    },
    /**
     * #getter
     * The field the alt cells paint by, an identity scale's included, ''
     * while they paint the genotype colors, a constant or a `jexl:`
     * callback.
     */
    get colorField(): string {
      return (
        identityFieldOf(this.colorSetting) ??
        cellHueField(this.colorEncoding) ??
        ''
      )
    },
  }
}

/** What {@link variantGenotypeRowViews} reads: the samples and their toggle. */
export interface VariantGenotypeRowHost extends VariantGenotypesShowHost {
  hostHeight: number | undefined
  genotypesShowWritten: boolean
  showGenotypes: boolean
  opensCompact?: boolean
  sampleListing?: { value: readonly Source[] }
}

/**
 * Whether a variant display draws its genotype rows, or the records band
 * alone, and where its variants sit.
 */
export function variantGenotypeRowViews(self: VariantGenotypeRowHost) {
  return {
    // #region sameBlockThis
    /**
     * #getter
     * Whether a circular view's ring hosts the display (`hostHeight`).
     * The ring samples one canvas of its strip, the records band's.
     */
    get inRing(): boolean {
      return self.hostHeight !== undefined
    },
    /**
     * #getter
     * Whether the VCF has genotype rows to draw or hide, whatever hosts the
     * display: it lists samples, more than one or one whose row somebody
     * asked for. While the listing is reread, the samples it last held
     * answer. Until the first lands, true, but in a view the display opens
     * compact in only if somebody asked for the rows.
     */
    get hasSampleRows(): boolean {
      const sampleCount =
        self.adapterSamples?.length ??
        self.sampleListing?.value.length ??
        (self.opensCompact ? 1 : undefined)
      return !(
        sampleCount === 0 ||
        (sampleCount === 1 && !self.genotypesShowWritten)
      )
    },
    /**
     * #getter
     * Whether the records band is the display, every record the filter
     * admits, sized by `heightMode` and lettered as a feature track: a VCF
     * with no samples, a one-sample call set whose row nobody asked for,
     * or a ring, which draws one canvas and so the records alone.
     */
    get recordsOnly(): boolean {
      return !this.hasSampleRows || this.inRing
    },
    /**
     * #getter
     * Whether genotype rows draw: `genotypes.show`, on a VCF with samples.
     * Hidden, the rows take no height and the records band is the track.
     */
    get drawsGenotypeRows(): boolean {
      return self.showGenotypes && !this.recordsOnly
    },
    // #endregion
    /**
     * #getter
     * Whether each variant draws at its genomic span, or as one of a row
     * of equal-width columns tied to its position by a connector line:
     * the `variantLayout` slot while genotype rows draw. Columns lay out
     * rows, so with none (no samples, or `genotypes.show` off) the
     * records band draws at genomic positions, and the slot's columns
     * come back with the rows.
     */
    get variantLayout(): 'genomic' | 'columns' {
      return this.drawsGenotypeRows ? getConf(self, 'variantLayout') : 'genomic'
    },
    /**
     * #getter
     */
    get atGenomicPositions(): boolean {
      return this.variantLayout === 'genomic'
    },
  }
}

/** What {@link variantDrawnRowViews} reads: the samples and whether rows draw. */
export interface VariantDrawnRowHost extends VariantGenotypesShowHost {
  drawsGenotypeRows: boolean
}

/**
 * The `TreeSidebarMixin` hooks that gate a variant display's rows on
 * `drawsGenotypeRows`, which the display and a static export install alike.
 */
export function variantDrawnRowViews(self: VariantDrawnRowHost) {
  return {
    /**
     * #getter
     * `rows.kept` while genotype rows draw; with none no focus applies,
     * so no "Showing N of M rows" chip takes a line over the records band.
     * The focus comes back with the rows. Overrides
     * `TreeSidebarMixin.rowFocus`.
     */
    get rowFocus(): readonly string[] | undefined {
      const kept = getConf(self, ['rows', 'kept'])
      return self.drawsGenotypeRows && kept.length ? kept : undefined
    },
    /**
     * #getter
     * `rows.hidden` while genotype rows draw, as `rowFocus` reads
     * `rows.kept`. Overrides `TreeSidebarMixin.rowHidden`.
     */
    get rowHidden(): readonly string[] {
      return self.drawsGenotypeRows ? getConf(self, ['rows', 'hidden']) : []
    },
    /**
     * #getter
     * `rows.filter` while genotype rows draw, as `rowFocus` reads
     * `rows.kept`. Overrides `TreeSidebarMixin.rowFilter`.
     */
    get rowFilter(): readonly FieldPredicate[] {
      return self.drawsGenotypeRows
        ? predicatesOf(self.configuration.rows.filter)
        : []
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the adapter's samples as rows, each
     * answering to its sample name, a samplesTsv `color` column the row's
     * own color. Empty while no row draws.
     */
    get discoveredRows(): ProcessedSource[] {
      const samples = self.drawsGenotypeRows ? self.adapterSamples : undefined
      return (samples ?? []).map(source => ({
        ...source,
        sampleName: resolveSampleName(source),
      }))
    },
  }
}

/** What {@link variantRowHookViews} reads: the row settings and the ploidies. */
export interface VariantRowHookHost {
  rowsField: VariantRowsField
  facet: FacetSetting | undefined
  samplePloidy: Readonly<Record<string, number>> | undefined
  rowSort: string[]
  rowFocus: readonly string[] | undefined
  discoveredRows: ProcessedSource[]
  walkColors: readonly WalkColors[]
  siteGenotypes: SiteGenotypes | undefined
}

/**
 * The `TreeSidebarMixin` hooks a variant display answers for its sample and
 * haplotype rows, which the display and a static export install over the same
 * row views.
 */
export function variantRowHookViews(self: VariantRowHookHost) {
  const finer = stableIdentityComputed(() =>
    finerHaplotypeRows({
      rows: self.discoveredRows,
      ploidy: self.samplePloidy,
      domain: [...self.rowSort, ...(self.rowFocus ?? [])],
    }),
  )
  return {
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: never, since the cells paint by genotype
     * and a row's color shows only on its label bar.
     */
    get rowColorPaintsMarks(): boolean {
      return false
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the VCF lists its samples, so a
     * `rows.kept` name no sample has is named.
     */
    get rowsListedUpFront(): boolean {
      return true
    },
    /**
     * #method
     * `TreeSidebarMixin`'s hook: a haplotype row refines its sample, read
     * off the row's own `sampleName` and `HP`, so an order, a label, a
     * tint or a focus written against a sample reaches each of its
     * haplotypes, a label as `Mother HP1`; a haploid sample's one row
     * takes the sample's label alone.
     */
    rowParent(row: ProcessedSource): RowParent | undefined {
      return haplotypeRowParent(row)
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the `facet` bands the rows by a samplesTsv
     * attribute.
     */
    get rowBanding(): RowBanding | undefined {
      return self.facet
    },
    /**
     * #method
     * `TreeSidebarMixin`'s hook: phased mode draws a row per haplotype,
     * once `samplePloidy` lands or the order names them. A row with no
     * color of its own takes its haplotype walk's in `walkColors`, and a
     * haplotype row its own allele at each of `rows.sites`.
     */
    expandRows(rows: ProcessedSource[]): ProcessedSource[] {
      return withWalkColors(
        self.rowsField === 'haplotype'
          ? withSiteAlleles(
              expandPhasedRows({
                rows,
                ploidy: self.samplePloidy,
                domain: self.rowSort,
              }),
              self.siteGenotypes ?? {},
            )
          : rows,
        self.walkColors,
      )
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the haplotype rows phased mode draws,
     * or would, so an order or a focus naming a haplotype reaches a
     * sample row standing for it: in sample mode, a sample ranking at
     * its first haplotype entry, and in phased mode before the ploidy
     * lands. The same array while a write names no new haplotype, so a
     * focus or a reorder re-arranges nothing for it.
     */
    get finerRows(): ProcessedSource[] {
      return finer.get()
    },
  }
}

/**
 * What {@link variantFetchViews} reads: the samples, whether rows draw and
 * what narrows them, on a node whose env holds the `pluginManager`.
 */
export interface VariantFetchHost extends VariantDrawnRowHost, IStateTreeNode {
  rowFocus: readonly string[] | undefined
  rowHidden: readonly string[]
  rowFilter: readonly FieldPredicate[]
  rowsField: VariantRowsField
  rowSites: readonly RowSite[]
}

/**
 * What a variant display asks its cell-data fetch for, which the display and
 * a static export install alike, so both fetch the same records and rows.
 */
export function variantFetchViews(self: VariantFetchHost) {
  return {
    /**
     * #getter
     * The adapter's samples narrowed by `rows.filter` over their samplesTsv
     * attributes, `rows.kept` and `rows.hidden`, none while no row draws: the row set
     * the fetch asks for, so it must not read `samplePloidy`. The attributes
     * arrive with the sample list, so the filter never runs ahead of them.
     * A haplotype row filters on its own allele at a `rows.sites` site, which
     * its sample's genotype does not answer, so there those entries narrow
     * the rows alone.
     * `undefined` until the samples land; that transition wakes the fetch
     * autorun (reference/FETCH_KEYS.md).
     */
    get sourcesBase(): Source[] | undefined {
      const sources = self.adapterSamples
      const filter =
        self.rowsField === 'haplotype'
          ? self.rowFilter.filter(
              p => !self.rowSites.some(site => site.field === p.field),
            )
          : self.rowFilter
      return (
        sources &&
        (self.drawsGenotypeRows
          ? narrowRows(sources, {
              kept: self.rowFocus ?? [],
              hidden: self.rowHidden,
              filter,
              rowAlias: entryAliasOf(sources),
            })
          : [])
      )
    },
    /**
     * #getter
     * Which samples the worker emits rows for, as a sorted set: row order
     * is not a fetch input (reference/FETCH_KEYS.md). Empty while no row
     * draws, so the worker reads no genotype and tests no site field, as
     * for a sites-only VCF. `undefined` means the sources haven't loaded
     * and is never reused for "all of them", or the fetch would not wake
     * when they land. Reads `sourcesBase`, never `drawnRows`, which reads the
     * fetch-derived `samplePloidy`.
     */
    get sampleFilter(): string[] | undefined {
      return this.sourcesBase?.map(resolveSampleName).sort()
    },
    /**
     * #getter
     * The `filter` list's site fields, `minorAlleleFrequency` and
     * `missingness`, which the worker tests off each site's allele summary.
     */
    get siteFilter(): FieldPredicate[] {
      return predicatesOf(self.configuration.filter).filter(p =>
        isSiteField(p.field),
      )
    },
    /**
     * #getter
     * The `filter` list's other entries, a record's own fields and `jexl:`
     * expressions, as the RPC's `filters` arg: plain predicates, which the
     * worker compiles, so a malformed expression fails the fetch rather than
     * this getter.
     */
    get filters(): FieldPredicate[] {
      return predicatesOf(self.configuration.filter).filter(
        p => !isSiteField(p.field),
      )
    },
    /**
     * #getter
     * `genotypes.reference.show`: each reference call draws as a cell,
     * rather than the rows' grey fill standing in for it.
     */
    get showReference(): boolean {
      return getConf(self, ['genotypes', 'reference', 'show'])
    },
    /**
     * #getter
     * The fill behind the rows, standing in for every reference call that
     * draws no cell: '' under `showReference`.
     */
    get rowBackground(): string {
      return this.showReference ? '' : REFERENCE_COLOR
    },
  }
}

/** What {@link variantHeightViews} reads: the config and whether the VCF has rows. */
export interface VariantHeightHost
  extends IStateTreeNode, VariantRowConfigHost {
  hasSampleRows: boolean
  adapterSamples: Source[] | undefined
  openingHeight?: number
  opensCompact?: boolean
  holdsRowsHeight?: boolean
  regionTooLarge?: boolean
  holdsBannerHeight?: boolean
  error?: unknown
}

/**
 * The height a variant display's slot asks for, which the display and a
 * static export install alike.
 */
export function variantHeightViews(self: VariantHeightHost) {
  return {
    /**
     * #getter
     * Whether a config, a session or a user's act wrote `height`.
     */
    get heightWritten() {
      return statedHeight(self) !== undefined
    },
    /**
     * #getter
     * `height` as written. Unset, a VCF with genotype rows takes the
     * track its rows, chips and records band open at by default, in either
     * layout, rows hidden or in a ring included, so no toggle moves the
     * slot. One without takes the height its records opened at. Before they
     * land it keeps the rows' height, or where it opens compact the least a
     * track grows from; with none to land, the records'
     * default, and under a too-large banner less, since only the banner
     * draws. Overrides `TrackHeightMixin.configuredHeight`, so a drag,
     * `fit` and the exit from grow start from the height on screen.
     */
    get configuredHeight(): number {
      return (
        statedHeight(self) ??
        (self.hasSampleRows &&
        (self.adapterSamples !== undefined || self.error === undefined)
          ? DEFAULT_ROWS_TRACK_HEIGHT
          : (self.openingHeight ??
            (self.opensCompact &&
            self.error === undefined &&
            !self.regionTooLarge
              ? MIN_GROW_HEIGHT
              : self.holdsRowsHeight && !self.opensCompact
                ? DEFAULT_ROWS_TRACK_HEIGHT
                : self.holdsBannerHeight
                  ? BANNER_HEIGHT
                  : DEFAULT_VARIANT_DISPLAY_HEIGHT)))
      )
    },
  }
}

/** What {@link variantRowsHeightViews} reads: the display's height and its rows. */
export interface VariantRowsHeightHost {
  drawsGenotypeRows: boolean
  height: number
  rowsTopOffset: number
  drawnRows: readonly unknown[]
}

/**
 * The height a variant display's rows divide, which the display and a
 * static export install alike, so `RowHeightMixin.effectiveRowHeight`
 * resolves in both from one rule.
 */
export function variantRowsHeightViews(self: VariantRowsHeightHost) {
  return {
    /**
     * #getter
     * Height the track leaves the rows under the bands above them, floored
     * at 0: every consumer treats it as a pixel dimension. 0 while no row
     * draws.
     */
    get availableHeight() {
      return self.drawsGenotypeRows
        ? Math.max(0, self.height - self.rowsTopOffset)
        : 0
    },
    /**
     * #getter
     */
    get nrow() {
      return Math.max(1, self.drawnRows.length)
    },
    /**
     * #getter
     * What fit-to-display-height divides between the rows.
     */
    get autoRowHeight() {
      return this.availableHeight / this.nrow
    },
  }
}
