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

// each dropped a misspelt key in silence
test.each([
  ['formatDetails', { features: {} }, 'FormatDetails'],
  ['formatAbout', { hideUri: true }, 'FormatAbout'],
  ['preferences', { scrollZooom: true }, 'Preferences'],
  ['hierarchical', { collapsed: true }, 'hierarchical'],
  ['hierarchical', { sort: { trackName: true } }, 'hierarchicalSort'],
])('a misspelt key in %s is named on the console', (slot, value, schema) => {
  const pluginManager = new PluginManager([])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  RootConfiguration({ pluginManager }).create({ [slot]: value })
  expect(warn.mock.calls.flat()).toEqual([
    expect.stringMatching(new RegExp(`^${schema} does not declare`)),
  ])
  warn.mockRestore()
})
