import { lazy } from 'react'

import Plugin from '@jbrowse/core/Plugin'

import ConfigurationEditorWidgetF from './ConfigurationEditorWidget/index.ts'
import { registerConfigAdapters } from './adapters.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

const LazyConfigurationEditorComponent = lazy(
  () =>
    import('./ConfigurationEditorWidget/components/ConfigurationEditor.tsx'),
)

export default class ConfigurationPlugin extends Plugin {
  name = 'ConfigurationPlugin'

  install(pluginManager: PluginManager) {
    registerConfigAdapters(pluginManager)
    ConfigurationEditorWidgetF(pluginManager)
  }
}

export { LazyConfigurationEditorComponent as ConfigurationEditor }
