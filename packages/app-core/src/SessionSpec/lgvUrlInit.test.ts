import { buildLgvInit, shortHubLabel, splitHighlights } from './lgvUrlInit.ts'

test('splits plain loc strings on spaces', () => {
  expect(splitHighlights('chr1:100-200 chr2:300-400')).toEqual([
    'chr1:100-200',
    'chr2:300-400',
  ])
})

test('keeps a JSON highlight with internal spaces intact', () => {
  expect(
    splitHighlights(
      '{"refName":"chr1","start":1,"end":2,"label":"my region"} chr2:3-4',
    ),
  ).toEqual([
    '{"refName":"chr1","start":1,"end":2,"label":"my region"}',
    'chr2:3-4',
  ])
})

test('handles a single highlight, extra spaces, and empty input', () => {
  expect(splitHighlights('chr1:100-200')).toEqual(['chr1:100-200'])
  expect(splitHighlights('  chr1:1-2   chr2:3-4  ')).toEqual([
    'chr1:1-2',
    'chr2:3-4',
  ])
  expect(splitHighlights('')).toEqual([])
})

describe('shortHubLabel', () => {
  it('uses the second-to-last path segment', () => {
    expect(
      shortHubLabel(
        'https://hgdownload.soe.ucsc.edu/hubs/GCF/019/202/715/GCF_019202715.1/hub.txt',
      ),
    ).toBe('GCF_019202715.1')
  })

  it('falls back to the raw string if it is not a valid URL', () => {
    expect(shortHubLabel('not a url')).toBe('not a url')
  })
})

test('tracks drops empty entries', () => {
  expect(buildLgvInit({ tracks: 'a,b,' }).tracks).toEqual(['a', 'b'])
  expect(buildLgvInit({ tracks: 'a,,b' }).tracks).toEqual(['a', 'b'])
})

// a present key merges over the default session's view init, so an empty one
// would erase its tracks
test('a tracks param naming nothing leaves the key off', () => {
  expect('tracks' in buildLgvInit({ tracks: '' })).toBe(false)
  expect('tracks' in buildLgvInit({ tracks: ',' })).toBe(false)
})

test('buildLgvInit splits the regions param into a list', () => {
  expect(
    buildLgvInit({ assembly: 'hg38', regions: 'chr1,chr2,chr3' }).regions,
  ).toEqual(['chr1', 'chr2', 'chr3'])
})

test('buildLgvInit leaves regions undefined without a regions param', () => {
  expect(
    buildLgvInit({ assembly: 'hg38', loc: 'chr1:1-100' }).regions,
  ).toBeUndefined()
})
