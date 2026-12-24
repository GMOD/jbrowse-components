import type { Region } from '@jbrowse/core/util/types'

export interface InsertionSite {
  refName: string
  pos: number
  length: number
}

/**
 * `regions` with `length` columns opened at an insertion: the region holding it
 * cut in two around a region of its own. Its refName is no contig's, so a
 * coordinate lookup never lands in it. Undefined where no region holds the
 * position inside it, an insertion already open included.
 */
export function withInsertionExpanded(
  regions: readonly Region[],
  { refName, pos, length }: InsertionSite,
): Region[] | undefined {
  const index = regions.findIndex(
    r => !r.insertion && r.refName === refName && r.start < pos && r.end > pos,
  )
  const region = regions[index]
  if (!region) {
    return undefined
  }
  const { assemblyName, reversed } = region
  const parts: Region[] = [
    { ...region, end: pos },
    {
      assemblyName,
      refName: `${refName}:insertion@${pos}`,
      start: 0,
      end: length,
      reversed,
      insertion: { refName, pos },
    },
    { ...region, start: pos },
  ]
  return [
    ...regions.slice(0, index),
    ...(reversed ? parts.reverse() : parts),
    ...regions.slice(index + 1),
  ]
}

/** `regions` with the insertion at `index` closed and its two halves rejoined. */
export function withInsertionCollapsed(
  regions: readonly Region[],
  index: number,
): Region[] {
  const before = regions[index - 1]
  const after = regions[index + 1]
  const joined =
    before &&
    after &&
    !before.insertion &&
    !after.insertion &&
    before.refName === after.refName &&
    before.assemblyName === after.assemblyName &&
    !!before.reversed === !!after.reversed &&
    (before.end === after.start || after.end === before.start)
      ? {
          ...before,
          start: Math.min(before.start, after.start),
          end: Math.max(before.end, after.end),
        }
      : undefined
  return joined
    ? [...regions.slice(0, index - 1), joined, ...regions.slice(index + 2)]
    : regions.filter((_, i) => i !== index)
}

/** `regions` with every expanded insertion closed. */
export function withoutInsertions(regions: Region[]): Region[] {
  const index = regions.findIndex(r => r.insertion)
  return index === -1
    ? regions
    : withoutInsertions(withInsertionCollapsed(regions, index))
}
