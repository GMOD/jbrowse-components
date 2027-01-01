import { openFeatureWidget } from './openFeatureWidget.ts'
import { getRpcSessionId } from './parentWalk.ts'
import { getRpcHost } from './sessionServices.ts'
import SimpleFeature from './simpleFeature.ts'
import { withFeatureDetails } from './withFeatureDetails.ts'

import type { createAbortRotation } from './createAbortRotation.ts'
import type { CoreGetEncodedLayersArgs } from './markEncodingTypes.ts'
import type { FeatureWidgetTypeRef } from './openFeatureWidget.ts'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * #api
 * Open the feature widget on the feature behind one instance of a
 * `CoreGetEncodedLayers` answer. A display holds channels, not records, so it
 * sends `CoreGetEncodedFeature` the request the instance's region came back
 * under, and the worker answers the entry of `layer`'s list that the
 * instance's `featureIndex` names: the record as the adapter wrote it, whole
 * across a circular origin, or the bin or run the steps made. A second click
 * aborts the first request. `panel` is for a feature not of the display's own
 * kind: `{}` opens the base feature panel.
 */
export function selectEncodedFeature(
  self: IStateTreeNode & { featureWidgetType: FeatureWidgetTypeRef },
  rotation: ReturnType<typeof createAbortRotation>,
  args: Omit<CoreGetEncodedLayersArgs, 'byteLimit'> & {
    layer: number
    featureIndex: number
  },
  panel: { widget?: FeatureWidgetTypeRef } = { widget: self.featureWidgetType },
) {
  void withFeatureDetails(
    self,
    async () => {
      const feature = await rotation.run(handles =>
        getRpcHost(self).rpcManager.call(
          getRpcSessionId(self),
          'CoreGetEncodedFeature',
          { ...args, ...handles },
        ),
      )
      return feature ? new SimpleFeature(feature) : undefined
    },
    feature => {
      openFeatureWidget(self, feature.toJSON(), {
        feature,
        ...panel,
      })
    },
  )
}
