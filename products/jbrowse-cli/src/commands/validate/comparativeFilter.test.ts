/**
 * @jest-environment node
 */
import { validateConfig } from './validateConfig.ts'

const jexl = 'jexl:feature.identity > 0.9'

function problems(extra: Record<string, unknown>) {
  return validateConfig({ assemblies: [], tracks: [], ...extra })
    .problems.filter(p => p.rule === 'filter-expression')
    .map(p => p.where)
}

const session = (view: Record<string, unknown>) => ({
  defaultSession: { name: 'session', views: [view] },
})

test.each(['CircularView', 'DotplotView', 'LinearSyntenyView'])(
  'a jexl: entry in a %s filter is reported',
  type => {
    expect(problems(session({ type, filter: [jexl] }))).toEqual([
      'defaultSession.views[0].filter[0]',
    ])
  },
)

test('a jexl: entry in ribbons.filter is reported', () => {
  expect(
    problems({
      tracks: [
        {
          type: 'SyntenyTrack',
          trackId: 'ortho',
          displays: [
            {
              type: 'MultiWaySyntenyDisplay',
              ribbons: { filter: [{ field: jexl, equal: true }] },
            },
          ],
        },
      ],
    }),
  ).toEqual(['tracks[0].displays[0].ribbons.filter[0]'])
})

test('a field test is clean', () => {
  expect(
    problems(
      session({
        type: 'LinearSyntenyView',
        filter: [{ field: 'identity', gte: 0.9 }],
      }),
    ),
  ).toEqual([])
})

test('a jexl: entry on an alignments filter is reported, saying what to write', () => {
  expect(
    validateConfig({
      assemblies: [],
      tracks: [
        {
          type: 'AlignmentsTrack',
          trackId: 'reads',
          displays: [
            {
              type: 'LinearAlignmentsDisplay',
              filter: ['jexl:feature.mapq > 20', { field: 'mapq', gte: 20 }],
            },
          ],
        },
      ],
    }).problems.filter(p => p.rule === 'filter-expression'),
  ).toEqual([
    {
      level: 'error',
      where: 'tracks[0].displays[0].filter[0]',
      message:
        "filter: 'jexl:feature.mapq > 20' is a jexl: expression, and this filter computes none: test a field, as { field: 'identity', gte: 0.9 }",
      rule: 'filter-expression',
    },
  ])
})

test('a jexl: entry on a feature or variant filter is clean', () => {
  expect(
    problems({
      tracks: [
        {
          type: 'FeatureTrack',
          trackId: 'genes',
          displays: [
            { type: 'LinearBasicDisplay', filter: ['jexl:feature.score > 5'] },
          ],
        },
        {
          type: 'VariantTrack',
          trackId: 'calls',
          displays: [
            {
              type: 'LinearVariantDisplay',
              filter: ['jexl:feature.QUAL > 30'],
            },
          ],
        },
      ],
    }),
  ).toEqual([])
})

test('a jexl: entry on a nested refusing list is reported, on a mark is clean', () => {
  expect(
    problems({
      tracks: [
        {
          type: 'AlignmentsTrack',
          trackId: 'reads',
          displays: [
            {
              type: 'LinearAlignmentsDisplay',
              coverage: {
                interbase: { filter: ['jexl:feature.score > 5'] },
              },
            },
          ],
        },
        {
          type: 'FeatureTrack',
          trackId: 'scores',
          displays: [
            {
              type: 'LinearMarkDisplay',
              marks: [
                {
                  mark: 'bar',
                  encoding: { y: 'score' },
                  filter: ['jexl:feature.score > 5'],
                },
              ],
            },
          ],
        },
      ],
    }),
  ).toEqual(['tracks[0].displays[0].coverage.interbase.filter[0]'])
})
