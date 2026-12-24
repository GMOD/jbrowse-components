import { isGeneLikeType, isGeneRowType } from '../../../util/featureTypes.ts'
import {
  getSubfeatures,
  isCDS,
  isExon,
  transcribedSpans,
} from '../../../util/transcriptGeometry.ts'
import { isTransSpliced } from '../../../util/translateTranscript.ts'

import type { Span } from '../../../util/mergeSpans.ts'
import type { Feature } from '@jbrowse/core/util'

/**
 * Sorted by position within each sequence, the sequences in the order their
 * first feature arrives, so every written file is ready for bgzip and tabix.
 * Stable, so features at one position keep their order: a multi-wiggle's
 * subtracks stay in subtrack order.
 */
export function byPosition(features: Feature[]) {
  const sequences = new Map<string, number>()
  for (const f of features) {
    const refName = f.get('refName')
    if (!sequences.has(refName)) {
      sequences.set(refName, sequences.size)
    }
  }
  return features.toSorted(
    (a, b) =>
      sequences.get(a.get('refName'))! - sequences.get(b.get('refName'))! ||
      a.get('start') - b.get('start'),
  )
}

export function declaresCircular(feature: Feature) {
  return [feature.get('is_circular')].flat().includes('true')
}

export function declaredCircularLengths(features: Feature[]) {
  const lengths = new Map<string, number>()
  for (const f of features) {
    if (f.get('start') === 0 && declaresCircular(f)) {
      lengths.set(f.get('refName'), f.get('end'))
    }
  }
  return lengths
}

function span(feature: Feature) {
  return feature.get('end') - feature.get('start')
}

/**
 * Each sequence's widest `source` feature, as GenBank import and NCBI's GFF3
 * both mark it (`gbkey=Src`). A feature track never draws one, so a writer that
 * needs it is handed these from the fetch rather than finding them among the
 * features.
 */
export function sourceRecords(features: Feature[]) {
  const sources = new Map<string, Feature>()
  for (const f of features) {
    const prior = sources.get(f.get('refName'))
    if (f.get('gbkey') === 'Src' && (!prior || span(f) > span(prior))) {
      sources.set(f.get('refName'), f)
    }
  }
  return sources
}

/**
 * The feature fields these writers spend on a column of their own — position,
 * identity, a link to a parent — and therefore do not repeat as an
 * attribute/qualifier. GenBank adds `name`, which GFF3 keeps so it can retitle
 * it to `Name`.
 */
export const coreFeatureFields = new Set([
  'uniqueId',
  'id',
  'refName',
  'source',
  'type',
  'start',
  'end',
  'strand',
  'parent',
  'parentId',
  'score',
  'subfeatures',
  'phase',
])

/**
 * Column 6 of BED and column 7 of GFF3 are the same three tokens over the same
 * 1/-1/0 a feature carries, so the convention gets one definition.
 */
export function formatStrand(strand: number | undefined) {
  return strand === 1 ? '+' : strand === -1 ? '-' : '.'
}

/**
 * Render an attribute value: an array joins on a comma, an object goes through
 * JSON, anything else stringifies. Returns undefined for a value with nothing
 * in it, so a caller can drop the attribute rather than write it empty.
 *
 * `encode` is the format's escaping, applied to each leaf — GFF3
 * percent-encodes its delimiters, GenBank doubles quotes instead.
 */
export function formatAttributeValue(
  obj: unknown,
  encode: (str: string) => string = str => str,
): string | undefined {
  if (obj === null || obj === undefined) {
    return undefined
  }
  if (Array.isArray(obj)) {
    const items = obj
      .map(o => formatAttributeValue(o, encode))
      .filter(o => o !== undefined)
    return items.length > 0 ? items.join(',') : undefined
  }
  if (typeof obj === 'object') {
    return encode(JSON.stringify(obj))
  }
  return encode(String(obj))
}

/**
 * The exons of a transcript whose file names its CDS and UTRs and no exons, as
 * BED12 does, empty for anything else. A gene holding CDS rows itself is not
 * one, since its bounds may hold introns only its transcripts name, and a
 * trans-spliced transcript's rows are not in its order.
 */
export function impliedExonSpans(feature: Feature): Span[] {
  const type = feature.get('type')
  const subs = getSubfeatures(feature)
  return isGeneLikeType(type) &&
    !isGeneRowType(type) &&
    subs.some(isCDS) &&
    !subs.some(isExon) &&
    !isTransSpliced(feature)
    ? transcribedSpans(feature)
    : []
}
