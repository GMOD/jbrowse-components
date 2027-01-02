import type { ComplexPart } from './complexParts.ts'
import type { ContextMenuAnchor } from '@jbrowse/core/ui'
import type { Feature } from '@jbrowse/core/util'

export interface Source {
  baseUri?: string
  name: string
  // Display override for `name` in the sidebar (e.g. a friendly sample label).
  // `name` stays the stable identity used for hit-testing and genotype lookup.
  label?: string
  sampleName?: string
  // the samplesTsv's own color for the sample
  color?: string
  // the resolved color the row's label bar draws
  rowColor?: string
  group?: string
  HP?: number
  // a haploid sample's one haplotype row, which reads as the sample
  sole?: boolean
  [key: string]: unknown
}

export type ProcessedSource = Source & { sampleName: string }

/**
 * What a right-click on a genotype cell or a band record resolved to: the
 * record under it, already a `Feature`, plus where the menu opens.
 * `bandRecordId` names the band record the menu opened on, which stays lit
 * while it is open, as a feature track's right-clicked feature does.
 */
export interface VariantContextMenuInfo extends ContextMenuAnchor {
  feature: Feature
  bandRecordId?: string
  /** The displayed region the hit was drawn in, which the record may start before. */
  displayedRegionIndex?: number
  /** The tooltip at the click, resolved there as the feature track does. */
  tooltipText?: string
}

// Per-feature info for hover tooltips and the feature widget: one per record
// in a payload's `featureInfo`, in the order its cells index them.
interface VariantFeatureBase {
  featureId: string
  ref: string
  alt: string[]
  name: string
  description: string
  length: number
  // Bases each ALT inserts beyond the reference span (getInsertedBp), empty for
  // a record that inserts none. `length` is the reference span, which is ~1 for
  // an insertion however large, so without this the tooltip could not name the
  // inserted bp.
  insertedBp: readonly number[]
  // SO term(s) for the variant (e.g. 'breakend', 'deletion', 'inversion').
  // Carried through so a feature clicked from the variant display opens the
  // widget with its SV / breakend navigation panels, which key off `type`.
  type: string
  // The filters the record failed, '' for one that passed or was not filtered
  failedFilter: string
  // The record's structural-variant class (`svClassOf`, read as the
  // `svType` field), '' for an SNV or small indel: what the records band
  // draws and colors by.
  svType: string
  // The intervals a complex record lists, empty for any other
  parts: ComplexPart[]
  // Per ALT allele, whether it is structural (`svClassOfAlt`): a carrier of
  // an SV record carries one of these, not a small allele beside them at an
  // un-decomposed site. Empty for a record with no SV class.
  svAlleles: boolean[]
  // The ALT indices a sample carries, most frequent first
  // (`AlleleSummary.altOrder`): the order phased mode deals its allele hues in,
  // so the key can name the allele a hue stands for.
  altOrder: readonly string[]
  // Each allele's stated length, reference first (`getStatedAlleleLengths`),
  // empty where the record states none, undefined for an allele stated `.`.
  alleleBp: readonly (number | undefined)[]
  // The records band's reads off the whole record (`RecordFieldReads`), ''
  // where it reads none: the tooltip's record line, the value its sections
  // split by, and its name and description labels.
  tooltip: string
  groupKey: string
  labelName: string
  labelDescription: string
}

// Genotype strings are interned into the shared `CellDataResult.genotypeDict`;
// `genotypeCodes` is aligned to `CellDataResult.sampleNames` (0 = none, else
// `dict[code - 1]`). Decode via shared/genotypeCodec.ts. This keeps F×S
// sample-name keys off the RPC wire — and, since the codes are what
// `analyzeVariants` builds in its one pass over the genotypes, off the
// worker's heap as well: the cell loops read this same array rather than a
// per-feature `Record<sampleName, genotype>` that had to be built, walked
// three times, and then interned into exactly this.
export interface VariantFeatureInfo extends VariantFeatureBase {
  genotypeCodes: Uint32Array
}
