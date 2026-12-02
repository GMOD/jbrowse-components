import { onReactionError } from 'mobx'

/**
 * Errors the page raised that nothing else an agent reads carries.
 *
 * `notifications` holds only what someone chose to raise, and `notReady` only
 * what a display recorded on itself. An uncaught throw, a rejected promise
 * nobody awaited, and a mobx reaction that threw all reach devtools and stop
 * there — the class that settles clean and screenshots as a browser with one
 * track quietly missing. mobx reports a reaction's throw to `onReactionError`
 * and to no caller, which is why this imports mobx.
 *
 * The newest entries are kept, since a tab nobody drained since boot would
 * otherwise answer an agent's first read with stale errors and drop its own.
 * A repeat folds into its entry's `count`, so a reaction throwing on every
 * frame cannot evict the error that started it. `ageMs` is how long ago the
 * entry last fired, which separates what predates the reader from what its own
 * call raised.
 */
const MAX_ENTRIES = 20
const MAX_CHARS = 500

type PageErrorSource = 'uncaught' | 'unhandledRejection' | 'reaction'

export interface PageError {
  source: PageErrorSource | 'dropped'
  message: string
  count: number
  ageMs: number
}

interface Entry {
  source: PageErrorSource
  message: string
  count: number
  lastAt: number
}

let buffered: Entry[] = []
let dropped = 0
let lastDroppedAt = 0

function messageOf(value: unknown) {
  const text =
    value instanceof Error ? `${value.name}: ${value.message}` : String(value)
  return text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS)}…` : text
}

function record(source: PageErrorSource, value: unknown) {
  const message = messageOf(value)
  const now = Date.now()
  const repeat = buffered.find(
    e => e.source === source && e.message === message,
  )
  if (repeat) {
    repeat.count += 1
    repeat.lastAt = now
  } else {
    buffered.push({ source, message, count: 1, lastAt: now })
    if (buffered.length > MAX_ENTRIES) {
      const evicted = buffered.shift()!
      dropped += evicted.count
      lastDroppedAt = evicted.lastAt
    }
  }
}

let watching = false

/** Idempotent; installs nothing on import, only where a product calls it. */
export function watchPageErrors() {
  if (!watching && typeof window !== 'undefined') {
    watching = true
    window.addEventListener('error', event => {
      record('uncaught', event.error ?? event.message)
    })
    window.addEventListener('unhandledrejection', event => {
      record('unhandledRejection', event.reason)
    })
    onReactionError(e => {
      record('reaction', e)
    })
  }
}

/** Delivered once each, to whichever reader drains first. */
export function drainPageErrors(): PageError[] {
  const now = Date.now()
  const errors = [
    ...(dropped > 0
      ? [
          {
            source: 'dropped' as const,
            message: `${dropped} earlier page error(s) dropped`,
            count: dropped,
            ageMs: now - lastDroppedAt,
          },
        ]
      : []),
    ...buffered.map(({ source, message, count, lastAt }) => ({
      source,
      message,
      count,
      ageMs: now - lastAt,
    })),
  ]
  buffered = []
  dropped = 0
  return errors
}
