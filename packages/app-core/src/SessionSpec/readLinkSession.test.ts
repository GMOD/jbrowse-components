import { hubConnectionSpec } from './lgvUrlInit.ts'
import { readLinkSession } from './parseSessionSpecUrl.ts'

const read = (query: string) => readLinkSession(new URLSearchParams(query))

const TRACKS = '[{"trackId":"t"}]'
const HUB = 'https://example.com/hub.txt'
const hub = hubConnectionSpec(HUB)

test.each([
  ['share-abc', { type: 'imported', session: 'share-abc' }],
  ['encoded-abc', { type: 'imported', session: 'encoded-abc' }],
  ['json-{"a":1}', { type: 'imported', session: 'json-{"a":1}' }],
  ['local-abc', { type: 'local', id: 'abc' }],
  ['spec-{"views":[]}', { type: 'spec', spec: { views: [] } }],
])('session=%s', (session, expected) => {
  expect(readLinkSession(new URLSearchParams({ session }))).toEqual(expected)
})

test.each([
  '?session=share-abc',
  '?session=local-abc',
  '?session=spec-{"views":[]}',
])('%s outranks every other param', session => {
  expect(
    read(
      `${session}&hubURL=${HUB}&extendSession=true&assembly=volvox&loc=ctgA:1-100&sessionTracks=[{bad`,
    ),
  ).toEqual(read(session))
})

test.each([
  ['?session=abcdefg', /Unrecognized URL session format: "abcdefg"/],
  [
    '?session=abcdefg&assembly=volvox&loc=ctgA:1-100',
    /Unrecognized URL session format/,
  ],
  ['?session=spec-{oops', /isn't valid JSON/],
  ['?assembly=volvox&sessionTracks=[{bad', /isn't valid JSON/],
  ['?extendSession=true&loc=ctgA:1&sessionTracks={}', /not a list/],
])('%s is an error, not a throw', (query, message) => {
  const link = read(query)
  expect(link.type === 'error' && `${link.error}`).toMatch(message)
})

test('the loc/assembly shorthand is a spec of one view', () => {
  expect(
    read(`?assembly=volvox&loc=ctgA:1-100&sessionTracks=${TRACKS}`),
  ).toEqual({
    type: 'spec',
    spec: {
      sessionTracks: [{ trackId: 't' }],
      views: [
        { type: 'LinearGenomeView', assembly: 'volvox', loc: 'ctgA:1-100' },
      ],
    },
  })
})

test('a hub outranks the shorthand and extendSession, which navigate inside it', () => {
  expect(
    read(
      `?hubURL=${HUB}&assembly=hg38&loc=chr1:1-100&tracks=a&extendSession=true`,
    ),
  ).toEqual({
    type: 'spec',
    spec: {
      sessionConnections: [hub],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr1:1-100',
          tracks: ['a'],
        },
      ],
    },
    hubUrl: HUB,
  })
})

test('a hub with no assembly says which params it opened without', () => {
  expect(read(`?hubURL=${HUB}&tracklist=true`)).toMatchObject({
    type: 'spec',
    spec: { sessionConnections: [hub], views: [] },
    notice: expect.stringMatching(/^&tracklist= alongside &hubURL=/),
  })
})

test.each(['?hubURL=', '?hubURL=,,'])('%s is no hub', query => {
  expect(read(query)).toEqual({ type: 'default' })
})

// applyDefaultSessionViewInit layers these over the default view's own pending
// launch, so a key the link omits has to be absent
test('extendSession carries only the params the link has', () => {
  const link = read(
    '?extendSession=true&loc=chr1:1-1000&tracks=a,b&highlight=chr1:5-10',
  )
  expect(link.type === 'extend' && link.init).toStrictEqual({
    loc: 'chr1:1-1000',
    tracks: ['a', 'b'],
    highlight: ['chr1:5-10'],
  })
})

test('extendSession applies tracks with no location to go to', () => {
  expect(read('?extendSession=true&tracks=a')).toEqual({
    type: 'extend',
    init: { tracks: ['a'] },
  })
  expect(read(`?extendSession=true&sessionTracks=${TRACKS}`)).toEqual({
    type: 'extend',
    init: {},
    sessionTracks: [{ trackId: 't' }],
  })
})

test.each([
  ['?tracks=a,b', '&tracks='],
  ['?loc=&nav=false', '&nav='],
  ['?sessionTracks=[]', '&sessionTracks='],
  ['?sessionTracks=[{bad', '&sessionTracks='],
])('the default session says %s was not applied', (query, param) => {
  expect(read(query)).toEqual({
    type: 'default',
    notice: expect.stringContaining(`${param} in this link needs`),
  })
})

test.each([
  '',
  '?extendSession=true',
  '?config=x.json',
  '?loc=',
  '?assembly=',
  '?session=',
  '?highlight=&nav=true&tracklist=false',
])('"%s" is the default session, with nothing to report', query => {
  expect(read(query)).toEqual({ type: 'default' })
})
