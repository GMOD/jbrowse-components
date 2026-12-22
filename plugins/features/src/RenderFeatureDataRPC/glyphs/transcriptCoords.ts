import { isTransSpliced } from '@jbrowse/core/util/translateTranscript'

import { mergeSpans } from '../../shared/mergeSpans.ts'
import { transcribedSpans } from '../splicedParts.ts'
import { getSubfeatures, isCDS, isExon, isStopCodon } from '../util.ts'

import type { Span } from '../../shared/mergeSpans.ts'
import type { TranscriptCoords } from '../rpcTypes.ts'
import type { FeatureLayout } from '../types.ts'

// Raw geometry only: the c./n. arithmetic lives on the main thread, which needs
// the same exon walk anyway to place the cursor.
//
// Reads the FEATURE, never `layout.children`: that list is what the glyph
// DRAWS, CDS and UTR boxes rather than exons, so deriving coordinates from it
// would make an HGVS position a function of the glyph.
//
// Exons come back in TRANSCRIPTION order, so index/2 + 1 is the exon number a
// clinical report would use and a walk visits bases 5'→3'. Undefined unless the
// glyph is transcript-shaped: a match → match_part chain has blocks, not exons,
// and numbering them "exon 3/7" would be a lie. Undefined too for a transcript
// with no strand, which has no 5' end to count from, for a trans-spliced one,
// whose exons are not transcribed in genome order, and for a piece of one cut at
// a circular origin, which holds some of the exons.
//
// The coding extent is the outer min/max over the CDS rows rather than each
// segment: the exonic walk that turns this into a c. position skips introns, so
// the outer bounds place c.1 and c.*1 on their own. A GTF's CDS rows leave out
// the stop codon, which HGVS counts as coding, so its `stop_codon` rows widen
// the extent; where the CDS already holds the stop codon they change nothing.
export function transcriptCoords(
  layout: FeatureLayout,
): TranscriptCoords | undefined {
  const { feature, glyphType } = layout
  const strand = feature.get('strand')
  const exons: Span[] = []
  const stopCodon: Span[] = []
  let codeStart = Infinity
  let codeEnd = -Infinity
  for (const sub of getSubfeatures(feature)) {
    const span: Span = [sub.get('start'), sub.get('end')]
    if (isExon(sub)) {
      exons.push(span)
    } else if (isCDS(sub)) {
      codeStart = Math.min(codeStart, span[0])
      codeEnd = Math.max(codeEnd, span[1])
    } else if (isStopCodon(sub)) {
      stopCodon.push(span)
    }
  }
  const coding: Span | undefined =
    codeStart < codeEnd
      ? [
          Math.min(codeStart, ...stopCodon.map(([start]) => start)),
          Math.max(codeEnd, ...stopCodon.map(([, end]) => end)),
        ]
      : undefined

  let spans = exons
  if (spans.length === 0) {
    if (glyphType !== 'ProcessedTranscript') {
      return undefined
    }
    spans = [...transcribedSpans(feature), ...stopCodon]
  }
  const merged = mergeSpans(spans)
  if (
    merged.length === 0 ||
    !strand ||
    feature.get('originCut') !== undefined ||
    isTransSpliced(feature)
  ) {
    return undefined
  }
  if (strand === -1) {
    merged.reverse()
  }
  return { exons: merged.flat(), strand, coding }
}
