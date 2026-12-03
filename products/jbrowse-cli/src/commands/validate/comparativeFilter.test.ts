/**
 * @jest-environment node
 */
import { validateConfig } from './validateConfig.ts'

const jexl = 'jexl:feature.identity > 0.9'

function problems(extra: Record<string, unknown>) {
  return validateConfig({ assemblies: [], tracks: [], ...extra })
    .problems.filter(p => p.rule === 'comparative-filter')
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
