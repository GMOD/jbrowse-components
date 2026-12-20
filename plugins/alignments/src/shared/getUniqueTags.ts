import { getSession } from '@jbrowse/core/util'
import { getRpcSessionId } from '@jbrowse/core/util/tracks'
import { onTrackAssembly } from '@jbrowse/display-kit/foundationView'
import { containingLgv } from '@jbrowse/plugin-linear-genome-view'

import type { StatusCallback } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

// The distinct values a tag takes over the visible blocks on the track's
// genomes, under the display's own read filter — `readPredicates` comes off `self`
// beside `adapterConfig` because both describe the same fetch, and a caller
// that passed one without the other would be enumerating a different read set
// than the track draws.
//
// Answers a `RegionTooLargeResult` instead where the display's own gate refuses
// the region, for the same reason `resolvedByteLimit` is read off `self` here:
// this scan is the render fetch's download without its budget, and the two have
// to agree about which regions are affordable.
export async function getUniqueTags({
  self,
  tag,
  opts,
}: {
  self: IStateTreeNode & {
    adapterConfig: Record<string, unknown>
    readPredicates: FieldPredicate[]
    resolvedByteLimit: () => number | undefined
  }
  tag: string
  opts?: {
    signal?: AbortSignal
    statusCallback?: StatusCallback
  }
}) {
  const { rpcManager } = getSession(self)
  const { adapterConfig, readPredicates: filter } = self
  const sessionId = getRpcSessionId(self)
  const onTrack = onTrackAssembly(self)
  // One call per genome, since a call renames its regions on one assembly and
  // refuses a second; a view showing the track on two genomes unions them.
  const byAssembly = Map.groupBy(
    containingLgv(self).staticBlocks.contentBlocks.filter(b =>
      onTrack(b.assemblyName),
    ),
    b => b.assemblyName,
  )
  const results = await Promise.all(
    [...byAssembly.values()].map(regions =>
      rpcManager.call(sessionId, 'PileupGetGlobalValueForTag', {
        adapterConfig,
        tag,
        filter,
        byteLimit: self.resolvedByteLimit(),
        regions,
        ...opts,
      }),
    ),
  )
  const values = new Set<string>()
  for (const result of results) {
    if (!Array.isArray(result)) {
      return result
    }
    for (const value of result) {
      values.add(value)
    }
  }
  return [...values]
}
