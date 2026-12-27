import { openFeatureWidget, withFeatureDetails } from '@jbrowse/core/util'
import { createAdapterMetadataFetch } from '@jbrowse/core/util/adapterMetadata'

import type { RpcHandles } from '@jbrowse/core/rpc/RpcRegistry'
import type {
  Feature,
  FeatureWidgetTypeRef,
  ParentFeatureSummary,
} from '@jbrowse/core/util'
import type { AbortRotation } from '@jbrowse/core/util/createAbortRotation'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

export interface FeatureDetailsHost extends IStateTreeNode {
  adapterConfig: Record<string, unknown>
  featureWidgetType: FeatureWidgetTypeRef
  clickRotation: AbortRotation
}

/**
 * A factory called once per display inside an `.actions` closure, because the
 * header-metadata memo it holds has to outlive the click. The last click wins:
 * a second aborts the first and drops what it answers.
 */
export function createFeatureDetailsOpener(self: FeatureDetailsHost) {
  const fetchMetadata = createAdapterMetadataFetch(self)
  return (
    fetch: (handles: RpcHandles) => Promise<Feature | undefined>,
    parentFeature?: ParentFeatureSummary,
  ) => {
    let descriptions: unknown
    return withFeatureDetails(
      self,
      () =>
        self.clickRotation.run(async handles => {
          const feature = await fetch(handles)
          if (feature) {
            descriptions = await fetchMetadata()
          }
          return feature
        }),
      feature => {
        openFeatureWidget(self, feature.toJSON(), {
          widget: self.featureWidgetType,
          extra: { descriptions },
          feature,
          parentFeature,
        })
      },
    )
  }
}
