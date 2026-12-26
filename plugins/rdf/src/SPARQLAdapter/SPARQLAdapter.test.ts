import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import Adapter from './SPARQLAdapter.ts'
import configSchema from './configSchema.ts'
import emptyQueryResponse from './test_data/emptyQueryResponse.json' with { type: 'json' }
import queryResponse from './test_data/queryResponse.json' with { type: 'json' }
import refNamesResponse from './test_data/refNamesResponse.json' with { type: 'json' }

// window.fetch = jest.fn(url => new Promise(resolve => resolve()))

test('adapter can fetch variants from volvox.vcf.gz', async () => {
  function mockFetch(url: RequestInfo | URL) {
    let response = {}
    if (`${url}`.includes('chr1')) {
      response = queryResponse
    }
    if (`${url}`.includes('chr80')) {
      response = emptyQueryResponse
    } else if (`${url}`.includes('fakeRefNamesQuery')) {
      response = refNamesResponse
    }

    return Promise.resolve(new Response(JSON.stringify(response)))
  }

  const spy = jest.spyOn(global, 'fetch')
  spy.mockImplementation(mockFetch)
  const adapter = new Adapter(
    configSchema.create({
      endpoint: {
        uri: 'https://somesite.com/sparql',
        locationType: 'UriLocation',
      },
      queryTemplate: 'fakeSPARQLQuery-start{start}-end{end}-{refName}',
      refNamesQueryTemplate: 'fakeRefNamesQuery',
      additionalQueryParams: ['format=json'],
      refNames: [],
    }),
  )

  const refNames = await adapter.getRefNames()
  expect(spy).toHaveBeenLastCalledWith(
    'https://somesite.com/sparql?query=fakeRefNamesQuery&format=json',
    {
      headers: { accept: 'application/json,application/sparql-results+json' },
      signal: undefined,
    },
  )
  expect(refNames.length).toBe(17)
  expect(refNames[0]).toBe('NC_004353.4')

  const features = adapter.getFeatures({
    refName: 'chr1',
    start: 0,
    end: 20000,
  })
  const featuresArray = await firstValueFrom(features.pipe(toArray()))
  expect(featuresArray).toMatchSnapshot()
  expect(spy).toHaveBeenLastCalledWith(
    'https://somesite.com/sparql?query=fakeSPARQLQuery-start0-end20000-chr1&format=json',
    {
      headers: { accept: 'application/json,application/sparql-results+json' },
      signal: undefined,
    },
  )

  const featuresNonExist = adapter.getFeatures({
    refName: 'chr80',
    start: 0,
    end: 20000,
  })
  const featuresArrayNonExist = await firstValueFrom(
    featuresNonExist.pipe(toArray()),
  )
  expect(featuresArrayNonExist).toEqual([])
  expect(spy).toHaveBeenLastCalledWith(
    'https://somesite.com/sparql?query=fakeSPARQLQuery-start0-end20000-chr80&format=json',
    {
      headers: { accept: 'application/json,application/sparql-results+json' },
      signal: undefined,
    },
  )
})

test("a relative endpoint resolves against the config's own address", async () => {
  const spy = jest
    .spyOn(global, 'fetch')
    .mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify(refNamesResponse))),
    )
  await new Adapter(
    configSchema.create({
      endpoint: {
        uri: 'sparql',
        baseUri: 'https://somesite.com/data/config.json',
        locationType: 'UriLocation',
      },
      refNamesQueryTemplate: 'q',
    }),
  ).getRefNames()
  expect(spy.mock.lastCall?.[0]).toBe(
    'https://somesite.com/data/sparql?query=q',
  )
})
