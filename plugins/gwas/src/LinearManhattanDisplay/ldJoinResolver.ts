import { getSession } from '@jbrowse/core/util'

import { placeIndexSnp } from './indexSnp.ts'

import type { LdJoin } from '../GWASAdapter/ldJoin.ts'
import type { Region } from '@jbrowse/core/util'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * Whether a `GWASAdapter` has an LD file, or any study does where
 * `MultiWiggleAdapter` stacks several.
 */
export function suppliesLd({
  ldAdapter,
  subadapters,
}: Record<string, unknown>): boolean {
  return (
    ldAdapter !== undefined ||
    (Array.isArray(subadapters) &&
      subadapters.some((study: Record<string, unknown>) => suppliesLd(study)))
  )
}

/**
 * The LD join one region's fetch asks its adapters for, or null where the
 * index SNP sits on another contig or names no `chr:bp`. The contig goes by all
 * its names, so each study's LD file is read by the one it uses.
 */
export function ldJoinFor(
  self: IStateTreeNode,
  indexSnp: string,
  { assemblyName, refName }: Region,
): LdJoin | null {
  const index = placeIndexSnp(self, indexSnp, assemblyName)
  return index?.refName === refName
    ? {
        start: index.start,
        refNames: getSession(self)
          .assemblyManager.get(assemblyName)
          ?.namesByCanonicalRefName?.get(refName) ?? [refName],
      }
    : null
}
