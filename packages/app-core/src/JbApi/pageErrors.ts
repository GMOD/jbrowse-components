import { recordCrash } from '@jbrowse/core/util/crashReports'
import { onReactionError } from 'mobx'

/**
 * Uncaught throws, unawaited rejections and dead mobx reactions: errors that
 * raise no toast and mark no display, so a session settles clean and draws one
 * track short. mobx reports a reaction's throw to `onReactionError` alone.
 *
 * The most recently fired entries are kept and a repeat folds into its
 * entry's `count` and moves to the end, so a tab nobody drained since boot, or
 * a reaction throwing every frame, cannot push out the error an agent's own
 * call raised, even one that first fired before the others.
 */
const MAX_ENTRIES = 20
const MAX_CHARS = 500

type PageErrorSource = 'uncaught' | 'unhandledRejection' | 'reaction'

export type PageError =
  | { source: PageErrorSource; message: string; count: number; ageMs: number }
  | { source: 'dropped'; message: string }

interface Entry {
  source: PageErrorSource
  message: string
  count: number
  lastAt: number
}

let buffered: Entry[] = []
let dropped = 0

function messageOf(value: unknown) {
  const text =
    value instanceof Error ? `${value.name}: ${value.message}` : String(value)
  return text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS)}…` : text
}

function record(source: PageErrorSource, value: unknown) {
  recordCrash(source, value)
  const message = messageOf(value)
  const now = performance.now()
  const repeat = buffered.find(
    e => e.source === source && e.message === message,
  )
  buffered = [
    ...buffered.filter(e => e !== repeat),
    { source, message, count: (repeat?.count ?? 0) + 1, lastAt: now },
  ]
  for (const evicted of buffered.slice(0, -MAX_ENTRIES)) {
    dropped += evicted.count
  }
  buffered = buffered.slice(-MAX_ENTRIES)
}

let watching = false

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

export function drainPageErrors(): PageError[] {
  const now = performance.now()
  const errors: PageError[] = [
    ...(dropped > 0
      ? [
          {
            source: 'dropped' as const,
            message: `${dropped} earlier page error(s) dropped`,
          },
        ]
      : []),
    ...buffered.map(({ source, message, count, lastAt }) => ({
      source,
      message,
      count,
      ageMs: Math.round(now - lastAt),
    })),
  ]
  buffered = []
  dropped = 0
  return errors
}
