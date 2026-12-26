import type { AugmentedRegion } from '../../util/types/index.ts'
import type { BaseFeatureDataAdapter } from './BaseFeatureDataAdapter.ts'
import type { BaseOptions } from './types.ts'

/**
 * The region under one member's own name for its contig, for an adapter over
 * several files, where those files disagree on it (`fileRefNames`).
 */
export async function memberRegion<R extends AugmentedRegion>(
  member: Pick<BaseFeatureDataAdapter, 'getRefNames'>,
  region: R,
  opts?: BaseOptions,
): Promise<R> {
  if (!region.fileRefNames) {
    return region
  }
  const own = new Set(await member.getRefNames(opts))
  const refName = own.has(region.refName)
    ? undefined
    : region.fileRefNames.find(name => own.has(name))
  return refName ? { ...region, refName } : region
}
