import { getSession } from '@jbrowse/core/util'
import { getRpcSessionId } from '@jbrowse/core/util/tracks'
import { scanFetchedRegions } from '@jbrowse/display-kit/foundationView'

import type { StatusCallback } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

// The distinct values a tag takes over the reads the render fetches, under the
// display's own read filter: `readPredicates` comes off `self` beside
// `adapterConfig` because both describe the same fetch, and a caller that passed
// one without the other would be enumerating a different read set than the track
// draws.
export function getUniqueTags({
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
  return scanFetchedRegions(
    self,
    regions =>
      rpcManager.call(getRpcSessionId(self), 'PileupGetGlobalValueForTag', {
        adapterConfig,
        tag,
        filter,
        byteLimit: self.resolvedByteLimit(),
        regions,
        ...opts,
      }),
    answers => [...new Set(answers.flat())],
  )
}
