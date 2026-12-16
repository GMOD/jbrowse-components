import PluginManager from '@jbrowse/core/PluginManager'
import { readConfObject } from '@jbrowse/core/configuration'

import RootConfiguration from './RootConfiguration.ts'

test("v4's logoPath loads as logoLocation", () => {
  const pluginManager = new PluginManager([])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const config = RootConfiguration({ pluginManager }).create({
    logoPath: { uri: 'logo.svg', locationType: 'UriLocation' },
  })
  expect(readConfObject(config, 'logoLocation')).toMatchObject({
    uri: 'logo.svg',
  })
})
