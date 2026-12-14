/**
 * An assembly config whose sequence lives in the config itself. Each ref is
 * given its bases, or a length that fills with `a`, and runs from 0 to the end
 * of them. Spread the result to add `aliases` or `refNameAliases`.
 */
export function sequenceAssembly(
  name: string,
  refs: Record<string, string | number>,
) {
  return {
    name,
    sequence: {
      type: 'ReferenceSequenceTrack',
      trackId: `${name}_refseq`,
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: Object.entries(refs).map(([refName, bases]) => {
          const seq = typeof bases === 'string' ? bases : 'a'.repeat(bases)
          return {
            refName,
            uniqueId: `${name}-${refName}`,
            start: 0,
            end: seq.length,
            seq,
          }
        }),
      },
    },
  }
}
