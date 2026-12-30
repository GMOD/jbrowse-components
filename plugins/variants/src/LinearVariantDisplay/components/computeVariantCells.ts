import { SV_TYPE_FIELD } from '@jbrowse/core/util/categoricalField'
import Flatbush from '@jbrowse/core/util/flatbush'
import { svClassOfAlt } from '@jbrowse/core/util/svAlt'

import {
  getInsertedBp,
  getStatedAlleleLengths,
} from '../../shared/alleleLength.ts'
import { makeHueValueTable } from '../../shared/cellHue.ts'
import { complexPartsOf } from '../../shared/complexParts.ts'
import { NO_RECORD_FIELD_READERS } from '../../shared/recordFields.ts'
import { makeSiteStyler } from '../../shared/variantCellStyles.ts'

import type { CellHueValues } from '../../shared/cellHue.ts'
import type { VariantRowsField } from '../../shared/constants.ts'
import type { FilteredVariant } from '../../shared/minorAlleleFrequencyUtils.ts'
import type { RecordFieldReaders } from '../../shared/recordFields.ts'
import type { ProcessedSource, VariantFeatureInfo } from '../../shared/types.ts'
import type { Feature, ProgressReporter } from '@jbrowse/core/util'

/**
 * One payload of genotype cells, which both layouts draw from: the genomic
 * layout one per displayed region, the columns layout one for the whole
 * window. A per-cell array holds a cell's own fact; what every cell of a
 * record shares — its span, its glyph, its inserted bp, the record itself —
 * lives once per feature and is reached through `cellFeatureIndices`.
 */
export interface VariantCellData extends CellHueValues {
  cellRowIndices: Uint32Array
  cellColors: Uint32Array
  // Fraction of the cell's genotype that is non-reference, as a 0-255 byte (see
  // `altDosageByte`). Reference and no-call cells are 0, so only a cell
  // carrying the alt takes a recolor's hue or names its record's inserted bp.
  // Above zero it shades the fill, so a het draws paler than a hom.
  cellAltDosage: Uint8Array
  cellFeatureIndices: Uint32Array
  numCells: number
  // where the non-reference bucket starts; the hit-test binary-searches each
  // bucket. 0 when reference cells are skipped
  refCellCount: number
  // in the order the cells index them: column order in the columns layout,
  // paint order in the genomic layout
  featureInfo: VariantFeatureInfo[]
  // Absolute genomic (start, end) interleaved per feature; every cell of a
  // variant shares the span
  featurePositions: Uint32Array
  // spatial index over `featurePositions`, one interval per feature rather than
  // per cell (variantCellLookup.ts)
  featureIndexData: ArrayBuffer
  // `1 << CELL_*` for every cell-color category each variant painted and
  // `1 << (ALLELE_SLOT_BIT + slot)` for every allele hue past the first, which
  // the key reads for the variants on screen (`keyedVariants`)
  featureCategories: Uint16Array
}

function failedFilterOf(feature: Feature) {
  const text = [feature.get('FILTER') ?? ''].flat().join(';')
  return text === 'PASS' || text === '.' ? '' : text
}

// the per-allele half of `svClassOf`, which named the record's class
function svAlleles(alts: string[], ref: string, feature: Feature) {
  const info = feature.get('INFO') as Record<string, unknown> | undefined
  return alts.map(
    (alt, alleleIndex) => !!svClassOfAlt(alt, { ref, info, alleleIndex }),
  )
}

/**
 * The cell loops index interned codes by a source's column and key style
 * memos by code: a name-keyed path costs more than the packing saves. The
 * site-filter counting pass stays separate, since fused with this one it
 * measured slower.
 */
export function computeVariantCells({
  filteredVariants,
  sources,
  rowsField,
  showReference,
  hueValue,
  recordFields = NO_RECORD_FIELD_READERS,
  colorByPhaseSet,
  featureGenotypeCodes,
  genotypeDict,
  sampleNames,
  report,
}: {
  filteredVariants: FilteredVariant[]
  sources: ProcessedSource[]
  rowsField: VariantRowsField
  showReference: boolean
  // what the alt cells' hue reads off a variant, once per feature
  hueValue?: (feature: Feature) => string | undefined
  recordFields?: RecordFieldReaders
  // Explicit, never inferred from the presence of PS: an implicit trigger
  // swaps the alt-allele colors the legend describes
  colorByPhaseSet?: boolean
  // Interned genotype codes aligned to the canonical sample order, from
  // `analyzeVariants`. Holds every entry of `filteredVariants`; a sites-only VCF
  // gets an all-zero row, not undefined.
  featureGenotypeCodes: ReadonlyMap<string, Uint32Array>
  // `genotypeDict[code - 1]`; code 0 means no genotype at this site
  genotypeDict: readonly string[]
  sampleNames: string[]
  report?: ProgressReporter
}): VariantCellData {
  const styler = makeSiteStyler({
    sources,
    sampleNames,
    genotypeDict,
    rowsField,
    drawRef: showReference,
    colorByPhaseSet,
  })
  const numSources = sources.length
  const numFeatures = filteredVariants.length
  const maxCells = numFeatures * numSources
  // One buffer set written from both ends: reference cells forward from 0,
  // non-reference backward from the end, so the two paint buckets share one
  // allocation. The backward half lands reversed and is flipped below to keep
  // the (featureIndex, rowIndex) ordering `findCellIndex` binary-searches.
  const rowIndices = new Uint32Array(maxCells)
  const colors = new Uint32Array(maxCells)
  const altDosage = new Uint8Array(maxCells)
  const featureIndices = new Uint32Array(maxCells)
  const featureInfo: VariantFeatureInfo[] = []
  const featurePositions = new Uint32Array(numFeatures * 2)
  const featureColorValues = new Uint32Array(numFeatures)
  const featureCategories = new Uint16Array(numFeatures)
  const hueValues = makeHueValueTable()

  // The cursors cannot collide before the buffer is full: every genotype
  // contributes at most one cell.
  let refEnd = 0
  let nonRefStart = maxCells

  function addCell(
    rowIndex: number,
    colorAbgr: number,
    isBeneath: boolean,
    dosage: number,
    featureIdx: number,
  ) {
    const ci = isBeneath ? refEnd++ : --nonRefStart
    rowIndices[ci] = rowIndex
    colors[ci] = colorAbgr
    altDosage[ci] = dosage
    featureIndices[ci] = featureIdx
  }

  function swapCells(a: number, b: number) {
    const r = rowIndices[a]!
    rowIndices[a] = rowIndices[b]!
    rowIndices[b] = r
    const c = colors[a]!
    colors[a] = colors[b]!
    colors[b] = c
    const t = altDosage[a]!
    altDosage[a] = altDosage[b]!
    altDosage[b] = t
    const f = featureIndices[a]!
    featureIndices[a] = featureIndices[b]!
    featureIndices[b] = f
  }

  let featureIdx = 0
  for (const { feature, altOrder } of filteredVariants) {
    report?.()
    const featureId = feature.id()
    const start = feature.get('start')
    const end = feature.get('end')
    const codes = featureGenotypeCodes.get(featureId)!
    styler.site(feature, codes, altOrder)
    let categories = 0
    for (let j = 0; j < numSources; j++) {
      const style = styler.styleAt(j)
      if (style) {
        categories |= style.painted
        addCell(
          j,
          style.abgr,
          style.isRef || style.isSpanned === true,
          style.altDosage,
          featureIdx,
        )
      }
    }
    featureCategories[featureIdx] = categories

    if (hueValue) {
      featureColorValues[featureIdx] = hueValues.add(hueValue(feature))
    }

    const svType = feature.get(SV_TYPE_FIELD)
    const alt = (feature.get('ALT') as string[] | undefined) ?? []
    const ref = feature.get('REF') as string
    featureInfo.push({
      featureId,
      // a monomorphic record's ALT '.' parses to undefined, and consumers read
      // `alt` unguarded
      alt,
      ref,
      name: feature.get('name') ?? '',
      description: (feature.get('description') as string | undefined) ?? '',
      length: end - start,
      insertedBp: getInsertedBp(feature),
      type: feature.get('type') ?? '',
      failedFilter: failedFilterOf(feature),
      svType: typeof svType === 'string' ? svType : '',
      parts: svType === 'CPX' ? complexPartsOf(feature) : [],
      svAlleles: svType ? svAlleles(alt, ref, feature) : [],
      altOrder,
      alleleBp: getStatedAlleleLengths(feature, alt.length),
      tooltip: recordFields.tooltip(feature),
      groupKey: recordFields.groupKey(feature),
      labelName: recordFields.labelName(feature),
      labelDescription: recordFields.labelDescription(feature),
      genotypeCodes: codes,
    })
    featurePositions[featureIdx * 2] = start
    featurePositions[featureIdx * 2 + 1] = end
    featureIdx++
  }

  // Flip the reversed backward bucket so each bucket is again sorted by
  // (featureIndex, rowIndex), the invariant the hit-test binary-searches
  // (variantCellLookup.ts). Any reordering of cells has to preserve it.
  for (let lo = nonRefStart, hi = maxCells - 1; lo < hi; lo++, hi--) {
    swapCells(lo, hi)
  }

  // Ref cells first, then non-ref, so alt paints over ref. Closes the gap that
  // skipped genotypes leave between the cursors.
  const refCellCount = refEnd
  const numCells = refCellCount + (maxCells - nonRefStart)
  if (nonRefStart !== refCellCount) {
    rowIndices.copyWithin(refCellCount, nonRefStart, maxCells)
    colors.copyWithin(refCellCount, nonRefStart, maxCells)
    altDosage.copyWithin(refCellCount, nonRefStart, maxCells)
    featureIndices.copyWithin(refCellCount, nonRefStart, maxCells)
  }

  // `slice` copies, so skip it when the buffers are already exact, which is the
  // fully-genotyped case that costs the most memory
  const trim = numCells !== maxCells

  // One interval per feature, not per cell: every cell of a variant shares its
  // x-extent. The row half of a hit is arithmetic on the cursor Y, and "is there
  // a cell at (feature, row)" is a binary search over the bucket ordering.
  // Uint32Array rather than the Float64Array default, the exact domain of
  // `featurePositions`; `Flatbush.from` reads the element type off the header.
  // Flatbush requires one add() per declared count, so the empty case gets a
  // degenerate entry hit-testing never matches.
  const featureIndex = new Flatbush(Math.max(numFeatures, 1), 16, Uint32Array)
  if (numFeatures > 0) {
    for (let i = 0; i < numFeatures; i++) {
      featureIndex.add(
        featurePositions[i * 2]!,
        0,
        featurePositions[i * 2 + 1],
        1,
      )
    }
  } else {
    featureIndex.add(0, 0, 0, 0)
  }
  featureIndex.finish()

  return {
    cellRowIndices: trim ? rowIndices.slice(0, numCells) : rowIndices,
    cellColors: trim ? colors.slice(0, numCells) : colors,
    cellAltDosage: trim ? altDosage.slice(0, numCells) : altDosage,
    numCells,
    refCellCount,
    cellFeatureIndices: trim
      ? featureIndices.slice(0, numCells)
      : featureIndices,
    featureInfo,
    featurePositions,
    featureIndexData: featureIndex.data,
    featureCategories,
    featureColorValues,
    ...hueValues.result(),
  }
}
