import type { AxisSpans } from '@jbrowse/synteny-core'

/** A fetch's alignments as spans on its two rows, each at that row's zoom. */
export function alignmentAxesOf(
  data: {
    starts: ArrayLike<number>
    ends: ArrayLike<number>
    refNameIds: ArrayLike<number>
    mateStarts: ArrayLike<number>
    mateEnds: ArrayLike<number>
    mateRefNameIds: ArrayLike<number>
  },
  [query, target]: readonly [number, number],
): [AxisSpans, AxisSpans] {
  return [
    {
      starts: data.starts,
      ends: data.ends,
      refNameIds: data.refNameIds,
      bpPerPx: query,
    },
    {
      starts: data.mateStarts,
      ends: data.mateEnds,
      refNameIds: data.mateRefNameIds,
      bpPerPx: target,
    },
  ]
}
