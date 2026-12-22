import { getSession } from '@jbrowse/core/util'
import { mergeGroupByCandidates } from '@jbrowse/core/util/groupByCandidates'
import { getRpcSessionId } from '@jbrowse/core/util/tracks'
import { scanFetchedRegions } from '@jbrowse/display-kit/foundationView'

import type { GetGroupByCandidatesArgs } from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { AttributeScanOptions } from '@jbrowse/display-kit/AttributeFieldInput'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

export interface GroupByScanModel extends IStateTreeNode {
  adapterConfig: Record<string, unknown>
  // The same admission the render fetch sends, so a value only filtered-out
  // features carry never counts as a section.
  rpcProps: () => Pick<
    GetGroupByCandidatesArgs,
    'displayConfig' | 'soloFeatureIds' | 'hiddenFeatureIds'
  >
  // The display's own gate budget, so the scan is refused wherever the render
  // fetch would be rather than downloading a region the track refused.
  resolvedByteLimit: () => number | undefined
}

export type GroupByScanOptions = AttributeScanOptions

// The attributes the fetched features carry and the sections each would make,
// read off the render fetch's own download.
export function scanGroupByCandidates(
  self: GroupByScanModel,
  opts: GroupByScanOptions,
) {
  const { displayConfig, soloFeatureIds, hiddenFeatureIds } = self.rpcProps()
  return scanFetchedRegions(
    self,
    regions =>
      getSession(self).rpcManager.call(
        getRpcSessionId(self),
        'GetBasicGroupByCandidates',
        {
          adapterConfig: self.adapterConfig,
          displayConfig,
          soloFeatureIds,
          hiddenFeatureIds,
          byteLimit: self.resolvedByteLimit(),
          regions,
          ...opts,
        },
      ),
    mergeGroupByCandidates,
  )
}
