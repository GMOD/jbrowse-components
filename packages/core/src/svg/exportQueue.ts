import { makeAbortError } from '../util/aborting.ts'

let exportQueue: Promise<unknown> = Promise.resolve()

function abortReason(signal: AbortSignal) {
  return signal.reason instanceof Error ? signal.reason : makeAbortError()
}

/** `work`, rejecting as soon as `signal` aborts, which leaves it detached */
export function untilAborted<T>(
  work: Promise<T>,
  signal: AbortSignal | undefined,
) {
  return signal
    ? new Promise<T>((resolve, reject) => {
        const abort = () => {
          reject(abortReason(signal))
        }
        if (signal.aborted) {
          abort()
        } else {
          signal.addEventListener('abort', abort, { once: true })
        }
        work.then(resolve, reject).finally(() => {
          signal.removeEventListener('abort', abort)
        })
      })
    : work
}

/**
 * Runs `work` once every export queued before it has settled. An export that
 * lays the live view out for itself, at another width or in another font,
 * queues here, so the layout each one puts back is the screen's. An abort
 * rejects at once and frees the queue: a waiting export never starts, and a
 * running one finishes detached.
 */
export function queueExport<T>(work: () => Promise<T>, signal?: AbortSignal) {
  const run = exportQueue.then(() =>
    signal?.aborted
      ? Promise.reject(abortReason(signal))
      : untilAborted(work(), signal),
  )
  exportQueue = run.catch(() => undefined)
  return untilAborted(run, signal)
}
