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
const MAX_FRAMES = 15

// Not faults in JBrowse: a script on another origin, a browser warning, and a
// server that did not answer
const noise =
  /Script error\.|ResizeObserver loop|Failed to fetch|NetworkError when|Load failed|HTTP \d{3}/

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
  /[^\s/\\]+\.(?:2bit|bai|bam|bcf|bed|bedpe|bigbed|bigwig|bb|bw|chain|cram|crai|csi|csv|fa|fai|fasta|fastq|fq|gff3?|gtf|gz|gzi|hic|json|maf|paf|tbi|tsv|txt|vcf|zarr|zip)\b/gi

/**
 * The message without what may be the user's: addresses, paths, file names,
 * positions, and anything quoted or in braces. The property name an engine
 * quotes in "reading 'x'" is JBrowse's own and is what tells two such errors
 * apart, so it stays.
 */
export function redactMessage(message: string) {
  return message
    .replaceAll(/\b(reading|setting) '([\w$]+)'/g, '$1 $2')
    .replaceAll(/\b(access property) "([\w$]+)"/g, '$1 $2')
    .replaceAll(/`[^]*`/g, '<text>')
    .replaceAll(/\{[^]*\}/g, '<data>')
    .replaceAll(/"[^]*"/g, '<text>')
    .replaceAll(/(^|[^\w])'[^]*'(?!\w)/g, '$1<text>')
    .replaceAll(/\b[a-z][\w+.-]*:\/\/\S+/gi, '<url>')
    .replaceAll(
      /(^|[\s(=:])(?:[a-z]:\\|~?\/|\.{1,2}\/|\\\\)[^\s):]+/gi,
      '$1<path>',
    )
    .replaceAll(dataFile, '<file>')
    .replaceAll(/[^\s:]+:\d[\d,]*(?:-|\.\.)\d[\d,]*/g, '<region>')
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

function redactStack(error: unknown) {
  return formatErrorStack(error)
    .split('\n')
    .map(line => {
      const cause = /^(Caused by|Aggregated error): (.*)/.exec(line)
      const frame = cause ? undefined : parseStackLine(line)
      return cause
        ? `${cause[1]}: ${redactMessage(cause[2]!)}`
        : frame
          ? `${/^[\w$.<> [\]]*$/.test(frame.name) ? frame.name : ''}@${scriptName(frame.uri)}:${frame.line}:${frame.column}`
          : undefined
    })
    .filter(line => line !== undefined)
    .slice(0, MAX_FRAMES)
    .join('\n')
}

function describeCrash(source: CrashSource, error: unknown) {
  const text = `${error}`
  const stack = error instanceof Error ? (error.stack ?? '') : ''
  return isAbortException(error) ||
    noise.test(text) ||
    stack.includes('-extension://')
    ? undefined
    : {
        source,
        message: redactMessage(text).slice(0, MAX_MESSAGE),
        stack: redactStack(error),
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
      process.env.NODE_ENV !== 'development'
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
