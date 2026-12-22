import { getSession } from '@jbrowse/core/util'
import { getRpcSessionId } from '@jbrowse/core/util/tracks'
import { onTrackAssembly } from '@jbrowse/display-kit/foundationView'
import { containingLgv } from '@jbrowse/plugin-linear-genome-view'

import type { StatusCallback } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

// The distinct values a tag takes over the regions the render fetches on the
// track's genomes, under the display's own read filter: `readPredicates` comes
// off `self` beside `adapterConfig` because both describe the same fetch, and a
// caller that passed one without the other would be enumerating a different read
// set than the track draws.
//
// Answers a `RegionTooLargeResult` instead where the display's own gate refuses
// a region. The gate judges each region by its bytes, so the regions have to be
// the render's too for the scan and the track to refuse alike.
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
    containingLgv(self)
      .bufferedVisibleRegions.map(b => b.region)
      .filter(r => onTrack(r.assemblyName)),
    r => r.assemblyName,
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
