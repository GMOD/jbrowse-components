import { currentTextSearch } from './textSearchSpellings.ts'

const v4Track = {
  trackId: 'genes',
  textSearching: {
    indexingAttributes: ['Name'],
    indexingFeatureTypesToExclude: ['CDS'],
    indexingFeatureTypesToInclude: ['gene'],
    textSearchAdapter: 'trix/genes.ix',
  },
}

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

test('a v1.3 track-level index reads in under textSearch', () => {
  expect(
    currentTextSearch({
      textSearchAdapter: 'old.ix',
      textSearchIndexingAttributes: ['Name'],
    }),
  ).toEqual({ adapter: 'old.ix', attributes: ['Name'] })
})

test('a current adapter replaces a v4 one whole', () => {
  expect(
    currentTextSearch({
      textSearch: { adapter: { uri: 'new.ix' } },
      textSearching: {
        textSearchAdapter: { ixFilePath: { uri: 'old.ix' } },
      },
    })?.adapter,
  ).toEqual({ uri: 'new.ix' })
})

test("v4's textSearching adapter wins over v1.3's track-level one", () => {
  expect(
    currentTextSearch({
      textSearchAdapter: 'v13.ix',
      textSearching: { textSearchAdapter: 'v4.ix' },
    })?.adapter,
  ).toBe('v4.ix')
})
