import {
  blamedRoutes,
  briefedRoutes,
  rollUpRoutes,
  routesUsed,
  toolResultText,
} from './jbUsage.ts'

const help = `Orient first: jb.sessionSummary(). Arrange views with
session.layoutViews({ direction: 'horizontal' }); await view.launchTrack(id);
filter with activeDisplay.setFilter(['jexl:x']).`

describe('briefedRoutes', () => {
  it('unions the live members with the routes the briefing names', () => {
    expect(briefedRoutes(help, ['sessionSummary', 'getFeatures'])).toEqual([
      'getFeatures',
      'launchTrack',
      'layoutViews',
      'sessionSummary',
      'setFilter',
    ])
  })
})

describe('blamedRoutes', () => {
  const used = ['view', 'navToLocString', 'getFeatures', 'trackModel']

  it('charges the route a Desktop error points at, not the ones its advice names', () => {
    const code =
      "const v = jb.view()\nconst f = await jb.getFeatures({ trackId: 'x' })"
    expect(
      blamedRoutes(
        code,
        used,
        'View lgv (LinearGenomeView on volvox) shows no region — navigate with view.navToLocString, or pass loc\n    at code line 2, column 17',
      ),
    ).toEqual(['getFeatures'])
  })

  it('charges the last call of an awaited Web statement the position starts', () => {
    expect(
      blamedRoutes(
        "const t = 1; await jb.view().navToLocString('TP53')",
        used,
        'JavaScript execution error: SearchResultsNotFoundError: No results found for "TP53"\n    at <anonymous>:1:14',
      ),
    ).toEqual(['navToLocString'])
  })

  it('charges the call a sync Web throw lands inside', () => {
    expect(
      blamedRoutes(
        'const v=jb.view(); JSON.stringify(v)',
        used,
        'JavaScript execution error: Error: 4 views are open: a, b — pass viewId\n    at <anonymous>:1:13',
      ),
    ).toEqual(['view'])
  })

  it('without a position, reads only the message before its advice', () => {
    expect(
      blamedRoutes(
        "jb.trackModel('x')",
        used,
        '"x" is not shown in any view — await view.launchTrack("x") first; jb.sessionSummary() lists what each view shows',
      ),
    ).toEqual([])
    expect(
      blamedRoutes(
        "jb.trackModel('x')",
        used,
        'jb.trackModel takes a trackId — jb.view() names the views',
      ),
    ).toEqual(['trackModel'])
  })
})

describe('toolResultText', () => {
  it('reads a bare string and the text blocks of a list', () => {
    expect(toolResultText('boom')).toBe('boom')
    expect(
      toolResultText([
        { type: 'text', text: 'a' },
        { type: 'image' },
        { type: 'text', text: 'b' },
      ]),
    ).toBe('ab')
    expect(toolResultText(undefined)).toBe('')
  })
})

describe('routesUsed', () => {
  const routes = ['getFeatures', 'view', 'layoutViews']

  it('finds a dotted call and ignores a longer name', () => {
    expect(routesUsed('await jb.getFeatures({})', routes)).toEqual([
      'getFeatures',
    ])
    expect(routesUsed('jb.viewport()', routes)).toEqual([])
  })

  it('finds a route taken by destructuring jb', () => {
    expect(routesUsed('const { getFeatures: gf, view } = jb', routes)).toEqual([
      'getFeatures',
      'view',
    ])
  })
})

describe('rollUpRoutes', () => {
  it('splits reaching runs by verdict and keeps an unreached route at zero', () => {
    const rows = rollUpRoutes(
      [
        { pass: true, routeCalls: { a: 2 }, routeErrors: {} },
        { pass: false, routeCalls: { a: 1 }, routeErrors: { a: 1 } },
      ],
      ['a', 'b'],
    )
    expect(rows).toEqual([
      { route: 'a', calls: 3, errors: 1, passedRuns: 1, failedRuns: 1 },
      { route: 'b', calls: 0, errors: 0, passedRuns: 0, failedRuns: 0 },
    ])
  })
})
