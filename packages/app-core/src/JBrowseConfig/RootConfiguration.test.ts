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

test.each([
  [{}, true, true],
  [{ disableAnalytics: true }, false, true],
  [{ disableAnalytics: false }, true, true],
  [{ analytics: { enabled: false } }, false, true],
  [{ formatAbout: { hideUris: true } }, true, false],
  [{ formatAbout: { hideUris: false } }, true, true],
  [{ formatAbout: { uris: { show: false } } }, true, false],
  // the current name wins where a config writes both
  [{ disableAnalytics: true, analytics: { enabled: true } }, true, true],
])('%j loads as analytics %p, About locations %p', (snap, analytics, uris) => {
  const pluginManager = new PluginManager([])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const config = RootConfiguration({ pluginManager }).create(snap)
  expect(readConfObject(config, ['analytics', 'enabled'])).toBe(analytics)
  expect(readConfObject(config, ['formatAbout', 'uris', 'show'])).toBe(uris)
  expect(warn).not.toHaveBeenCalled()
  warn.mockRestore()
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
