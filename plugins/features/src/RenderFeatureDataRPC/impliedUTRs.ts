import { mergeSpans, subtractSpans } from '../shared/mergeSpans.ts'
import { getSubfeatures, isCDS, isExon, isStopCodon, isUTR } from './util.ts'

import type { Span } from '../shared/mergeSpans.ts'
import type { Feature } from '@jbrowse/core/util'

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

const spanOf = (f: Feature): Span => [f.get('start'), f.get('end')]

// Where a transcript with no exon rows is known to be transcribed past its
// CDS: under its stop_codon rows, and out to its own bounds on a side no UTR
// row touches, since a gap beside a UTR or CDS piece may be an intron.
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
  return mergeSpans([
    ...stopCodon,
    ...(start < left && !touched(start, codeStart)
      ? [[start, left] as const]
      : []),
    ...(right < end && !touched(codeEnd, end) ? [[right, end] as const] : []),
  ])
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
 * synteny lane draws them thin, and the transcript coordinates count them.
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
  const exons = subs.filter(isExon)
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
