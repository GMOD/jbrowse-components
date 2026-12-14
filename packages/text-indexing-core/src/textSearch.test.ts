import {
  currentTextSearch,
  trackIndexingPolicy,
  withCurrentTextSearch,
} from './util.ts'

const v4Track = {
  trackId: 'genes',
  textSearching: {
    indexingAttributes: ['Name'],
    indexingFeatureTypesToExclude: ['CDS'],
    indexingFeatureTypesToInclude: ['gene'],
    textSearchAdapter: 'trix/genes.ix',
  },
}

test('a v4 track indexes under its textSearching settings', () => {
  expect(trackIndexingPolicy(v4Track, { attributes: ['ID'] })).toEqual({
    attributes: ['Name'],
    exclude: ['CDS'],
    include: ['gene'],
  })
})

test('textSearch wins over textSearching member by member', () => {
  expect(
    currentTextSearch({ ...v4Track, textSearch: { attributes: ['ID'] } }),
  ).toEqual({
    attributes: ['ID'],
    excludeTypes: ['CDS'],
    includeTypes: ['gene'],
    adapter: 'trix/genes.ix',
  })
})

test('a respelt track carries textSearch alone', () => {
  expect(withCurrentTextSearch(v4Track)).toEqual({
    trackId: 'genes',
    textSearch: {
      attributes: ['Name'],
      excludeTypes: ['CDS'],
      includeTypes: ['gene'],
      adapter: 'trix/genes.ix',
    },
  })
})
