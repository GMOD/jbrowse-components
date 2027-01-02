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
 * private address: only words written in this file, positions in JBrowse's own
 * scripts and its plugins', which lead to the line that threw, and for a script
 * that is neither, the kind of script it was.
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
// How many plugin scripts a page is remembered as having run
const MAX_PLUGIN_SCRIPTS = 50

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

// A url with its query and fragment dropped, since a plugin's own url carries a
// cache buster that its stack frames need not repeat
function scriptKey(uri: string) {
  return uri.replace(/[?#].*$/, '')
}

const pluginScripts = new Set<string>()

/**
 * Every script a plugin was loaded from, so a frame in one is reported as a
 * plugin's wherever it is hosted. `PluginLoader` notes each as it runs it.
 *
 * What the set holds is never sent and never read out: it is matched against a
 * frame's url and nothing else. A url can name a sample, an institution or a
 * home directory, so keep it that way.
 *
 * The match is the exact url, so a plugin that loads a sibling chunk of its own,
 * or whose url redirected to the one its frames carry, is read as a script we
 * cannot name rather than as a plugin's. Matching a directory instead would
 * claim every other script beside it, which is worse.
 */
export function notePluginScript(uri: string) {
  if (pluginScripts.size < MAX_PLUGIN_SCRIPTS) {
    pluginScripts.add(scriptKey(uri))
  }
}

/**
 * A script we cannot name is reported as the kind of script it is and nothing
 * else: a position in it leads nowhere, and its url can name a sample or a
 * person's home directory.
 *
 * - `app script` is a file inside Desktop's own app.asar that the bundle names
 *   in `describeFrame` did not match. It tells a build of ours whose scripts are
 *   named some other way — which would otherwise read as the user's own file —
 *   apart from a file the user really did put there.
 * - `local script` is any other file on the computer JBrowse runs on, which on
 *   Desktop is where a plugin kept outside the app sits.
 * - `blob script` is a script the page built in memory. No product makes its
 *   workers this way, so one of these is someone else's.
 *
 * `products/aws/error-reports/src/crash.mjs` keeps the same words: one added
 * here that is missing there is dropped from every report it appears in.
 */
function scriptKind(uri: string) {
  return uri.startsWith('blob:')
    ? 'blob script'
    : /\/app\.asar(?:\.unpacked)?\//.test(uri)
      ? 'app script'
      : uri.startsWith('file:')
        ? 'local script'
        : 'other script'
}

// One of JBrowse's own bundles, named with the build's content hash, and found
// by the folder of the page: any other site can have a static/js, whose names
// are its own. Desktop's bundles sit at the root of its app.asar, and the folder
// it is installed in is left out.
function ownScript(script: string) {
  const folder = new URL('.', document.baseURI).href
  const path = script.startsWith(folder) ? script.slice(folder.length) : ''
  const name = folder.endsWith('/app.asar/') ? `app.asar/${path}` : path
  // eslint-disable-next-line no-restricted-syntax -- JBrowse's own script bundles
  return /^(?:static\/js|app\.asar)\/[\w-]+\.[\da-f]{8}(?:\.chunk)?\.js$/.test(
    name,
  )
    ? name
    : undefined
}

// A plugin is named only where the plugin store hosts it. Anywhere else the name
// can be one somebody gave a folder of their own.
function pluginScript(script: string) {
  return (
    /^https:\/\/jbrowse\.org\/plugins\/(?:@[\w-]+\/)?(jbrowse-plugin-[\w-]+)\//.exec(
      script,
    )?.[1] ?? (pluginScripts.has(script) ? 'plugin script' : undefined)
  )
}

// A position is sent only where it leads somewhere: a bundle of JBrowse's own,
// or a script a plugin was loaded from. `named` is what the frame is, not how it
// reads, so a new kind of script cannot quietly start counting as a named one.
function describeFrame(uri: string, line: number, column: number) {
  const key = scriptKey(uri)
  const script = ownScript(key) ?? pluginScript(key)
  return script
    ? { text: `${script}:${line}:${column}`, named: true }
    : { text: scriptKind(uri), named: false }
}

const causeLine = /^(Caused by|Aggregated error): (.*)/

function describeStack(lines: string[]) {
  const kept: string[] = []
  let frames = 0
  // Each kind of script we cannot name is worth one line: forty frames of a
  // library say no more than one, and a run of them must not spend MAX_FRAMES
  // before the frame that says where in JBrowse the error came from, nor crowd
  // out the kinds below it, which are the interesting ones.
  let kinds = new Set<string>()
  for (const line of lines) {
    const cause = causeLine.exec(line)
    const frame = cause ? undefined : parseStackLine(line)
    if (cause) {
      frames = 0
      kinds = new Set()
      kept.push(`${cause[1]}: ${describe(cause[2]!)}`)
    } else if (frame) {
      const { text, named } = describeFrame(frame.uri, frame.line, frame.column)
      if (named) {
        if (frames < MAX_FRAMES) {
          frames += 1
          kept.push(text)
        }
      } else if (!kinds.has(text)) {
        kinds.add(text)
        kept.push(text)
      }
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
  // Called before the next config's plugins load, so a url the last one ran
  // cannot go on naming frames as a plugin's that this one never loaded
  pluginScripts.clear()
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
