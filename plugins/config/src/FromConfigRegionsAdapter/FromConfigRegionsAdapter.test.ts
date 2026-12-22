import PluginManager from '@jbrowse/core/PluginManager'
import { REGIONS_ONLY } from '@jbrowse/core/data_adapters/dataAdapterCache'

import ConfigurationPlugin from '../index.ts'
import Adapter from './FromConfigRegionsAdapter.ts'
import regionsConfigSchema from './configSchema.ts'

test('adapter can fetch regions 1', async () => {
  const features = [
    { uniqueId: 'one', refName: 'ctgA', start: 250, end: 400 },
    { uniqueId: 'two', refName: 'ctgA', start: 150, end: 300 },
    { uniqueId: 'three', refName: 'ctgB', start: 50, end: 60 },
  ]
  const adapter = new Adapter(regionsConfigSchema.create({ features }))
  const result = await adapter.getRegions()
  expect(result).toEqual([
    { refName: 'ctgA', start: 150, end: 400 },
    { refName: 'ctgB', start: 50, end: 60 },
  ])
})

test('adapter keeps the refNames in the order the config gives', async () => {
  const features = [
    { uniqueId: 'three', refName: 'ctgB', start: 50, end: 60 },
    { uniqueId: 'two', refName: 'ctgA', start: 150, end: 300 },
    { uniqueId: 'one', refName: 'ctgA', start: 250, end: 400 },
  ]
  const adapter = new Adapter(regionsConfigSchema.create({ features }))
  const result = await adapter.getRegions()
  expect(result).toEqual([
    { refName: 'ctgB', start: 50, end: 60 },
    { refName: 'ctgA', start: 150, end: 400 },
  ])
})

test('adapter can fetch regions 3', async () => {
  const features = [
    { uniqueId: 'two', refName: 'ctgA', start: 150, end: 300 },
    { uniqueId: 'one', refName: 'ctgA', start: 250, end: 400 },
    { uniqueId: 'three', refName: 'ctgB', start: 50, end: 60 },
  ]
  const adapter = new Adapter(regionsConfigSchema.create({ features }))
  const result = await adapter.getRegions()
  expect(result).toEqual([
    { refName: 'ctgA', start: 150, end: 400 },
    { refName: 'ctgB', start: 50, end: 60 },
  ])
})

test('adapter can fetch regions 4', async () => {
  const features = [
    { uniqueId: 'two', refName: 'ctgA', start: 150, end: 300 },
    { uniqueId: 'onePrime', refName: 'ctgA', start: 300, end: 400 },
    { uniqueId: 'three', refName: 'ctgB', start: 50, end: 60 },
  ]
  const adapter = new Adapter(regionsConfigSchema.create({ features }))
  const result = await adapter.getRegions()
  expect(result).toEqual([
    { refName: 'ctgA', start: 150, end: 400 },
    { refName: 'ctgB', start: 50, end: 60 },
  ])
})

test('a fully-contained feature does not shrink the merged region', async () => {
  const features = [
    { uniqueId: 'big', refName: 'ctgA', start: 1, end: 100 },
    { uniqueId: 'inner', refName: 'ctgA', start: 5, end: 10 },
  ]
  const adapter = new Adapter(regionsConfigSchema.create({ features }))
  const result = await adapter.getRegions()
  expect(result).toEqual([{ refName: 'ctgA', start: 1, end: 100 }])
})

test('the adapter type declares that it has no sequence', () => {
  const pluginManager = new PluginManager([new ConfigurationPlugin()])
  pluginManager.createPluggableElements()
  expect(
    pluginManager.getAdapterType('FromConfigRegionsAdapter')
      .adapterCapabilities,
  ).toContain(REGIONS_ONLY)
})
