// Which parts of the `jb` surface an agent run reaches. The routes come from
// the live object: every member of `Object.keys(jb)`, plus each `jb.x`,
// `view.x`, `track.x`, `session.x` or `activeDisplay.x` the briefing string
// names, so a route added to the object or to `jb.help` is measured without a
// list kept here.

const BRIEFED = /\b(?:jb|view|track|session|activeDisplay)\.(\w+)/g
const DESTRUCTURED = /\{([^}]*)\}\s*=\s*jb\b/g

export function briefedRoutes(help: string, members: string[]) {
  const named = [...help.matchAll(BRIEFED)].map(m => m[1]!)
  return [...new Set([...members, ...named])].sort()
}

export function routesUsed(code: string, routes: string[]) {
  const destructured = new Set(
    [...code.matchAll(DESTRUCTURED)].flatMap(m =>
      m[1]!.split(',').map(s => s.split(':')[0]!.trim()),
    ),
  )
  return routes.filter(
    route => destructured.has(route) || new RegExp(`\\.${route}\\b`).test(code),
  )
}

const ERROR_POSITION =
  /at code line (\d+), column (\d+)|<anonymous>:(\d+):(\d+)/
const USER_FRAME = /<anonymous>:\d+:\d+/
const JB_FRAME = /^\s*at (?:async )?Object\.(\w+) \(/

function callsOf(code: string, used: string[]) {
  return used.length
    ? [...code.matchAll(new RegExp(`\\.(${used.join('|')})\\s*\\(`, 'g'))]
    : []
}

// Web's stack keeps the jb member the code called, until its first await.
function frameRoute(errorText: string, used: string[]) {
  const frames = errorText.split('\n')
  const user = frames.findIndex(f => USER_FRAME.test(f))
  const route = JB_FRAME.exec(frames[user - 1] ?? '')?.[1]
  return route && used.includes(route) ? route : undefined
}

// The expression starting at `from`, with every bracketed or quoted part
// blanked, so a lookup passed as an argument is not taken for the call.
function outerExpression(code: string, from: number) {
  const start = from + (/^await\s+/.exec(code.slice(from))?.[0].length ?? 0)
  let depth = 0
  let quote: string | undefined
  let outer = ''
  for (let i = start; i < code.length && depth >= 0; i++) {
    const ch = code[i]!
    const ends =
      depth === 0 &&
      !quote &&
      (ch === ';' ||
        ch === ',' ||
        (ch === '\n' && !/^\s*\./.test(code.slice(i + 1))))
    if (ends) {
      depth = -1
    } else {
      outer += depth === 0 && !quote ? ch : ' '
      if (quote) {
        if (ch === '\\') {
          i++
        } else if (ch === quote) {
          quote = undefined
        }
      } else if ('\'"`'.includes(ch)) {
        quote = ch
      } else if ('([{'.includes(ch)) {
        depth++
      } else if (')]}'.includes(ch)) {
        depth--
      }
    }
  }
  return outer
}

function routeAt(code: string, used: string[], at: number) {
  const inside = callsOf(code, used).find(
    m => m.index <= at && at < m.index + m[0].length,
  )
  return inside?.[1] ?? callsOf(outerExpression(code, at), used).at(-1)?.[1]
}

function offsetOf(code: string, line: number, column: number) {
  return (
    code
      .split('\n')
      .slice(0, line - 1)
      .reduce((n, text) => n + text.length + 1, 0) +
    column -
    1
  )
}

/**
 * The call an error belongs to: the jb member on Web's stack, else the call
 * the reported position lands in, else the call an expression starting there
 * (after any `await`) makes last at its outermost level. A getter is never
 * blamed, so a throw in the agent's own code on what one returned is charged
 * to nothing.
 */
export function blamedRoutes(code: string, used: string[], errorText: string) {
  const position = ERROR_POSITION.exec(errorText)
  if (position) {
    const route =
      frameRoute(errorText, used) ??
      routeAt(
        code,
        used,
        offsetOf(
          code,
          Number(position[1] ?? position[3]),
          Number(position[2] ?? position[4]),
        ),
      )
    return route ? [route] : []
  } else {
    const message = errorText.split('\n')[0]!.split(' — ')[0]!
    return used.filter(route => new RegExp(`\\.${route}\\b`).test(message))
  }
}

function hasText(block: unknown): block is { text: string } {
  return (
    typeof block === 'object' &&
    block !== null &&
    'text' in block &&
    typeof block.text === 'string'
  )
}

export function toolResultText(content: unknown) {
  return typeof content === 'string'
    ? content
    : Array.isArray(content)
      ? content
          .filter(hasText)
          .map(block => block.text)
          .join('')
      : ''
}

export interface RouteRun {
  pass: boolean
  routeCalls: Record<string, number>
  routeErrors: Record<string, number>
}

export interface RouteRow {
  route: string
  calls: number
  errors: number
  passedRuns: number
  failedRuns: number
}

// A route no run reached has calls 0. Whether it may go is a separate test: a
// briefed route nothing exercises needs a task before it needs a verdict.
export function rollUpRoutes(runs: RouteRun[], routes: string[]) {
  return routes.map<RouteRow>(route => {
    const reaching = runs.filter(r => (r.routeCalls[route] ?? 0) > 0)
    return {
      route,
      calls: reaching.reduce((a, r) => a + (r.routeCalls[route] ?? 0), 0),
      errors: runs.reduce((a, r) => a + (r.routeErrors[route] ?? 0), 0),
      passedRuns: reaching.filter(r => r.pass).length,
      failedRuns: reaching.filter(r => !r.pass).length,
    }
  })
}
