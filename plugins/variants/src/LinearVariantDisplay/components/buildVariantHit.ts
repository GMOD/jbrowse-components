import { getBpDisplayStr } from '@jbrowse/core/util'

import {
  makeAlleleLabeler,
  makeSimpleAltString,
} from '../../VcfFeature/util.ts'
import { complexPartsText } from '../../shared/complexParts.ts'
import { decodeGenotype } from '../../shared/genotypeCodec.ts'
import {
  isPhasedOrHaploid,
  splitPhasedAlleles,
} from '../../shared/getPhasedColor.ts'
import { carrierSummary } from '../recordCarriers.ts'

import type { VariantFeatureInfo } from '../../shared/types.ts'
import type { RecordCarriers } from '../recordCarriers.ts'

// The tooltip fields both layouts' hit tests produce, each beside the record's
// `featureInfo`. The index
// signature reflects that these records are open — the model merges sample
// metadata attributes into them (`{...source, ...hoveredFeature}`) before the
// tooltip table renders — and lets them satisfy the hook's/model's
// `Record<string, unknown>` hovered-genotype slot without a laundering spread.
export interface VariantTooltipFields {
  [key: string]: unknown
  genotype: string
  alleles: string
  featureName: string
  description: string
  length: string
  insertion: string
  failedFilter: string
  parts: string
  sampleName: string
  name: string
  featureId: string
  displayedRegionIndex?: number
  carriers?: string
  pile?: string
}

// Hover-dedup identity for a hovered cell — same feature+sample+genotype in the
// same displayed region means the same tooltip AND the same highlight geometry,
// so `hoverVariantSurface` skips redundant setHoveredFeature calls. The region
// term matters when overlapping displayed regions show two copies of one
// record: without it, sliding onto the second copy deduped away the `onHover`
// that moves the highlight box. Typed wider than the fields so the model's own
// hover slot can be keyed too.
export function variantTooltipKey(f: {
  name: string
  genotype: string
  featureId?: unknown
  displayedRegionIndex?: unknown
}) {
  return `${f.name}:${f.genotype}:${f.featureId}:${f.displayedRegionIndex}`
}

// The reference span, past one base: a SNV's or an insertion's single base
// says nothing an insertion's own row does not
function spanText(length: number) {
  return length > 1 ? getBpDisplayStr(length) : ''
}

export function buildVariantHit({
  info,
  genotype,
  sampleName,
  name,
  insertedBp,
  displayedRegionIndex,
}: {
  info: VariantFeatureInfo
  genotype: string
  sampleName: string
  name: string
  // bp of insertion THIS cell reports (`carriedInsertedBp`)
  insertedBp: number
  displayedRegionIndex?: number
}): VariantTooltipFields {
  return {
    genotype,
    alleles: makeSimpleAltString(
      genotype,
      makeAlleleLabeler(info.ref, info.alt),
    ),
    featureName: info.name,
    description:
      info.alt.length >= 3 ? 'multiple ALT alleles' : info.description,
    length: spanText(info.length),
    // The inserted bp, which `length` (the reference span, ~1 bp for any
    // insertion) cannot say. Empty for everything else, which getTooltipRows
    // drops.
    insertion: insertedBp > 0 ? `${insertedBp}bp` : '',
    failedFilter: info.failedFilter,
    parts: complexPartsText(info.parts),
    sampleName,
    name,
    featureId: info.featureId,
    displayedRegionIndex,
  }
}

// The longest insertion among the alleles a cell stands for: every one its
// sample carries, or on a haplotype row that haplotype's own. An unphased call
// tells no haplotype's.
function carriedInsertedBp(
  genotype: string,
  HP: number | undefined,
  insertedBp: readonly number[],
) {
  const alleles =
    HP === undefined
      ? genotype.split(/[/|]/)
      : isPhasedOrHaploid(genotype)
        ? [splitPhasedAlleles(genotype)[HP]]
        : []
  return Math.max(0, ...alleles.map(a => insertedBp[Number(a) - 1] ?? 0))
}

/**
 * The fields for the cell `info` draws on drawn row `rowIndex`, both layouts'
 * hover past finding the cell. Undefined for a row not drawn, or one named
 * outside the payload's sample order, which decodes to no genotype.
 */
export function cellHit({
  drawnRows,
  genotypeDict,
  sampleIndex,
  info,
  rowIndex,
  displayedRegionIndex,
}: {
  drawnRows: readonly { sampleName: string; name: string; HP?: number }[]
  genotypeDict: string[]
  sampleIndex: Map<string, number>
  info: VariantFeatureInfo
  rowIndex: number
  displayedRegionIndex?: number
}) {
  const row = drawnRows[rowIndex]
  const genotype =
    row &&
    decodeGenotype(
      genotypeDict,
      sampleIndex,
      info.genotypeCodes,
      row.sampleName,
    )
  return row && genotype !== undefined
    ? buildVariantHit({
        info,
        genotype,
        sampleName: row.sampleName,
        name: row.name,
        insertedBp: carriedInsertedBp(genotype, row.HP, info.insertedBp),
        displayedRegionIndex,
      })
    : undefined
}

/**
 * The same fields for a hover naming a RECORD rather than a (record, sample)
 * cell: the records band, which has no row to read a genotype off. The sample
 * fields are `''`, so one hover slot serves both bands: `getTooltipRows` drops
 * an empty value, and `hoveredTooltipSource` reads the empty `name` as no
 * row's sample.
 * `line` is the record's line, what `records.tooltip.field` reads, the
 * record's name by default.
 */
export function buildRecordHit({
  info,
  line = info.name,
  featureId,
  displayedRegionIndex,
  carriers,
  pileSize,
}: {
  info: VariantFeatureInfo
  line?: string
  featureId: string
  displayedRegionIndex?: number
  carriers?: RecordCarriers
  // Set on a record folded with others onto one row and one name.
  pileSize?: number
}): VariantTooltipFields {
  const insertedBp = Math.max(0, ...info.insertedBp)
  return {
    genotype: '',
    sampleName: '',
    name: '',
    // the description spells the record's REF and ALTs, or an SV's class
    // and size
    alleles: '',
    featureName: line,
    description: info.description,
    length: spanText(info.length),
    insertion: insertedBp > 0 ? `${insertedBp}bp` : '',
    failedFilter: info.failedFilter,
    parts: complexPartsText(info.parts),
    carriers: carriers ? carrierSummary(carriers) : '',
    pile: pileSize === undefined ? '' : `one of ${pileSize}`,
    featureId,
    displayedRegionIndex,
  }
}
