export interface StackFrame {
  name: string
  uri: string
  line: number
  column: number
}

// blob: urls (worker scripts) embed a second scheme, so blob: has to be part of
// the match: without it the uri truncates to a script that doesn't exist
const protocolRe = /(?:blob:)?(?:https?|file):\/\//
const digitsRe = /^\d+$/

// parses a frame line like "  at f (file:///foo.js:12:34)", or firefox's
// "f@file:///foo.js:12:34", into its function name, source uri, line and
// column. undefined when the line has no uri:line:column reference, e.g. the
// message line that chrome puts first
export function parseStackLine(line: string): StackFrame | undefined {
  const protocolMatch = protocolRe.exec(line)
  if (!protocolMatch) {
    return undefined
  }

  const urlStart = protocolMatch.index
  const rest = line.slice(urlStart).replace(/\)$/, '')
  const lastColon = rest.lastIndexOf(':')
  const secondLastColon = rest.lastIndexOf(':', lastColon - 1)
  const lineStr = rest.slice(secondLastColon + 1, lastColon)
  const columnStr = rest.slice(lastColon + 1)

  return secondLastColon > 0 &&
    digitsRe.test(lineStr) &&
    digitsRe.test(columnStr)
    ? {
        name: line
          .slice(0, urlStart)
          .trim()
          .replace(/^at\b\s*/, '')
          .replace(/\s*\($/, '')
          .replace(/@$/, ''),
        uri: rest.slice(0, secondLastColon),
        line: +lineStr,
        column: +columnStr,
      }
    : undefined
}
