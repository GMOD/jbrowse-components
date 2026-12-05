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
  const columnOf = (line: string, name: string) => line.indexOf(name) + 1

  it('charges the route a Desktop error points at, not the ones its advice names', () => {
    const code =
      "const v = jb.view()\nconst f = await jb.getFeatures({ trackId: 'x' })"
    expect(
      blamedRoutes(
        code,
        used,
        'View lgv (LinearGenomeView on volvox) shows no region — navigate with view.navToLocString, or pass loc\n    at code line 2, column 11',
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

  it('charges an awaited call, not a lookup in its arguments', () => {
    const code = "await jb.addTrack({ trackId: 'x', viewId: jb.view().id })"
    expect(
      blamedRoutes(
        code,
        ['addTrack', 'view'],
        'Error: No open view is on assembly one\n    at code line 1, column 1',
      ),
    ).toEqual(['addTrack'])
    expect(
      blamedRoutes(
        code,
        ['addTrack', 'view'],
        'JavaScript execution error: Error: x\n    at http://localhost/static/js/1.chunk.js:11:5\n    at async <anonymous>:1:1',
      ),
    ).toEqual(['addTrack'])
  })

  it('charges the jb member just above the code on a Web stack', () => {
    expect(
      blamedRoutes(
        "await jb.addTrack({ trackId: 'x', viewId: jb.view().id })",
        ['addTrack', 'view'],
        'JavaScript execution error: Error: 2 views are open — pass viewId\n    at Bs (http://localhost/static/js/1.chunk.js:11:105952)\n    at Object.view (http://localhost/static/js/1.chunk.js:11:117805)\n    at <anonymous>:1:1',
      ),
    ).toEqual(['view'])
  })

  it('charges a call continued on the next line', () => {
    expect(
      blamedRoutes(
        "const f = await jb\n  .getFeatures({ trackId: 'x' })",
        used,
        'Error: region too large\n    at code line 1, column 11',
      ),
    ).toEqual(['getFeatures'])
  })

  it('charges no getter for a throw in the code on what it returned', () => {
    expect(
      blamedRoutes(
        'return jb.session.views[0].tracks[0].configuration.trackId',
        ['session', 'configuration', 'view'],
        "TypeError: Cannot read properties of undefined (reading 'configuration')\n    at code line 1, column 37",
      ),
    ).toEqual([])
    expect(
      blamedRoutes(
        'return jb.view().foo.bar',
        used,
        "TypeError: Cannot read properties of undefined (reading 'bar')\n    at code line 1, column 21",
      ),
    ).toEqual([])
  })

  it('charges no later call for a throw before it in the same expression', () => {
    const deep = "return jb.session.views[0].foo.bar.navToLocString('ctgA')"
    expect(
      blamedRoutes(
        deep,
        ['session', 'navToLocString'],
        `JavaScript execution error: TypeError: Cannot read properties of undefined (reading 'foo')\n    at <anonymous>:1:${columnOf(deep, 'foo')}`,
      ),
    ).toEqual([])
    const sum =
      "return jb.view().displayedRegions[5].refName + jb.addTrack({ trackId: 'x' })"
    expect(
      blamedRoutes(
        sum,
        ['view', 'addTrack'],
        `TypeError: Cannot read properties of undefined (reading 'refName')\n    at code line 1, column ${columnOf(sum, 'refName')}`,
      ),
    ).toEqual([])
    const noSession = "await jb.session.views[0].navToLocString('ctgA')"
    expect(
      blamedRoutes(
        noSession,
        ['session', 'navToLocString'],
        `JavaScript execution error: Error: No session is open\n    at Object.get session [as session] (http://localhost/static/js/1.chunk.js:11:5)\n    at <anonymous>:1:${columnOf(noSession, 'session')}`,
      ),
    ).toEqual([])
    expect(
      blamedRoutes(
        noSession,
        ['session', 'navToLocString'],
        `Error: No session is open\n    at code line 1, column ${columnOf(noSession, 'session')}`,
      ),
    ).toEqual([])
  })

  it('charges no call whose receiver was undefined, which never ran', () => {
    const code = "return jb.session.views[1].navToLocString('ctgA')"
    const column = columnOf(code, 'navToLocString')
    expect(
      blamedRoutes(
        code,
        ['session', 'navToLocString'],
        `JavaScript execution error: TypeError: Cannot read properties of undefined (reading 'navToLocString')\n    at <anonymous>:1:${column}`,
      ),
    ).toEqual([])
    expect(
      blamedRoutes(
        code,
        ['session', 'navToLocString'],
        `TypeError: jb.session.views[1].navToLocString is not a function\n    at code line 1, column ${column}`,
      ),
    ).toEqual([])
  })

  it('reads no call out of a comment', () => {
    const code =
      "const r = await jb.waitReady() // then jb.addTrack({ trackId: 'x' })\nreturn r"
    expect(
      blamedRoutes(
        code,
        ['waitReady', 'addTrack'],
        `JavaScript execution error: Error: waitReady failed\n    at async <anonymous>:1:${columnOf(code, 'await')}`,
      ),
    ).toEqual(['waitReady'])
  })

  it('without a position, reads the head line only', () => {
    expect(
      blamedRoutes(
        "jb.trackModel('x')",
        used,
        'Error: the code failed\nconsole output before the error:\ncalling jb.trackModel next',
      ),
    ).toEqual([])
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
