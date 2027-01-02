import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import { measureRegionBytes } from '@jbrowse/core/rpc/byteBudget'
import { withProgress } from '@jbrowse/core/util'
import { unreadRecordFields } from '@jbrowse/core/util/fieldPredicate'
import { rpcResult, transferableBuffers } from '@jbrowse/core/util/librpc'
import { junctionRecordOf } from '@jbrowse/core/util/svAlt'
import {
  featuresPerPx,
  overDensityBudget,
} from '@jbrowse/plugin-features/densityGate'

import { computeVariantCells } from '../LinearVariantDisplay/components/computeVariantCells.ts'
import { cellHueReaderOf } from '../shared/cellHue.ts'
import { buildCanonicalRows } from '../shared/getSources.ts'
import { recordFilterChain } from '../shared/minorAlleleFrequencyUtils.ts'
import {
  NO_RECORD_FIELD_READS,
  recordFieldReaders,
} from '../shared/recordFields.ts'
import { analyzeVariants, simplifyFeatures } from './analyzeVariants.ts'
import { fetchVariantFeatures } from './fetchVariantFeatures.ts'
import { groupFeaturesByRegion } from './groupFeaturesByRegion.ts'
import { orderByScreenPosition } from './orderByScreenPosition.ts'

import type { VariantCellData } from '../LinearVariantDisplay/components/computeVariantCells.ts'
import type { CellHueRead } from '../shared/cellHue.ts'
import type { FilteredVariant } from '../shared/minorAlleleFrequencyUtils.ts'
import type { SimplifiedVariantFeature } from './analyzeVariants.ts'
import type { LookupRegion } from './groupFeaturesByRegion.ts'
import type { GetCellDataArgs } from './types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { RegionTooLargeResult } from '@jbrowse/core/rpc/byteBudget'
import type { JunctionRecord } from '@jbrowse/core/util/svAlt'

function spanOf({ feature }: FilteredVariant) {
  return feature.get('end') - feature.get('start')
}

// Which records each payload draws, under the key of the block that draws it.
// At genomic positions, each displayed region's longest first, then by start,
// so of two overlapping records the shorter paints over the longer whichever
// starts first; two alike in both keep fetch order. Painting every alt over
// every no-call was declined: a covered no-call reads as reference, on 470 rows
// at `HGSV_1823` in the 1KGP SV callset. A spanning deletion's no-call is the
// exception, since the deletion over it says why (ADR-284). In columns, every record
// once under 0, in the screen order its column index is. A block with no
// records still gets a payload, an empty one: the canvas counts as painted
// only once a block on screen has a payload, so a window with no records at
// all would otherwise read as loading for good.
export function recordsByBlock({
  layout,
  lookupRegions,
  filteredVariants,
}: {
  layout: GetCellDataArgs['layout']
  lookupRegions: LookupRegion[]
  // in screen order
  filteredVariants: FilteredVariant[]
}): Map<number, FilteredVariant[]> {
  if (layout === 'columns') {
    return new Map([[0, filteredVariants]])
  }
  return groupFeaturesByRegion(
    [...filteredVariants].sort(
      (a, b) =>
        spanOf(b) - spanOf(a) ||
        a.feature.get('start') - b.feature.get('start'),
    ),
    lookupRegions,
    v => v.feature,
  )
}

/**
 * A refusal on the density axis, with every requested region's admitted
 * record count in `regions` order, so the display's gate holds a count for
 * each region and not only the one over budget.
 */
export interface RecordsTooDenseResult extends RegionTooLargeResult {
  recordCounts: number[]
}

interface CellDataBase {
  samplePloidy: Record<string, number>
  // the samples this window calls a genotype of, whose ploidy outranks one the
  // display holds from another window
  calledPloidy: Record<string, number>
  // Names the worker's row list, aligned to the `cellRowIndices` the cell arrays
  // carry: `rowNames[cellRowIndices[i]]` is the row cell `i` belongs to. The
  // client turns these into screen rows by name — nothing positional survives
  // the boundary. Haplotype rows are named by the shared "<sampleName> HP<n>"
  // convention, so they match the client's expansion exactly.
  rowNames: string[]
  // Whether any called genotype is phased OR haploid, which is the predicate the
  // phased painter uses (`isPhasedOrHaploid`) and so the one that gates the
  // "Phased" rendering-mode entry — see analyzeVariants.
  hasPhasedOrHaploid: boolean
  // The `encoding.color` the worker read each variant's `colorValues` for, so
  // a payload read for another field is never painted through the current
  // one's scale.
  colorRead: CellHueRead
  // Whether any visible variant carries a SnpEff/VEP annotation, gating the
  // "Color by→Consequence impact" menu option.
  hasConsequence: boolean
  // Whether any visible variant is a structural variant, gating the "Color
  // by...→SV type" menu option, and the color assigned to each present SV type
  // so the legend swatches match the painted cells exactly.
  hasSvType: boolean
  // Whether any visible variant declares a phase set (PS in FORMAT), gating the
  // "Color by→Phase set" menu option.
  hasPhaseSet: boolean
  simplifiedFeatures: SimplifiedVariantFeature[]
  /**
   * The admitted records naming another end, in screen order: what a view
   * drawing junctions across panels reads (`junctionRecords`).
   */
  junctions: JunctionRecord[]
  // Interned genotype payload (see shared/genotypeCodec.ts): the distinct
  // genotype strings, and the canonical sample order that each feature's
  // `genotypeCodes` Uint32Array is aligned to.
  genotypeDict: string[]
  sampleNames: string[]
  /**
   * What the index quoted for the largest fetched region, when the fetch
   * carried a `byteLimit` and the adapter had an estimate to give. Carried back
   * on the success path too, so the display's gate re-anchors its stored
   * estimate on every fetch rather than only on the ones it refuses.
   */
  bytes?: number
  /**
   * The `filter` fields no fetched variant carries, asked only once the
   * filter left none.
   */
  unreadFilterFields?: string[]
  /**
   * Each requested region's admitted records, in `regions` order, the
   * density gate's measurement; empty in columns, which draw one block.
   */
  recordCounts: number[]
}

export type CellDataResult = CellDataBase & {
  // One payload per block the layout draws: under each displayed region's
  // index at genomic positions, under 0 for the columns, whose one block runs
  // across the whole window. A region with no variants has no entry.
  perRegionCellData: Record<number, VariantCellData>
}

/**
 * The cell data and the records it draws, the features themselves, for a
 * caller on this thread that reads more of each record than the payload
 * carries.
 */
export async function variantCellData({
  pluginManager,
  args,
}: {
  pluginManager: PluginManager
  args: RpcExecuteArgs<'MultiSampleVariantGetCellData'>
}) {
  const {
    layout,
    sampleFilter,
    rowsField,
    showReference = false,
    color,
    recordFields = NO_RECORD_FIELD_READS,
    siteFilter,
    filters,
    regions,
    statusCallback,
    signal,
    displayedRegionIndices,
    byteLimit,
    bpPerPx,
    maxFeatureDensity,
  } = args

  const filterChain = recordFilterChain(filters, pluginManager)
  const adapter = await getFeatureAdapterOrThrow({ ...args, pluginManager })

  // The gate, and the first thing this fetch awaits on the adapter: the index
  // estimate for the largest region, so an over-budget viewport is refused
  // before a single genotype is downloaded.
  const { bytes, tooLarge } = await measureRegionBytes({
    dataAdapter: adapter,
    regions,
    byteLimit,
    signal,
    statusCallback,
  })
  if (tooLarge) {
    return tooLarge
  }

  const features = await fetchVariantFeatures(adapter, regions, args)
  const progressOpts = {
    statusCallback,
    signal,
  }
  const {
    filteredVariants: passing,
    samplePloidy,
    calledPloidy,
    hasPhasedOrHaploid,
    hasConsequence,
    hasPhaseSet,
    hasSvType,
    featureGenotypeCodes,
    genotypeDict,
    sampleNames,
  } = await withProgress(
    {
      ...progressOpts,
      label: 'Processing variants',
      total: features.length,
    },
    report =>
      analyzeVariants({
        features,
        siteFilter,
        filterChain,
        keepUncalledSites: layout === 'genomic',
        readGenotypes: sampleFilter?.length !== 0,
        report,
      }),
  )
  const unreadFilterFields =
    unreadRecordFields(filters ?? [], features, passing.length) ?? []
  // Screen order: the matrix's column order, and the order the anchored sort
  // walks for a variant's neighbours in either layout.
  const filteredVariants = orderByScreenPosition(
    passing,
    regions,
    v => v.feature,
  )
  const simplifiedFeatures = simplifyFeatures(filteredVariants)
  const junctions = filteredVariants.flatMap(({ feature }) => {
    const record = junctionRecordOf(feature)
    return record ? [record] : []
  })
  // Phase-set hues are gated on phased mode here rather than in the cell loop:
  // a phase set is a per-haplotype fact and only the phased loop paints one.
  // `getVariantColorScales` resolves the same combination the same way, so the
  // key and the cells agree.
  const hue = cellHueReaderOf(color, {
    jexl: pluginManager.jexl,
    rowsField,
  })
  const colorByPhaseSet = hue.byPhaseSet ?? false
  const readers = recordFieldReaders(recordFields, pluginManager.jexl)

  // The worker's own row list, in its own arbitrary order — see
  // buildCanonicalRows. Phased mode expands to per-haplotype rows here, using
  // the ploidy just computed, which is also why the client cannot send
  // expanded sources: ploidy is fetch-derived and putting it in `rpcProps()`
  // would loop.
  const effectiveSources = buildCanonicalRows({
    samplePloidy,
    sampleFilter,
    rowsField,
  })
  const rowNames = effectiveSources.map(s => s.name)

  const lookupRegions = regions.map((r, i) => ({
    refName: r.refName,
    start: r.start,
    end: r.end,
    displayedRegionIndex: displayedRegionIndices?.[i] ?? i,
  }))
  const blocks = recordsByBlock({ layout, lookupRegions, filteredVariants })
  const regionRecords =
    layout === 'genomic'
      ? lookupRegions.map(r => ({
          count: blocks.get(r.displayedRegionIndex)!.length,
          widthBp: r.end - r.start,
        }))
      : []
  const recordCounts = regionRecords.map(r => r.count)
  if (
    bpPerPx !== undefined &&
    regionRecords.some(r =>
      overDensityBudget(
        featuresPerPx(r.count, r.widthBp, bpPerPx),
        maxFeatureDensity,
      ),
    )
  ) {
    const tooDense: RecordsTooDenseResult = {
      regionTooLarge: true,
      featureCount: Math.max(...recordCounts),
      bytes,
      recordCounts,
    }
    return tooDense
  }
  let total = 0
  for (const list of blocks.values()) {
    total += list.length
  }
  const perRegionCellData = await withProgress(
    {
      ...progressOpts,
      label: 'Processing variants',
      total,
    },
    report => {
      const result: Record<number, VariantCellData> = {}
      for (const [key, blockVariants] of blocks) {
        result[key] = computeVariantCells({
          filteredVariants: blockVariants,
          sources: effectiveSources,
          rowsField,
          showReference,
          hueValue: hue.value,
          recordFields: readers,
          colorByPhaseSet,
          featureGenotypeCodes,
          genotypeDict,
          sampleNames,
          report,
        })
      }
      return result
    },
  )

  const value: CellDataResult = {
    samplePloidy,
    calledPloidy,
    rowNames,
    hasPhasedOrHaploid,
    colorRead: color,
    hasConsequence,
    hasSvType,
    hasPhaseSet,
    simplifiedFeatures,
    junctions,
    genotypeDict,
    sampleNames,
    bytes,
    perRegionCellData,
    recordCounts,
    ...(unreadFilterFields.length > 0 ? { unreadFilterFields } : {}),
  }
  return { value, records: filteredVariants.map(v => v.feature) }
}

export async function executeVariantCellData(args: {
  pluginManager: PluginManager
  args: RpcExecuteArgs<'MultiSampleVariantGetCellData'>
}) {
  const result = await variantCellData(args)
  if ('regionTooLarge' in result) {
    return result
  }
  const { value } = result
  const regionData = Object.values(value.perRegionCellData)
  // A variant's `genotypeCodes` is named rather than handing each featureInfo
  // to transferableBuffers: featureInfo also carries values read straight off
  // the feature (`tooltip`, `groupKey`, the labels), so a typed array an
  // adapter-cached feature holds would be swept in and detached, and the next
  // call reading that feature would fail. A Set because a variant spanning two
  // regions ships one array in both, and postMessage rejects a repeated buffer.
  const genotypeCodes = new Set(
    regionData.flatMap(data =>
      data.featureInfo.map(i => i.genotypeCodes.buffer),
    ),
  )
  return rpcResult(value, [
    ...transferableBuffers(regionData),
    ...genotypeCodes,
  ])
}
