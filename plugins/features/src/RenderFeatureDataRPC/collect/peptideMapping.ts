import { transcriptCDS } from '@jbrowse/core/util/translateTranscript'

import { aminoAcidsBySegment } from '../peptides/aggregateAminoAcids.ts'
import { uncutAtOrigin } from '../peptides/uncutAtOrigin.ts'

import type {
  AggregatedAminoAcid,
  CdsSegment,
} from '../peptides/aggregateAminoAcids.ts'
import type { RenderContext } from './renderContext.ts'
import type { Feature } from '@jbrowse/core/util'
import type { Span } from '@jbrowse/core/util/mergeSpans'

// The origin of a circular sequence `length` long splits a segment as an intron
// does, so a codon straddling it draws a part on each side. Only the 5'-most
// segment's phase is read, and that end is never the cut one.
function splitAtOrigin(cds: CdsSegment[], length: number) {
  return cds.flatMap(seg =>
    seg.start < length && seg.end > length
      ? [
          { ...seg, end: length },
          { ...seg, start: length },
        ]
      : [seg],
  )
}

// Returns CDS segments in transcription order. Shares the frameshift-guarding
// dedup with the peptide translation so protein indices align with the rendered
// rects.
export function cdsInTranscriptionOrder(
  feature: Feature,
  strand: number,
  circularLength = Infinity,
): CdsSegment[] {
  const cds = splitAtOrigin(transcriptCDS(feature), circularLength)
  return strand === -1 ? cds.reverse() : cds
}

// The amino acids of the whole feature that fall on one piece of it, moved from
// the whole's coordinates, which run past the origin, back onto the sequence.
function aminoAcidsOnPiece(
  bySegment: Map<string, AggregatedAminoAcid[]>,
  piece: Feature,
  length: number,
) {
  const pastOrigin = piece.get('originCut') === 'start'
  const shift = pastOrigin ? length : 0
  return new Map(
    [...bySegment.values()]
      .map(aminoAcids =>
        aminoAcids
          .filter(aa => aa.startBp >= length === pastOrigin)
          .map(aa => ({
            ...aa,
            startBp: aa.startBp - shift,
            endBp: aa.endBp - shift,
          })),
      )
      .filter(aminoAcids => aminoAcids.length > 0)
      .map(aminoAcids => [
        `${Math.min(...aminoAcids.map(aa => aa.startBp))}-${Math.max(...aminoAcids.map(aa => aa.endBp))}`,
        aminoAcids,
      ]),
  )
}

// Returns undefined when the feature has no pre-translated peptide (zoomed out,
// or showAminoAcids off) so callers fall back to plain boxes.
export function aminoAcidsByFeature(feature: Feature, ctx: RenderContext) {
  const strand = feature.get('strand') ?? 0
  const peptide = ctx.peptideDataMap?.get(feature.id())
  if (!peptide) {
    return undefined
  }
  const uncut = uncutAtOrigin(feature)
  const bySegment = aminoAcidsBySegment(
    cdsInTranscriptionOrder(uncut?.feature ?? feature, strand, uncut?.length),
    peptide.protein,
    strand,
    peptide.translExceptIndices,
  )
  return uncut ? aminoAcidsOnPiece(bySegment, feature, uncut.length) : bySegment
}

// A cleavage falls between residues, so each codon belongs to exactly one
// product: a codon straddling a non-codon-aligned boundary goes to the product
// its start lands in, never to both. A product over several lines takes each
// residue once.
export function aminoAcidsInSpans(
  aminoAcids: AggregatedAminoAcid[],
  spans: Span[],
) {
  return aminoAcids.filter(aa =>
    spans.some(([start, end]) => aa.startBp >= start && aa.startBp < end),
  )
}
