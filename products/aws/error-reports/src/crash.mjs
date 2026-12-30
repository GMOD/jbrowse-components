import { createHash } from 'node:crypto'

const sources = ['boundary', 'uncaught', 'unhandledRejection', 'reaction']
// A build that is not a release ends in its commit: 5.0.0-rc.3+8988a66d01
const versionPattern =
  /^\d{1,3}\.\d{1,3}\.\d{1,3}(?:-(?:alpha|beta|rc)\.\d{1,3})?(?:\+[\da-f]{7,12})?$/
// The app sends only words of its own. Anyone can post here, so nothing outside
// these shapes, a link above all, gets as far as the mail.
const messagePattern =
  /^[A-Z][A-Za-z]{1,40}(?: error)?(?:: [A-Za-z ]{1,60}\d{0,3})?$/
const framePattern =
  /^(?:(?:(?:static\/js|app\.asar)\/[\w-]{1,40}\.[\da-f]{8}(?:\.chunk)?\.js|jbrowse-plugin-[\w-]{1,60}|plugin script):\d{1,9}:\d{1,9}|app script|blob script|local script|other script)$/
// The kinds of script the app could not name. They carry no position and say
// nothing about where the crash was. `crashReports.ts` writes these words: one
// it adds that is missing here is dropped from every report it appears in.
const unnamedFrames = new Set([
  'app script',
  'blob script',
  'local script',
  'other script',
])
const causePrefix = /^(?:Caused by|Aggregated error): /

function clip(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function stackLines(stack) {
  return stack
    .split('\n')
    .filter(
      line =>
        framePattern.test(line) ||
        (causePrefix.test(line) &&
          messagePattern.test(line.replace(causePrefix, ''))),
    )
    .slice(0, 30)
    .join('\n')
}

export function parseCrash(body) {
  try {
    const { source, message, stack, version, electron } = JSON.parse(body ?? '')
    const fields = {
      source,
      message: clip(message, 200),
      stack: stackLines(clip(stack, 6000)),
      version: clip(version, 48),
      electron: electron === true,
    }
    return messagePattern.test(fields.message) &&
      sources.includes(source) &&
      versionPattern.test(fields.version)
      ? fields
      : undefined
  } catch {
    return undefined
  }
}

// The same kind of error thrown from the same place is one crash. A script's
// name holds a hash of its content, so a crash keeps its signature over releases
// that leave that script alone.
//
// The topmost frame that names a script, since every crash whose stack starts
// in a script the app cannot name would otherwise be one row: those sign on the
// whole stack instead, which is the kinds of script that were running. A cause
// label is not a frame — reading one as the top of the stack put every crash
// wrapped the same way back into one row, and ignored the position below it.
export function signature({ message, stack }) {
  const lines = stack.split('\n')
  const top =
    lines.find(line => framePattern.test(line) && !unnamedFrames.has(line)) ??
    stack
  return createHash('sha256')
    .update(`${message}\n${top}`)
    .digest('hex')
    .slice(0, 32)
}

export const dayOf = date => date.toISOString().slice(0, 10)

export function dayBefore(date) {
  return dayOf(new Date(date.getTime() - 24 * 60 * 60 * 1000))
}

const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`

const maxShown = 50

function crashBlock({
  count,
  isNew,
  message,
  stack,
  source,
  versions,
  desktop,
}) {
  return [
    `${isNew ? 'NEW  ' : ''}${count}x  ${message}`,
    `  ${source}, in ${[...versions].toSorted().join(', ')}${desktop ? `, ${desktop} on Desktop` : ''}`,
    ...(stack ? stack.split('\n').map(line => `    ${line}`) : []),
  ].join('\n')
}

// `crashes` is every distinct crash of the day that was read; `more` says the
// day held others that were not.
export function digest(day, crashes, more = false) {
  const ordered = crashes.toSorted(
    (a, b) => Number(b.isNew) - Number(a.isNew) || b.count - a.count,
  )
  const total = crashes.reduce((sum, c) => sum + c.count, 0)
  const fresh = crashes.filter(c => c.isNew).length
  const hidden = crashes.length - maxShown
  return {
    subject: `JBrowse crashes ${day}: ${plural(crashes.length, 'distinct crash', 'distinct crashes')}, ${fresh} new, ${plural(total, 'report')}`,
    text: [
      ...ordered.slice(0, maxShown).map(crashBlock),
      ...(hidden > 0 ? [`...and ${hidden} more in the table.`] : []),
      ...(more
        ? ['The day held more distinct crashes than the digest reads.']
        : []),
      'Read a stack with: node decode.mjs <version> < stack.txt (in products/aws/error-reports)',
    ].join('\n\n'),
  }
}
