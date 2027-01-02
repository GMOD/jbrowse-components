import { refuseOnWrite } from '@jbrowse/core/configuration'
import { isPlainObject } from '@jbrowse/core/util'
import { retiredFilterState } from '@jbrowse/core/util/jexlFilters'
import {
  RETIRED_ROW_STATE_KEYS,
  liftRetiredRowState,
} from '@jbrowse/display-kit/retiredSettings'
import { basicRetired, displayModeSlots } from '@jbrowse/plugin-features'
import { renameNewickLeaves } from '@jbrowse/tree-sidebar'

import { haplotypeRowName } from '../shared/getSources.ts'

import type { RetiredSpelling } from '@jbrowse/core/configuration'
import type {
  RetiredDisplayState,
  RetiredDisplayType,
} from '@jbrowse/core/pluggableElementTypes'

// What a v4 feature-display spelling lifts to on LinearBasicDisplay, re-rooted
// here: the record settings under `records`, `encoding` where it is, and the
// gene glyph's slots (UTRs, transcripts, containers) dropped, since a VCF
// record draws none.
function underRecords(lifted: Record<string, unknown>) {
  const { compactness, collapsed, mark, labels, tooltip, encoding } = lifted
  const labelParts = isPlainObject(labels)
    ? { name: labels.name, description: labels.description }
    : undefined
  const records = {
    ...(compactness === undefined ? {} : { compactness }),
    ...(collapsed === undefined ? {} : { collapsed }),
    ...(mark === undefined ? {} : { mark }),
    ...(labelParts === undefined
      ? {}
      : {
          labels: Object.fromEntries(
            Object.entries(labelParts).filter(([, v]) => v !== undefined),
          ),
        }),
    ...(isPlainObject(tooltip) && tooltip.field !== undefined
      ? { tooltip: { field: tooltip.field } }
      : {}),
  }
  return {
    ...(Object.keys(records).length > 0 ? { records } : {}),
    ...(encoding === undefined ? {} : { encoding }),
  }
}

// v4's feature-display spellings a VCF record has a slot for, and the betas'
// top-level `displayMode`, which launch links write
const FEATURE_SPELLINGS = [
  'renderer',
  'displayMode',
  'featureHeight',
  'showLabels',
  'showDescriptions',
  'color1',
  'mouseover',
]

const reRootedFeatureSpellings: Record<string, RetiredSpelling> =
  Object.fromEntries(
    FEATURE_SPELLINGS.flatMap(name => {
      const lift = basicRetired[name]
      return lift ? [[name, (value: unknown) => underRecords(lift(value))]] : []
    }),
  )

/**
 * The config spellings an older release wrote on this display or one it
 * retired. v4's `LinearVariantDisplay` was a feature display: its `renderer`
 * block (`displayMode`, `height`, `color1`, `showLabels`, ...), `mouseover`
 * and `maxFeatureScreenDensity` are the records band's now, through
 * LinearBasicDisplay's own lifts (`basicRetired`), and its `maxHeight`, a
 * second grow ceiling, drops rather than becoming `records.height`. v4's
 * two multi-sample displays spelt the sidebar's tree and labels and the
 * reference-allele paint as booleans, named the row color's attribute
 * `colorBy`, and carried the wiggle scale slots the matrix never read.
 */
export const retiredConfigSpellings: Record<string, RetiredSpelling> = {
  ...reRootedFeatureSpellings,
  maxFeatureScreenDensity: (value: unknown) => ({
    records: { maxFeatureScreenDensity: value },
  }),
  maxHeight: () => ({}),
  renderingMode: (v: unknown) => ({
    rows: { field: v === 'phased' ? 'haplotype' : 'sample' },
  }),
  showSidebarLabels: (labels: unknown) => ({ rows: { axis: { labels } } }),
  showTree: (tree: unknown) => ({ rows: { axis: { tree } } }),
  showReferenceAlleles: (show: unknown) => ({
    genotypes: { reference: { show: !!show } },
  }),
  colorBy: (field: unknown) =>
    typeof field === 'string' && field ? { rows: { color: field } } : {},
  autoscale: () => ({}),
  minScore: () => ({}),
  maxScore: () => ({}),
  scaleType: () => ({}),
  inverted: () => ({}),
  numStdDev: () => ({}),
  minimalTicks: () => ({}),
}

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

// v4 named a phased row `<sample> HP<i>` counting from 0; its layout rows carry
// the sample as `baseName` and the index as `HP`, which name the row now
function v4HaplotypeNames(layout: unknown) {
  const renamed = new Map<string, string>()
  for (const row of listOf(layout)) {
    if (
      isPlainObject(row) &&
      typeof row.name === 'string' &&
      typeof row.baseName === 'string' &&
      typeof row.HP === 'number'
    ) {
      renamed.set(row.name, haplotypeRowName(row.baseName, row.HP))
    }
  }
  return renamed
}

// A v4 phased session's layout, tree and subtree filter, naming its
// haplotype rows as this release does
function withHaplotypesFromOne(instance: Record<string, unknown>) {
  const renamed = v4HaplotypeNames(instance.layout)
  const rename = (name: string) => renamed.get(name) ?? name
  const renameValue = (value: unknown) =>
    typeof value === 'string' ? rename(value) : value
  const { layout, clusterTree, subtreeFilter } = instance
  return renamed.size > 0
    ? {
        ...instance,
        layout: listOf(layout).map(row =>
          isPlainObject(row)
            ? {
                ...row,
                name: renameValue(row.name),
                ...(row.label === row.name
                  ? { label: renameValue(row.label) }
                  : {}),
              }
            : row,
        ),
        ...(typeof clusterTree === 'string'
          ? {
              clusterTree: renameNewickLeaves(clusterTree, name =>
                name === undefined ? name : rename(name),
              ),
            }
          : {}),
        ...(Array.isArray(subtreeFilter)
          ? { subtreeFilter: listOf(subtreeFilter).map(renameValue) }
          : {}),
      }
    : instance
}

/**
 * The display types this one replaced. v4's two multi-sample displays draw
 * here as they drew, the matrix in columns. `LinearMultiSampleVariantDisplay`
 * and `LinearMultiSampleVariantMatrixDisplay` were their names in the v5 betas.
 */
export const retiredTypes: RetiredDisplayType[] = [
  /**
   * @deprecated beta-only, kept so beta sessions naming it still load; write
   * `LinearVariantDisplay`
   */
  { type: 'LinearMultiSampleVariantDisplay' },
  /**
   * @deprecated beta-only (beta.1 to beta.9), kept so beta sessions naming it
   * still load; write `LinearVariantDisplay` with `variantLayout: 'columns'`
   */
  {
    type: 'LinearMultiSampleVariantMatrixDisplay',
    migrate: entry => ({ variantLayout: 'columns', ...entry }),
  },
  { type: 'MultiLinearVariantDisplay' },
  {
    type: 'LinearVariantMatrixDisplay',
    migrate: entry => ({ variantLayout: 'columns', ...entry }),
  },
  {
    // v4's LD heatmap of a VariantTrack, none of whose settings a variant
    // display reads. v4 wrote a stub of it into every VariantTrack it saved
    type: 'LDDisplay',
    migrate: entry => {
      const stub =
        'type' in entry &&
        'displayId' in entry &&
        Object.keys(entry).length === 2
      if (!stub) {
        refuseOnWrite(
          'A VariantTrack no longer draws an LD heatmap (LDDisplay), which an LDTrack draws from a precomputed file',
        )
      }
      return {}
    },
  },
]

/**
 * A v4 session's display state. A multi-sample layout copied the colorBy
 * palette into its rows, so its colors stay behind and the palette keeps
 * painting them; its `jexlFilters` and `renderingModeSetting` land as the
 * config's own retired spellings, which `retiredConfigSpellings` then lifts.
 * The menus' MAF floor lands the same way, and the reference-allele
 * toggle's `'draw' | 'skip'` is `genotypes.reference.show`. A v4
 * `LinearVariantDisplay` held its filters as `jexlFiltersSetting` and its
 * record height preset as `trackDisplayMode`, which `records` takes, with its
 * label toggles, `trackShowLabels` and `trackShowDescriptions`, and a v4
 * matrix its dragged connector band as `lineZoneHeight`. A pixel
 * `rowHeightMode` is `rows.step`; its `'auto'` is the default fit.
 */
export const retiredState: RetiredDisplayState = {
  keys: [
    ...RETIRED_ROW_STATE_KEYS,
    ...retiredFilterState.keys,
    'jexlFilters',
    'renderingModeSetting',
    'lineZoneHeight',
    'minorAlleleFrequencyFilterSetting',
    'referenceDrawingModeSetting',
    'rowHeightMode',
    'trackDisplayMode',
    'trackShowLabels',
    'trackShowDescriptions',
  ],
  lift: instance => {
    const { rows, ...lifted } = liftRetiredRowState(
      withHaplotypesFromOne(instance),
      { colors: false },
    )
    const step =
      typeof instance.rowHeightMode === 'number'
        ? { step: instance.rowHeightMode }
        : {}
    const rowsSetting = { ...(isPlainObject(rows) ? rows : {}), ...step }
    return {
      ...lifted,
      ...(Object.keys(rowsSetting).length > 0 ? { rows: rowsSetting } : {}),
      ...(typeof instance.trackDisplayMode === 'string'
        ? { records: displayModeSlots(instance.trackDisplayMode) }
        : {}),
      ...(typeof instance.trackShowLabels === 'boolean'
        ? { showLabels: instance.trackShowLabels }
        : {}),
      ...(typeof instance.trackShowDescriptions === 'boolean'
        ? { showDescriptions: instance.trackShowDescriptions }
        : {}),
      ...retiredFilterState.lift(instance),
      ...(Array.isArray(instance.jexlFilters)
        ? { jexlFilters: instance.jexlFilters }
        : {}),
      ...(typeof instance.renderingModeSetting === 'string'
        ? { renderingMode: instance.renderingModeSetting }
        : {}),
      ...(typeof instance.lineZoneHeight === 'number'
        ? { connectors: { height: instance.lineZoneHeight } }
        : {}),
      ...(typeof instance.minorAlleleFrequencyFilterSetting === 'number'
        ? {
            minorAlleleFrequencyFilter:
              instance.minorAlleleFrequencyFilterSetting,
          }
        : {}),
      ...(typeof instance.referenceDrawingModeSetting === 'string'
        ? {
            genotypes: {
              reference: {
                show: instance.referenceDrawingModeSetting === 'draw',
              },
            },
          }
        : {}),
    }
  },
}
