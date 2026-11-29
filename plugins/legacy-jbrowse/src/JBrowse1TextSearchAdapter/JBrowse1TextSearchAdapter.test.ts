import path from 'node:path'

import BaseResult from '@jbrowse/core/TextSearch/BaseResults'
import { readConfObject } from '@jbrowse/core/configuration'

import Adapter from './JBrowse1TextSearchAdapter.ts'
import configSchema from './configSchema.ts'

const namesDir = path.join(__dirname, '..', '..', 'test_data', 'names')

test('search upper case', async () => {
  const adapter = new Adapter(
    configSchema.create({
      type: 'JBrowse1TextSearchAdapter',
      namesIndexLocation: {
        localPath: namesDir,
        locationType: 'LocalPathLocation',
      },
    }),
  )
  const results = await adapter.searchIndex({
    searchType: 'prefix',
    queryString: 'Apple',
  })
  // check results are of type BaseResult for prefix search
  expect(results.length).toBeGreaterThan(0)
  expect(results[0] instanceof BaseResult).toBeTruthy()
  expect(results[0]!.getLabel()).toEqual('Apple1')
  expect(results[1]!.getLabel()).toEqual('Apple2')
  expect(results[2]!.getLabel()).toEqual('Apple3')

  // exact search
  const results2 = await adapter.searchIndex({
    searchType: 'exact',
    queryString: 'Apple3',
  })
  // check results are of type location for exact search
  expect(results2.length).toEqual(5)
  expect(results2.length).toBeGreaterThan(0)
  expect(results2[0] instanceof BaseResult).toBeTruthy()
  expect(results2[0]!.getLabel()).toEqual('Apple3')
  expect(results2[0]!.getLocation()).toEqual('ctgA:17400-23000')
})

test('search lower case', async () => {
  const adapter = new Adapter(
    configSchema.create({
      type: 'JBrowse1TextSearchAdapter',
      namesIndexLocation: {
        uri: new URL(`file://${namesDir}`).href,
        locationType: 'UriLocation',
      },
    }),
  )
  const results = await adapter.searchIndex({
    searchType: 'prefix',
    queryString: 'apple',
  })
  // check results are of type BaseResult for prefix search
  expect(results.length).toBeGreaterThan(0)
  expect(results[0] instanceof BaseResult).toBeTruthy()
  expect(results[0]!.getLabel()).toEqual('Apple1')
  expect(results[1]!.getLabel()).toEqual('Apple2')
  expect(results[2]!.getLabel()).toEqual('Apple3')

  // exact search
  const results2 = await adapter.searchIndex({
    searchType: 'exact',
    queryString: 'apple3',
  })
  // check results are of type location for exact search
  expect(results2.length).toEqual(5)
  expect(results2.length).toBeGreaterThan(0)
  expect(results2[0] instanceof BaseResult).toBeTruthy()
  expect(results2[0]!.getLabel()).toEqual('Apple3')
  expect(results2[0]!.getLocation()).toEqual('ctgA:17400-23000')
})

test("v4's tracks slot loads without a warning", () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const v4Slot = 'tracks'
  const conf = configSchema.create({
    namesIndexLocation: { uri: 'names/', locationType: 'UriLocation' },
    [v4Slot]: ['volvox_test_vcf'],
    assemblyNames: ['volvox'],
  })
  expect(readConfObject(conf, 'assemblyNames')).toEqual(['volvox'])
  expect(warn).not.toHaveBeenCalled()
  warn.mockRestore()
})
