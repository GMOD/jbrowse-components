import { formatErrorStack } from '../ui/formatErrorStack.ts'
import { parseStackLine } from '../ui/parseStackLine.ts'
import { isAbortException } from './aborting.ts'
import { isElectron } from './environment.ts'

/**
 * Crashes sent without a click: what an error boundary caught, and the uncaught
 * errors, rejections and dead mobx reactions `watchPageErrors` hears. The
 * `error-reports` Lambda counts them and mails a daily digest. A failed track
 * load reaches neither path and is not reported.
 *
 * Nothing is sent until `doAnalytics` has read `analytics.enabled`, so an
 * embedded component, which never calls it, sends nothing. The privacy page
 * says what a report holds.
 */
const crashReportUrl = 'https://api.jbrowse.org/errors/v1/crash'

const MAX_PER_PAGE = 5
const MAX_MESSAGE = 500
const MAX_CAUSE_MESSAGE = 200
// How much of a message is read at all: the patterns below backtrack, and an
// error can quote a whole file
const MAX_READ = 1500
// Per error in a cause chain, so a deep wrapper leaves room for its cause
const MAX_FRAMES = 8
const MAX_LINES = 30

// Not faults in JBrowse: a script on another origin, a browser warning, and a
// server that did not answer or no longer holds this release's chunks
const noise =
  /Script error\.|ResizeObserver loop|Failed to fetch|NetworkError when|Network error fetching|Load failed|Loading (?:CSS )?chunk|dynamically imported module|Importing a module script|HTTP \d{3}/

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

const dataFile =
  /[^\s/\\]+\.(?:2bit|bai|bam|bcf|bed|bedpe|bigbed|bigwig|bb|bw|chain|cram|crai|csi|csv|fa|fai|fasta|fastq|fq|gff3?|gtf|gz|gzi|hic|jbrowse|json|maf|paf|sizes|tbi|tsv|txt|vcf|zarr|zip)\b/gi

/**
 * The message without what may be the user's: addresses, paths, file names,
 * positions, and anything quoted or in braces, a quote left open included. The
 * identifiers that engines, the DOM and mobx-state-tree quote are JBrowse's own
 * and tell two such errors apart, so they stay, except one that has the run of
 * digits a sample name does.
 */
export function redactMessage(message: string) {
  return (
    message
      .slice(0, MAX_READ)
      .replaceAll(
        /\b(reading|setting|evaluating|access property|Object type:) (['"])(?![^'"]*\d{3})([\w$.]+)\2/g,
        '$1 $3',
      )
      .replaceAll(/\bexecute '(\w+)' on '(\w+)'/g, 'execute $1 on $2')
      .replaceAll(/`(?:[^]*`|[^]*$)/g, '<text>')
      .replaceAll(/\{(?:[^]*\}|[^]*$)/g, '<data>')
      .replaceAll(/"(?:[^]*"|[^]*$)/g, '<text>')
      .replaceAll(/(^|[^\w])'(?:[^]*'(?!\w)|[^]*$)/g, '$1<text>')
      .replaceAll(/\b[a-z][\w+.-]*:\/\/\S+/gi, '<url>')
      .replaceAll(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '<email>')
      // a folder can have a space in it, so to the last separator on the line
      .replaceAll(
        /(^|[\s(=:])(?:[a-z]:\\|~?\/|\.{1,2}\/|\\\\)(?:[^\n]*[\\/])?[^\s):]*/gi,
        '$1<path>',
      )
      .replaceAll(/[^\s:(]+[\\/][^\s):]*/g, '<path>')
      .replaceAll(dataFile, '<file>')
      .replaceAll(/[^\s:]+:\d[\d,]*(?:(?:-|\.\.)\d[\d,]*)?/g, '<region>')
  )
}

// JBrowse's own bundles, and a plugin's, whose name the usage report already
// carries. Any other script is only said to be one.
function scriptName(uri: string) {
  return (
    // eslint-disable-next-line no-restricted-syntax -- JBrowse's own script bundles
    /\/(static\/js\/[\w.-]+\.js)(?:$|[?#])/.exec(uri)?.[1] ??
    /\bjbrowse-plugin-[\w-]+/.exec(uri)?.[0] ??
    '<other script>'
  )
}

const causeLine = /^(Caused by|Aggregated error): (.*)/

function redactStack(lines: string[]) {
  const kept: string[] = []
  let frames = 0
  for (const line of lines) {
    const cause = causeLine.exec(line)
    const frame = cause ? undefined : parseStackLine(line)
    if (cause) {
      frames = 0
      kept.push(
        `${cause[1]}: ${redactMessage(cause[2]!).slice(0, MAX_CAUSE_MESSAGE)}`,
      )
    } else if (frame && frames < MAX_FRAMES) {
      frames += 1
      const name = /^[\w$.<>/* [\]]{0,80}$/.test(frame.name) ? frame.name : ''
      kept.push(
        `${name}@${scriptName(frame.uri)}:${frame.line}:${frame.column}`,
      )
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
    : {
        source,
        message: redactMessage(text).slice(0, MAX_MESSAGE),
        stack: redactStack(lines),
      }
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
