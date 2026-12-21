import { liftSyntenyViewSettings } from './liftSyntenyViewSettings.ts'

// launch links the genomes portal handed out hold the mode string on the view
test('a mode string lifts into the field it paints', () => {
  expect(liftSyntenyViewSettings({ colorBy: 'strand' })).toEqual({
    encoding: { color: { field: 'strand' } },
  })
  expect(liftSyntenyViewSettings({ colorBy: 'mappingQuality' })).toEqual({
    encoding: { color: { field: 'mapq' } },
  })
  expect(liftSyntenyViewSettings({ colorBy: 'meanQueryIdentity' })).toEqual({
    encoding: { color: { field: 'identity' } },
  })
  expect(liftSyntenyViewSettings({ colorBy: 'default' })).toEqual({})
})

test('a snapshot with no colorBy is left alone', () => {
  const snap = { encoding: { color: 'track' }, init: { views: [] } }
  expect(liftSyntenyViewSettings(snap)).toBe(snap)
})

// v4.3.0 held colorBy, alpha and minAlignmentLength on each synteny display
test('a v4.3.0 display setting lands on the view', () => {
  const lifted = liftSyntenyViewSettings({
    levels: [
      {
        tracks: [
          {
            type: 'SyntenyTrack',
            displays: [
              {
                type: 'LinearSyntenyDisplay',
                colorBy: 'strand',
                alpha: 0.6,
                minAlignmentLength: 500,
              },
            ],
          },
        ],
      },
    ],
  })
  expect(lifted).toMatchObject({
    encoding: { color: { field: 'strand' }, opacity: 0.6 },
    filter: [{ field: 'length', gte: 500 }],
  })
  expect(lifted).not.toHaveProperty('colorBy')
  expect(lifted).not.toHaveProperty('alpha')
  expect(lifted).not.toHaveProperty('minAlignmentLength')
})

test("a dotplot's display colorBy lands, and the view's own setting wins", () => {
  expect(
    liftSyntenyViewSettings({
      tracks: [{ displays: [{ type: 'DotplotDisplay', colorBy: 'query' }] }],
    }),
  ).toMatchObject({ encoding: { color: { field: 'query' } } })
  expect(
    liftSyntenyViewSettings({
      alpha: 0.9,
      tracks: [{ displays: [{ alpha: 0.1 }] }, 'a_track_id'],
    }),
  ).toMatchObject({ encoding: { opacity: 0.9 } })
})

// share links and figure specs written before the opacity channel say alpha
test("a view's alpha is encoding.opacity's constant, which wins if written", () => {
  expect(liftSyntenyViewSettings({ alpha: 0.3 })).toEqual({
    encoding: { opacity: 0.3 },
  })
  expect(
    liftSyntenyViewSettings({
      alpha: 0.3,
      encoding: { opacity: { field: 'identity' } },
    }),
  ).toEqual({ encoding: { opacity: { field: 'identity' } } })
})

test("the dotplot's v4.3.0 drawCigar lands as the indels part", () => {
  expect(liftSyntenyViewSettings({ drawCigar: false })).toEqual({
    indels: { show: false },
  })
})

// v2.10–v4.3.0 saved trackSelectorType on every view, and nothing reads it
test('a v4.3.0 trackSelectorType drops', () => {
  expect(
    liftSyntenyViewSettings({
      type: 'DotplotView',
      trackSelectorType: 'hierarchical',
    }),
  ).toEqual({ type: 'DotplotView' })
})

// a v4.3.0 read-vs-reference view listed its synteny track's config on the view
test('viewTrackConfigs ride on the tracks that name them', () => {
  const conf = { type: 'SyntenyTrack', trackId: 'track-1', name: 'read_vs_ref' }
  const own = { type: 'SyntenyTrack', configuration: 'track-1', displays: [] }
  const other = { type: 'SyntenyTrack', configuration: 'a_paf', displays: [] }
  const lifted = [{ ...own, configuration: conf }, other]
  expect(
    liftSyntenyViewSettings({
      viewTrackConfigs: [conf],
      tracks: [own, other],
    }),
  ).toEqual({ tracks: lifted })
  expect(
    liftSyntenyViewSettings({
      viewTrackConfigs: [conf],
      levels: [{ level: 0, tracks: [own, other] }],
    }),
  ).toEqual({ levels: [{ level: 0, tracks: lifted }] })
})
