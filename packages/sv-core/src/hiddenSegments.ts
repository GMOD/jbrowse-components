// A split-read connector joining two segments of a read across segments the
// view never fetched: not a junction of the read, though the relation of its
// two ends is still measured. Shared wording for the alignments display and the
// breakpoint split view.

export const THROUGH_HIDDEN_LABEL =
  'Split read (skips parts aligned outside this view)'

export function hiddenSegmentsNote(segments: readonly { loc: string }[]) {
  return `skipped parts: ${segments.map(s => s.loc).join(', ')}`
}

/**
 * The hover lines under such a connector's first: the loci of the parts it skips,
 * then how its two ends relate (`relation`, a split class as a noun phrase),
 * left out where that says nothing, as for an inter-chromosomal pair.
 */
export function throughHiddenLines(
  segments: readonly { loc: string }[],
  relation: string | undefined,
) {
  return [
    hiddenSegmentsNote(segments),
    ...(relation === undefined ? [] : [`ends relate as: ${relation}`]),
  ]
}
