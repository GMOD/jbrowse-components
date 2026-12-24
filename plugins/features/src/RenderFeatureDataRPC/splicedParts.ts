import {
  isGeneLikeType,
  isSequenceMatchType,
  mergeIntervals,
} from '@jbrowse/core/util'
import {
  getSubfeatures,
  isSplicedPart,
  transcribedSpans,
} from '@jbrowse/core/util/transcriptGeometry'

import { holdsCDSRows } from './glyphs/glyphUtils.ts'

import type { Feature } from '@jbrowse/core/util'

export function getSplicedParts(transcripts: Feature[]) {
  return transcripts.flatMap(transcript =>
    getSubfeatures(transcript).filter(isSplicedPart),
  )
}

export function featureHasSplicedParts(feature: Feature) {
  return getSubfeatures(feature).some(isSplicedPart)
}

export function exonIntervals(transcripts: Feature[]) {
  return transcripts.flatMap(transcribedSpans).map(([start, end]) => ({
    start,
    end,
  }))
}

// A transcript carries spliced parts without being one, and wins over the
// feature's own parts: a gene carrying both mRNA children and stray exon
// children of its own is still a gene, and reading it as one transcript would
// silently merge every isoform.
export function getTranscripts(feature?: Feature): Feature[] {
  const children = feature
    ? getSubfeatures(feature).filter(
        f =>
          holdsCDSRows(f) || (!isSplicedPart(f) && featureHasSplicedParts(f)),
      )
    : []
  return children.length > 0
    ? children
    : feature && featureHasSplicedParts(feature)
      ? [feature]
      : []
}

export function hasIntrons(transcripts: Feature[]) {
  const intervals = exonIntervals(transcripts)
  return intervals.length > 1 && mergeIntervals(intervals, 0).length > 1
}

// The dialog offers each transcript as well as their union, so any scope with
// an intron is worth opening it for: an isoform that retains an intron another
// splices out makes the union contiguous while the spliced isoform collapses.
export function hasCollapsibleIntrons(transcripts: Feature[]) {
  return (
    transcripts.some(t => hasIntrons([t])) ||
    (transcripts.length > 1 && hasIntrons(transcripts))
  )
}

/**
 * Whether "Collapse introns..." has a gap to close on this feature. A gap alone is
 * not enough — a repeat_region's parts leave gaps too — so the type has to be
 * one whose parts introns separate: a gene or one of its transcripts, or a
 * sequence alignment, whose `match_part` children are the aligned blocks.
 */
export function collapsibleIntronsOf(feature: Feature) {
  const type = feature.get('type')
  return (
    (isGeneLikeType(type) || isSequenceMatchType(type)) &&
    hasCollapsibleIntrons(getTranscripts(feature))
  )
}
