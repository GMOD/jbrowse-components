export const ASSEMBLY_PATTERN = '{assembly}'

export function laneTrackIds(
  entries: readonly string[],
  spellings: readonly string[],
) {
  return [
    ...entries.filter(entry => !entry.includes(ASSEMBLY_PATTERN)),
    ...entries
      .filter(entry => entry.includes(ASSEMBLY_PATTERN))
      .flatMap(entry =>
        spellings.map(name => entry.replaceAll(ASSEMBLY_PATTERN, name)),
      ),
  ]
}

/** Whether a trackId is one `entry` could name, whatever the genome. */
export function laneTrackIdMatcher(entry: string) {
  const [head = '', ...rest] = entry.split(ASSEMBLY_PATTERN)
  const tail = rest.at(-1)
  return (trackId: string) =>
    tail === undefined
      ? trackId === entry
      : trackId.length > entry.length - rest.length * ASSEMBLY_PATTERN.length &&
        trackId.startsWith(head) &&
        trackId.endsWith(tail)
}
