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

// The code with each comment blanked to spaces, so offsets still line up.
function withoutComments(code: string) {
  let out = ''
  let quote: string | undefined
  let comment: string | undefined
  for (let i = 0; i < code.length; i++) {
    const ch = code[i]!
    const pair = code.slice(i, i + 2)
    if (comment === '//') {
      out += ch === '\n' ? '\n' : ' '
      comment = ch === '\n' ? undefined : comment
    } else if (comment === '/*') {
      if (pair === '*/') {
        out += '  '
        comment = undefined
        i++
      } else {
        out += ch === '\n' ? '\n' : ' '
      }
    } else if (quote) {
      out += ch
      if (ch === '\\') {
        out += code[i + 1] ?? ''
        i++
      } else if (ch === quote) {
        quote = undefined
      }
    } else if (pair === '//' || pair === '/*') {
      out += '  '
      comment = pair
      i++
    } else {
      out += ch
      quote = '\'"`'.includes(ch) ? ch : undefined
    }
  }
  return out
}

// The expression an `await` at `from` waits on, with every bracketed or quoted
// part blanked, so a lookup passed as an argument is not taken for the call.
function awaitedExpression(code: string, from: number) {
  const awaited = /^await\s+/.exec(code.slice(from))
  return awaited ? outerExpression(code, from + awaited[0].length) : ''
}

function outerExpression(code: string, start: number) {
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

// V8 points at the name of a call whose receiver was undefined, though the
// call never ran.
function neverCalled(route: string, errorText: string) {
  return new RegExp(
    `Cannot read properties of (?:undefined|null) \\(reading '${route}'\\)|\\.${route} is not a function`,
  ).test(errorText.split('\n')[0]!)
}

function routeAt(code: string, used: string[], at: number, errorText: string) {
  const inside = callsOf(code, used).find(
    m => m.index <= at && at < m.index + m[0].length,
  )?.[1]
  return inside
    ? neverCalled(inside, errorText)
      ? undefined
      : inside
    : callsOf(awaitedExpression(code, at), used).at(-1)?.[1]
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
 * The call an error belongs to: the jb member just above the code on Web's
 * stack; else the call whose name the reported position lands on, unless the
 * error says its receiver was undefined; else, for a position on an `await`,
 * the call the awaited expression makes last at its outermost level. Only a
 * call is charged, and a position anywhere else charges nothing, so a getter
 * or a throw in the agent's own code is charged to no route.
 */
export function blamedRoutes(code: string, used: string[], errorText: string) {
  const position = ERROR_POSITION.exec(errorText)
  if (position) {
    const plain = withoutComments(code)
    const route =
      frameRoute(errorText, used) ??
      routeAt(
        plain,
        used,
        offsetOf(
          plain,
          Number(position[1] ?? position[3]),
          Number(position[2] ?? position[4]),
        ),
        errorText,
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
