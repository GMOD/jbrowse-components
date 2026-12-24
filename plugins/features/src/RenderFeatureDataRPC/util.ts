import { featureType } from '@jbrowse/core/util/transcriptGeometry'

import type { Feature } from '@jbrowse/core/util'

const MAX_LABEL_LENGTH = 50

// The unit `truncateLabel` cuts on. Not UTF-16 units, which split a surrogate
// pair, and not code points, which split a combining sequence or an emoji ZWJ
// join.
const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

// A string of 50 or fewer UTF-16 units has at most 50 graphemes, so only a
// longer one pays for segmenting. A `suffix` always survives whole: the text
// before it is what gets cut.
export function truncateLabel(text: string, suffix = '') {
  const max = MAX_LABEL_LENGTH - suffix.length
  if (text.length > max) {
    const chars = [...GRAPHEMES.segment(text)].map(g => g.segment)
    return chars.length > max
      ? `${chars.slice(0, max - 1).join('')}…${suffix}`
      : `${text}${suffix}`
  }
  return `${text}${suffix}`
}

// A bare `/\S/.test(undefined)` coerces to the string "undefined" and wrongly
// reports visible text, so this handles nullish itself.
export function hasVisibleText(text: string | undefined): text is string {
  return text !== undefined && /\S/.test(text)
}

// Three vocabularies name a cleavage product: NCBI's `*_region_of_CDS` SO
// family, the plain SO terms, and the INSDC feature keys a GenBank flatfile
// conversion emits. Compared case-insensitively, since real-world GFFs vary in
// case.
const CLEAVAGE_PRODUCT_TYPES = new Set([
  'mature_protein_region_of_cds',
  'signal_peptide_region_of_cds',
  'propeptide_region_of_cds',
  'mature_protein_region',
  'signal_peptide',
  'mat_peptide',
  'sig_peptide',
  'transit_peptide',
  'propeptide',
])

export function isCleavageProduct(feature: Feature) {
  return CLEAVAGE_PRODUCT_TYPES.has(featureType(feature).toLowerCase())
}
