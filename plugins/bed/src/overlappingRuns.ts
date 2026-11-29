// Same-named transcripts that overlap are one gene; a copy of the name at a
// separate locus is another. BigBedAdapter draws genes by this rule and
// BigBedTextSearchAdapter lands a search on them by it.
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
