import { lowerBound } from '@jbrowse/core/util/binarySearch'

/**
 * Per-bp secondary depth as runs: each start is where the depth changes to its
 * value, which holds until the next start. Empty when there is none.
 */
export function secondaryDepthRuns(
  secondaryDepths: Float32Array,
  startPos: number,
) {
  const starts: number[] = []
  const values: number[] = []
  let prev = 0
  for (let i = 0; i < secondaryDepths.length; i++) {
    const d = secondaryDepths[i]!
    if (d !== prev) {
      starts.push(startPos + i)
      values.push(d)
      prev = d
    }
  }
  if (prev !== 0) {
    starts.push(startPos + secondaryDepths.length)
    values.push(0)
  }
  return {
    secondaryDepthRunStarts: Uint32Array.from(starts),
    secondaryDepthRunValues: Float32Array.from(values),
  }
}

export interface SecondaryDepthRuns {
  secondaryDepthRunStarts: Uint32Array
  secondaryDepthRunValues: Float32Array
}

/** The secondary depth at one position, read off its runs. */
export function secondaryDepthAt(runs: SecondaryDepthRuns, position: number) {
  const i = lowerBound(runs.secondaryDepthRunStarts, position + 1) - 1
  return i >= 0 ? runs.secondaryDepthRunValues[i]! : 0
}
