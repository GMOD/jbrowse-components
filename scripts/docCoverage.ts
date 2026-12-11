export function coverageChanges(
  counts: Record<string, number>,
  baseline: Record<string, number>,
) {
  return {
    grew: Object.entries(counts).filter(
      ([title, count]) => count > (baseline[title] ?? 0),
    ),
    fell: Object.entries(counts).filter(
      ([title, count]) => count < (baseline[title] ?? 0),
    ),
    missing: Object.keys(baseline).filter(
      title => !Object.hasOwn(counts, title),
    ),
  }
}
