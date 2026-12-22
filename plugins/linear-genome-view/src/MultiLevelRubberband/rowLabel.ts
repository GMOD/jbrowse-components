export function rowLabels(views: { assemblyDisplayNames: string[] }[]) {
  const names = views.map(
    (view, idx) => view.assemblyDisplayNames.join(', ') || `Row ${idx + 1}`,
  )
  const counts = new Map<string, number>()
  for (const name of names) {
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return names.map((name, idx) =>
    counts.get(name)! > 1 ? `${name} (row ${idx + 1})` : name,
  )
}
