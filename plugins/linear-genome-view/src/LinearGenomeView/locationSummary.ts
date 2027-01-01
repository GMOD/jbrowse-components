import { toLocale } from '@jbrowse/core/util'

interface Span {
  assemblyName: string
  refName: string
  start: number
  end: number
}

/**
 * Whether every region of a genome is among the displayed ones from end to end
 */
export function coversGenome(
  displayed: readonly Span[],
  genome: readonly Omit<Span, 'assemblyName'>[],
) {
  const spans = new Map(displayed.map(r => [r.refName, r]))
  return (
    genome.length > 1 &&
    genome.every(({ refName, start, end }) => {
      const span = spans.get(refName)
      return span !== undefined && span.start <= start && span.end >= end
    })
  )
}

/**
 * What a view of several regions shows, for the location box to draw where the
 * exact locations do not fit it. The count leads, since a long one is cut too.
 * Regions of two assemblies get none: their chromosomes can share names.
 */
export function locationSummary(spans: readonly Span[], wholeGenome: boolean) {
  const [first] = spans
  if (
    first === undefined ||
    spans.some(s => s.assemblyName !== first.assemblyName)
  ) {
    return undefined
  }
  if (wholeGenome) {
    return 'Whole genome'
  }
  if (spans.length === 1) {
    return undefined
  }
  if (spans.some(s => s.refName !== first.refName)) {
    const names = new Set(spans.map(s => s.refName))
    return `${toLocale(spans.length)} regions: ${[...names].join(', ')}`
  }
  const start = Math.round(Math.min(...spans.map(s => s.start)))
  const end = Math.round(Math.max(...spans.map(s => s.end)))
  return `${toLocale(spans.length)} pieces of ${first.refName}:${toLocale(start + 1)}..${toLocale(end)}`
}
