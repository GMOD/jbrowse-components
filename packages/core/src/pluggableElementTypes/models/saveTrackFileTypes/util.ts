import { subtractSpans } from '../../../util/mergeSpans.ts'
import SimpleFeature from '../../../util/simpleFeature.ts'
import { isStopCodon, isUTR, spanOf } from '../../../util/transcriptGeometry.ts'

import type { Feature } from '@jbrowse/core/util'

/**
 * A coding transcript's children with the stop codon cut out of the UTR rows,
 * where GENCODE's GTF counts it: GFF3 and GenBank count it in the CDS.
 */
export function utrsPastStopCodon(subs: Feature[]) {
  const stops = subs.filter(isStopCodon).map(spanOf)
  return subs.flatMap(sub =>
    isUTR(sub) && stops.length > 0
      ? subtractSpans([spanOf(sub)], stops).map(
          ([start, end]) => new SimpleFeature({ ...sub.toJSON(), start, end }),
        )
      : [sub],
  )
}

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
