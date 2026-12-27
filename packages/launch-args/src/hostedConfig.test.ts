import { fetchHostedConfig } from './hostedConfig.ts'

const config = {
  assemblies: [
    {
      name: 'mm39',
      sequence: { adapter: { type: 'TwoBitAdapter', uri: 'mm39.2bit' } },
      refNameAliases: 'mm39.chromAlias.txt',
      cytobands: { adapter: { uri: 'cytoBand.txt' } },
    },
  ],
  aggregateTextSearchAdapters: [
    'trix/mm39.ix',
    { type: 'TrixTextSearchAdapter', uri: 'other.ix' },
  ],
  tracks: [
    {
      trackId: 'liftOver',
      adapter: { uri: 'liftOver/x.pif.gz', baseUri: 'https://example.org/' },
      textSearch: { adapter: 'tracks.ix' },
    },
    {
      trackId: 'v4',
      adapter: { uri: 'v4.bed' },
      textSearching: { textSearchAdapter: 'v4.ix' },
    },
    { trackId: 'multi', adapter: { bigWigs: ['a.bw', 'b.bw'] } },
    {
      trackId: 'beds',
      adapter: {
        genomeColumns: [
          { assemblyName: 'x', bedLocation: 'x.bed' },
          { assemblyName: 'y', bedLocation: { uri: 'y.bed' } },
        ],
      },
    },
  ],
}

const base = new URL('https://jbrowse.org/ucsc/mm39/config.json')

test('a hosted config comes back stamped with its own URL', async () => {
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(Response.json(structuredClone(config)))
  const fetched = await fetchHostedConfig('mm39')
  expect(fetched.aggregateTextSearchAdapters?.[0]).toEqual({
    uri: 'trix/mm39.ix',
    baseUri: base.href,
  })
  jest.restoreAllMocks()
})
