import { stateModelFactory as BaseFeatureWidgetStateModelF } from '@jbrowse/core/BaseFeatureWidget'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import WidgetType from '@jbrowse/core/pluggableElementTypes/WidgetType'
import { lazyWithPreload } from '@jbrowse/core/util/lazyWithPreload'
import { getParent, types } from '@jbrowse/mobx-state-tree'

import { isSyntenyLevel } from '../LinearSyntenyViewHelper/parentViewDuck.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { LodTier } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { SimpleFeatureSerialized } from '@jbrowse/core/util'

const configSchema = ConfigurationSchema('SyntenyFeatureWidget', {})

/**
 * #stateModel SyntenyFeatureWidget
 * #category Widget
 * The feature-details widget a synteny feature opens, which is
 * `BaseFeatureWidget` plus the band that was clicked.
 */
function stateModelF(pluginManager: PluginManager) {
  return types
    .compose(
      BaseFeatureWidgetStateModelF(pluginManager),
      types.model('SyntenyFeatureWidget', {
        /**
         * #property
         */
        type: types.literal('SyntenyFeatureWidget'),
        /**
         * #property
         * the feature cut to the stretch of matches that was clicked, where the
         * ribbon is drawn as several
         */
        stretch: types.frozen<SimpleFeatureSerialized | undefined>(),
        /**
         * #property
         * the level of detail a clicked ribbon was fetched at, which finds its
         * record again. Unset where the feature came with its whole record
         */
        lodTier: types.frozen<LodTier | undefined>(),
      }),
    )
    .views(self => ({
      /**
       * #getter
       * The band the feature was clicked in, read off the widget's own track so
       * it follows the band when rows are added or removed. Undefined for a
       * synteny track open in a plain linear genome view.
       */
      get level(): number | undefined {
        const { track } = self
        const container: unknown = track ? getParent(track, 2) : undefined
        return isSyntenyLevel(container) ? container.level : undefined
      },
    }))
}

export default function SyntenyFeatureWidgetF(pluginManager: PluginManager) {
  pluginManager.addWidgetType(
    () =>
      new WidgetType({
        name: 'SyntenyFeatureWidget',
        discardOnClose: true,
        heading: 'Synteny feature details',
        configSchema,
        stateModel: stateModelF(pluginManager),
        ReactComponent: lazyWithPreload(
          () => import('./SyntenyFeatureDetail.tsx'),
        ),
      }),
  )
}
