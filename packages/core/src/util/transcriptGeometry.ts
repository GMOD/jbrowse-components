import { mergeSpans, subtractSpans } from './mergeSpans.ts'
import SimpleFeature from './simpleFeature.ts'

import type { Span } from './mergeSpans.ts'
import type { Feature } from './simpleFeature.ts'

const UTR_REGEX = /(\b[35]?UTR|_UTR|untranslated[_\s]region)\b/i

// The single place the optional `type` slot is defaulted.
export function featureType(feature: Feature) {
  return feature.get('type') ?? ''
}

// The single place the optional `subfeatures` slot is resolved.
export function getSubfeatures(feature: Feature): Feature[] {
  return feature.get('subfeatures') ?? []
}

export function isUTR(feature: Feature) {
  return UTR_REGEX.test(featureType(feature))
}

// Case-insensitive: GFF3 mandates uppercase `CDS`, but real-world files carry
// lowercase `cds`.
export function isCDS(feature: Feature) {
  return featureType(feature).toLowerCase() === 'cds'
}

// Case-insensitive like isCDS: matching exons case-sensitively would derive
// UTRs from only some exons. SO's kinds of exon count, as SGD writes a tRNA's
// `noncoding_exon`.
export function isExonType(type: string | undefined) {
  return type !== undefined && /(^|_)exon$/i.test(type)
}

export function isExon(feature: Feature) {
  return isExonType(featureType(feature))
}

/**
 * The rows that say what a transcript's exons are: those typed plain `exon`
 * where it has any, since a `coding_exon` or `noncoding_exon` beside one covers
 * bases it already does.
 */
export function exonRows(subs: Feature[]) {
  const exons = subs.filter(isExon)
  const plain = exons.filter(f => featureType(f).toLowerCase() === 'exon')
  return plain.length > 0 ? plain : exons
}

// FlyBase and WormBase write a row per intron, and SGD a
// `five_prime_UTR_intron` too
export function isIntron(feature: Feature) {
  return featureType(feature).toLowerCase().endsWith('intron')
}

export function isStopCodon(feature: Feature) {
  return featureType(feature).toLowerCase() === 'stop_codon'
}

// GENCODE's GFF3 gives a selenocysteine codon a row of type
// `stop_codon_redefined_as_selenocysteine`, and its GTF and Ensembl's one of
// type `Selenocysteine`
export function isSelenocysteine(feature: Feature) {
  return featureType(feature).toLowerCase().endsWith('selenocysteine')
}

// The child shapes whose gaps are introns: exon/CDS on an annotation,
// match_part on a sequence alignment, and block on a BED12 the gene heuristic
// declined to promote — an unstranded one, or a track with
// `geneHeuristic.enabled` off.
const SPLICED_PART_TYPES = new Set(['cds', 'match_part', 'block'])

export function isSplicedPart(feature: Feature) {
  return (
    isExon(feature) ||
    SPLICED_PART_TYPES.has(featureType(feature).toLowerCase())
  )
}

export function spanOf(feature: Feature): Span {
  return [feature.get('start'), feature.get('end')]
}

export interface ImpliedUTR {
  start: number
  end: number
  type: 'five_prime_UTR' | 'three_prime_UTR' | 'UTR'
  side: 'left' | 'right'
  // the exon the stretch was cut from, or the transcript itself when its
  // bounds were the only evidence
  source: Feature
}

function utrType(strand: number, left: boolean): ImpliedUTR['type'] {
  if (strand > 0) {
    return left ? 'five_prime_UTR' : 'three_prime_UTR'
  }
  if (strand < 0) {
    return left ? 'three_prime_UTR' : 'five_prime_UTR'
  }
  return 'UTR'
}

// Where a transcript with no exon rows is known to be transcribed past its
// CDS: under its stop_codon rows, and out to its own bounds on a side no UTR
// row touches, since a gap beside a UTR or CDS piece may be an intron. An intron
// the file names there is left out.
function transcribedPastCDS(
  transcript: Feature,
  subs: Feature[],
  named: Span[],
  [codeStart, codeEnd]: Span,
) {
  const [start, end] = spanOf(transcript)
  const stopCodon = subs.filter(isStopCodon).map(spanOf)
  const touched = (from: number, to: number) =>
    named.some(([utrStart, utrEnd]) => utrStart < to && utrEnd > from)
  const left = Math.min(codeStart, ...stopCodon.map(([s]) => s))
  const right = Math.max(codeEnd, ...stopCodon.map(([, e]) => e))
  return subtractSpans(
    [
      ...stopCodon,
      ...(start < left && !touched(start, codeStart)
        ? [[start, left] as const]
        : []),
      ...(right < end && !touched(codeEnd, end) ? [[right, end] as const] : []),
    ],
    subs.filter(isIntron).map(spanOf),
  )
}

/**
 * The untranslated stretches a coding transcript implies but does not name:
 * whatever of each exon lies outside the outer CDS bounds and under no UTR row.
 * Files often name one UTR and not the other, and a GTF's UTR rows leave out
 * the stop codon its CDS rows also leave out, so a side is filled piece by
 * piece rather than all or nothing. Where the transcript has no exons,
 * `transcribedPastCDS` stands in for them. Exons are the authority where they
 * exist, because bounds overhanging the exon union would invent a UTR over
 * untranscribed sequence, which malformed but real GFF does.
 *
 * The feature track draws these as synthesized subfeatures, the multiway
 * synteny lane draws them thin, and `transcribedSpans` counts them.
 */
export function impliedUTRs(
  transcript: Feature,
  subs: Feature[] = getSubfeatures(transcript),
): ImpliedUTR[] {
  let codeStart = Infinity
  let codeEnd = -Infinity
  for (const sub of subs) {
    if (isCDS(sub)) {
      codeStart = Math.min(codeStart, sub.get('start'))
      codeEnd = Math.max(codeEnd, sub.get('end'))
    }
  }
  if (codeStart === Infinity || isCDS(transcript)) {
    return []
  }
  const named = subs.filter(isUTR).map(spanOf)
  const strand = transcript.get('strand') ?? 0
  const out: ImpliedUTR[] = []
  const fill = (source: Feature, side: ImpliedUTR['side'], span: Span) => {
    const type = utrType(strand, side === 'left')
    for (const [start, end] of subtractSpans([span], named)) {
      out.push({ start, end, side, type, source })
    }
  }
  const exons = exonRows(subs)
  const pieces: { source: Feature; span: Span }[] =
    exons.length > 0
      ? exons.map(source => ({ source, span: spanOf(source) }))
      : transcribedPastCDS(transcript, subs, named, [codeStart, codeEnd]).map(
          span => ({ source: transcript, span }),
        )
  for (const { source, span } of pieces) {
    const [start, end] = span
    if (start < codeStart) {
      fill(source, 'left', [start, Math.min(end, codeStart)])
    }
    if (end > codeEnd) {
      fill(source, 'right', [Math.max(start, codeEnd), end])
    }
  }
  return out
}

// No intron is this short: a +1 frameshift skips one base between CDS rows, and
// the transcript still has it
export const FRAMESHIFT_GAP = 2

/**
 * What a transcript transcribes, its introns out: its exon rows as the file
 * wrote them, else its CDS and UTR rows and `impliedUTRs`, merged into the
 * exons they tile, else an alignment's or a BED12's blocks.
 */
export function transcribedSpans(transcript: Feature): Span[] {
  const subs = getSubfeatures(transcript)
  const exons = exonRows(subs)
  if (exons.length > 0) {
    return exons.map(spanOf)
  }
  const parts = subs.filter(isSplicedPart).map(spanOf)
  return subs.some(isCDS)
    ? mergeSpans(
        [
          ...parts,
          ...subs.filter(isUTR).map(spanOf),
          ...impliedUTRs(transcript, subs).map((u): Span => [u.start, u.end]),
        ],
        FRAMESHIFT_GAP,
      )
    : parts
}

/**
 * The outer bounds of a transcript's coding bases, undefined for one with no
 * CDS rows; a CDS with none is coding throughout. A GTF's CDS rows leave out
 * the stop codon, which HGVS, BED and GenBank count as coding, so its
 * `stop_codon` rows widen them; where the CDS already holds the stop codon they
 * change nothing.
 */
export function codingBounds(transcript: Feature): Span | undefined {
  let start = Infinity
  let end = -Infinity
  let codes = false
  for (const sub of getSubfeatures(transcript)) {
    const cds = isCDS(sub)
    if (cds || isStopCodon(sub)) {
      codes ||= cds
      start = Math.min(start, sub.get('start'))
      end = Math.max(end, sub.get('end'))
    }
  }
  return codes
    ? [start, end]
    : isCDS(transcript)
      ? spanOf(transcript)
      : undefined
}

/**
 * A transcript's CDS rows in the order given, with the stop codon a GTF writes
 * apart joined to the row it touches, or a row of its own across an intron.
 * Rows that overlap, as a -1 frameshift's do, stay apart.
 */
export function codingRows(transcript: Feature): Feature[] {
  const subs = getSubfeatures(transcript)
  const rows = subs.filter(isCDS)
  if (rows.length > 0) {
    for (const stop of subs.filter(isStopCodon)) {
      const [start, end] = spanOf(stop)
      let joined = false
      // every row it touches, so a CDS row the file repeats stays a repeat
      for (const [i, row] of rows.entries()) {
        if (row.get('start') <= end && start <= row.get('end')) {
          joined = true
          rows[i] = new SimpleFeature({
            ...row.toJSON(),
            start: Math.min(start, row.get('start')),
            end: Math.max(end, row.get('end')),
          })
        }
      }
      if (!joined) {
        rows.push(stop)
      }
    }
  }
  return rows
}
