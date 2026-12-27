/**
 * Transcripts of one gene name, or `gene_id`, split into the genes they draw
 * as: those that overlap are one gene, and a copy at a separate locus is
 * another.
 */
export function overlappingRuns<T extends { start: number; end: number }>(
  items: T[],
) {
  const runs: { start: number; end: number; items: T[] }[] = []
  for (const item of items.toSorted((a, b) => a.start - b.start)) {
    const last = runs.at(-1)
    if (last && item.start < last.end) {
      last.items.push(item)
      last.end = Math.max(last.end, item.end)
    } else {
      runs.push({ start: item.start, end: item.end, items: [item] })
    }
  }
  return runs
}
