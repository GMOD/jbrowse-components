import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { WidgetType } from '@jbrowse/core/pluggableElementTypes'
import { lazyWithPreload } from '@jbrowse/core/util/lazyWithPreload'

import RowArrangementHeading from './RowArrangementHeading.tsx'
import rowArrangementHelp from './RowArrangementHelp.tsx'
import { ROW_ARRANGEMENT_WIDGET } from './constants.ts'
import { stateModelFactory } from './stateModel.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export { openRowArrangementDrawer } from './openRowArrangementDrawer.ts'

/**
 * #api
 * Registers the drawer widget the row displays' "Edit colors/arrangement..."
 * row opens. The wiggle plugin calls it once; the variant display opens it by
 * name.
 */
export function registerRowArrangementWidget(pluginManager: PluginManager) {
  pluginManager.addWidgetType(
    () =>
      new WidgetType({
        name: ROW_ARRANGEMENT_WIDGET,
        discardOnClose: true,
        minimalHeader: true,
        HeadingComponent: RowArrangementHeading,
        helpText: rowArrangementHelp,
        configSchema: ConfigurationSchema(ROW_ARRANGEMENT_WIDGET, {}),
        stateModel: stateModelFactory(pluginManager),
        ReactComponent: lazyWithPreload(
          () => import('./RowArrangementWidget.tsx'),
        ),
      }),
  )
}
