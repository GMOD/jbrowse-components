import type { Feature } from '@jbrowse/core/util'

export type AlignmentOpsById = ReadonlyMap<string, Uint32Array>

export const NO_OPS: AlignmentOpsById = new Map()

/**
 * Indels of an alignment with no matched base between them: packed CIGAR
 * `ops`, from `own` on its record and `mate` on the other lane, in the
 * record's order
 */
export interface IndelChange {
  own: number
  mate: number
  ops: readonly number[]
}

/**
 * What an alignment has either side of a run, up to the next one or the edge of
 * the fetched window
 */
export interface GapsBeside {
  before?: IndelChange
  after?: IndelChange
}

/** by a run's id, and beside the features, so nothing that shows one shows it */
export type GapsBesideById = ReadonlyMap<string, GapsBeside>

export const NO_GAPS_BESIDE: GapsBesideById = new Map()

export interface LaneLinks {
  links: Feature[]
  ops: AlignmentOpsById
  gapsBeside?: GapsBesideById
}

export function lanePairKey(upper: string, lower: string) {
  return `${upper}|${lower}`
}
