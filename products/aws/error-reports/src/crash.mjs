import { createHash } from 'node:crypto'

const sources = ['boundary', 'uncaught', 'unhandledRejection', 'reaction']
const versionPattern = /^\d+\.\d+\.\d+[\w.+-]{0,32}$/

function clip(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

// Control characters other than newline and tab, which a mail would carry
function printable(text) {
  return text.replaceAll(/[^\P{Cc}\n\t]/gu, '')
}

export function parseCrash(body) {
  try {
    const { source, message, stack, version, electron } = JSON.parse(body ?? '')
    const fields = {
      source,
      message: printable(clip(message, 500)).replaceAll(/\s+/g, ' '),
      stack: printable(clip(stack, 4000)),
      version: clip(version, 48),
      electron: electron === true,
    }
    return fields.message &&
      sources.includes(source) &&
      versionPattern.test(fields.version)
      ? fields
      : undefined
  } catch {
    return undefined
  }
}

// The same message thrown from the same place is one crash. Numbers in the
// message vary from user to user. A script's name holds a hash of its content,
// so a crash keeps its signature over releases that leave that script alone.
export function signature({ message, stack }) {
  const top = stack.split('\n', 1)[0]
  return createHash('sha256')
    .update(`${message.replaceAll(/\d+/g, '#')}\n${top}`)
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
