import { getSession } from '@jbrowse/core/util'

import { placeIndexSnp } from './indexSnp.ts'

import type { LdJoin } from '../GWASAdapter/ldJoin.ts'
import type { Region } from '@jbrowse/core/util'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * The LD join one region's fetch asks its adapters for, or undefined where the
 * index SNP sits on another contig or names no `chr:bp`. The contig goes by all
 * its names, so each study's LD file is read by the one it uses.
 */
export function ldJoinFor(
  self: IStateTreeNode,
  indexSnp: string,
  { assemblyName, refName }: Region,
): LdJoin | undefined {
  const index = placeIndexSnp(self, indexSnp, assemblyName)
  return index?.refName === refName
    ? {
        start: index.start,
        refNames: getSession(self)
          .assemblyManager.get(assemblyName)
          ?.namesByCanonicalRefName?.get(refName) ?? [refName],
      }
    : undefined
}
