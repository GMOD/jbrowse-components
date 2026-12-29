import { formatErrorStack } from '../ui/formatErrorStack.ts'
import { parseStackLine } from '../ui/parseStackLine.ts'
import { isAbortException } from './aborting.ts'
import { isElectron } from './environment.ts'

// This ESM package builds without @types/node, but consuming bundlers
// (webpack/vite) still string-replace `process.env.NODE_ENV`, so keep the
// reference and give it a minimal module-scoped type for tsc.
declare const process: { env: { NODE_ENV?: string } }

/**
 * Crashes sent without a click: what an error boundary caught, and the uncaught
 * errors, rejections and dead mobx reactions `watchPageErrors` hears. The
 * `error-reports` Lambda counts them and mails a daily digest. A failed track
 * load reaches neither path and is not reported.
 *
 * No text from the error is sent, since any of it can be a sample's name or a
 * private address: only words written in this file, and positions in JBrowse's
 * own scripts, which lead to the line that threw.
 *
 * Nothing is sent until `doAnalytics` has read `analytics.enabled`, so an
 * embedded component, which never calls it, sends nothing. The privacy page
 * says what a report holds.
 */
const crashReportUrl = 'https://api.jbrowse.org/errors/v1/crash'

const MAX_PER_PAGE = 5
// How much of a message is matched, since an error can quote a whole file
const MAX_READ = 1500
// Per error in a cause chain, so a deep wrapper leaves room for its cause
const MAX_FRAMES = 8
const MAX_LINES = 30

// Not faults in JBrowse: a script on another origin, a browser warning, and a
// server that did not answer or no longer holds this release's chunks
const noise =
  /Script error\.|ResizeObserver loop|Failed to fetch|NetworkError when|Network error fetching|Load failed|Loading (?:CSS )?chunk|dynamically imported module|Importing a module script|HTTP \d{3}/

// Our own work: a dev server, a local production build, and Desktop run
// unpackaged, which always loads its page from localhost
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]'])

export type CrashSource =
  | 'boundary'
  | 'uncaught'
  | 'unhandledRejection'
  | 'reaction'

export interface CrashReport {
  source: CrashSource
  message: string
  stack: string
}

// What a message is reported as. A message matching none is reported by its
// error's type alone.
const descriptions: [RegExp, string][] = [
  [
    /properties of undefined|undefined is not an object|can't access property .* is undefined/,
    'property of undefined',
  ],
  [
    /properties of null|null is not an object|can't access property .* is null/,
    'property of null',
  ],
  [/is not a function/, 'not a function'],
  [/is not iterable/, 'not iterable'],
  [/is not a constructor/, 'not a constructor'],
  [/before initialization/, 'used before initialization'],
  [/is not defined|Can't find variable/, 'not defined'],
  [/Maximum call stack|too much recursion/, 'too much recursion'],
  [
    /Invalid (?:typed )?array length|invalid array length|Array buffer allocation/,
    'array too large',
  ],
  [/Invalid string length/, 'string too long'],
  [/out of memory/i, 'out of memory'],
  [/undefined or null to object/, 'undefined or null as an object'],
  [/'(?:removeChild|insertBefore)' on 'Node'/, 'page changed under React'],
  [/no longer part of a state tree/, 'dead state tree node'],
  [/Error while converting/, 'state tree conversion'],
  [/could not be cloned/, 'not cloneable'],
]

const errorTypes = [
  'AggregateError',
  'DataCloneError',
  'Error',
  'InvalidStateError',
  'NotFoundError',
  'QuotaExceededError',
  'RangeError',
  'ReferenceError',
  'RuntimeError',
  'SecurityError',
  'SyntaxError',
  'TimeoutError',
  'TypeError',
]

function describe(text: string) {
  const read = text.slice(0, MAX_READ)
  const type =
    errorTypes.find(t => read === t || read.startsWith(`${t}:`)) ??
    'Other error'
  const reactCode = /Minified React error #(\d{1,3});/.exec(read)?.[1]
  const description = reactCode
    ? `React error ${reactCode}`
    : descriptions.find(([pattern]) => pattern.test(read))?.[1]
  return description ? `${type}: ${description}` : type
}

// A position is sent only in a bundle of JBrowse's own, named with the build's
// content hash, or in a plugin, whose name the usage report already carries.
// Desktop's bundles sit at the root of its app.asar, and the folder it is
// installed in is left out.
function describeFrame(uri: string, line: number, column: number) {
  const script =
    // eslint-disable-next-line no-restricted-syntax -- JBrowse's own script bundles
    /\/((?:static\/js|app\.asar)\/[\w-]+\.[\da-f]{8}(?:\.chunk)?\.js)(?:$|[?#])/.exec(
      uri,
    )?.[1] ?? /\bjbrowse-plugin-[\w-]+/.exec(uri)?.[0]
  return script ? `${script}:${line}:${column}` : 'other script'
}

const causeLine = /^(Caused by|Aggregated error): (.*)/

function describeStack(lines: string[]) {
  const kept: string[] = []
  let frames = 0
  for (const line of lines) {
    const cause = causeLine.exec(line)
    const frame = cause ? undefined : parseStackLine(line)
    if (cause) {
      frames = 0
      kept.push(`${cause[1]}: ${describe(cause[2]!)}`)
    } else if (frame && frames < MAX_FRAMES) {
      frames += 1
      kept.push(describeFrame(frame.uri, frame.line, frame.column))
    }
  }
  return kept.slice(0, MAX_LINES).join('\n')
}

function describeCrash(source: CrashSource, error: unknown) {
  const text = `${error}`
  const lines = formatErrorStack(error).split('\n')
  return isAbortException(error) ||
    [text, ...lines.filter(line => causeLine.test(line))].some(t =>
      noise.test(t.slice(0, MAX_READ)),
    ) ||
    lines.some(line => line.includes('-extension://'))
    ? undefined
    : { source, message: describe(text), stack: describeStack(lines) }
}

async function send(report: CrashReport, version: string) {
  try {
    await fetch(crashReportUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...report, version, electron: isElectron }),
      // a reload is often the next thing that happens
      keepalive: true,
    })
  } catch (e) {
    console.warn('Failed to send a crash report.', e)
  }
}

const seen = new Set<string>()
let waiting: CrashReport[] = []
// undefined until a config has said whether reports may go
let allowed: boolean | undefined
let appVersion = ''

/** Called where errors are already being handled, so it never throws */
export function recordCrash(source: CrashSource, error: unknown) {
  try {
    if (
      allowed !== false &&
      seen.size < MAX_PER_PAGE &&
      process.env.NODE_ENV !== 'development' &&
      !localHosts.has(window.location.hostname) &&
      // our own browser tests and screenshots
      !navigator.webdriver
    ) {
      const report = describeCrash(source, error)
      // not keyed by source: a boundary's error can also arrive as uncaught
      const key = report ? `${report.message}\n${report.stack}` : ''
      if (report && !seen.has(key)) {
        seen.add(key)
        if (allowed) {
          void send(report, appVersion)
        } else {
          waiting.push(report)
        }
      }
    }
  } catch (e) {
    console.error(e)
  }
}

/**
 * A product calls this as it starts to load a config, so what the last one
 * allowed does not carry over to a crash in loading the next.
 */
export function holdCrashReports() {
  allowed = undefined
}

export function allowCrashReports(enabled: boolean, version: string) {
  allowed = enabled
  appVersion = version
  if (enabled) {
    for (const report of waiting) {
      void send(report, version)
    }
  }
  waiting = []
}
