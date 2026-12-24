// A half-open `[start, end)` interval, unitless: the worker merges bp spans and
// the main-thread packer merges px spans.
export type Span = [start: number, end: number]

/**
 * Merges overlapping and touching spans, and those up to `maxGap` apart, into a
 * disjoint set, ascending by start. `<=` rather than `<` so spans that merely
 * abut join: the CDS and UTR halves of one exon abut exactly and are one exonic
 * piece. Sorts a copy, because callers go on to use their list in its original
 * order.
 */
export function mergeSpans(
  spans: readonly (readonly [number, number])[],
  maxGap = 0,
): Span[] {
  const merged: Span[] = []
  for (const [start, end] of [...spans].sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1)
    if (last && start <= last[1] + maxGap) {
      last[1] = Math.max(last[1], end)
    } else {
      merged.push([start, end])
    }
  }
  return merged
}

/** The stretches of `spans` that no span in `removed` covers, ascending. */
export function subtractSpans(
  spans: readonly (readonly [number, number])[],
  removed: readonly (readonly [number, number])[],
): Span[] {
  const cuts = mergeSpans(removed)
  return mergeSpans(spans).flatMap(([start, end]) => {
    const kept: Span[] = []
    let cursor = start
    for (const [cutStart, cutEnd] of cuts) {
      if (cutStart < end && cutEnd > cursor) {
        if (cutStart > cursor) {
          kept.push([cursor, cutStart])
        }
        cursor = cutEnd
      }
    }
    if (cursor < end) {
      kept.push([cursor, end])
    }
    return kept
  })
}
