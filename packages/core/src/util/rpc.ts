// straight from the defining module, not the librpc barrel that re-exports it:
// RpcServer.ts imports this file, so going through the barrel would loop
import type { RpcResult } from '../rpc/RpcServer.ts'

/**
 * Type guard to check if a value is an RpcResult.
 * Used to detect when a renderer has returned pre-serialized data with transferables.
 *
 * Note: Transferables flow only from worker to main thread (in responses),
 * not from main thread to worker. This is because the render results contain
 * ImageBitmaps and ArrayBuffers that benefit from zero-copy transfer.
 */
export function isRpcResult(value: unknown): value is RpcResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    '__rpcResult' in value &&
    value.__rpcResult === true
  )
}

/**
 * Take the `rpcResult` envelope off if there is one. Distributes over a union,
 * because a method can wrap one arm and not another — only the data half of the
 * canvas gates owns buffers worth transferring.
 */
export type UnwrapRpcResult<T> = T extends RpcResult<infer V> ? V : T

export function unwrapRpcResult<T>(value: T) {
  return (isRpcResult(value) ? value.value : value) as UnwrapRpcResult<T>
}

/**
 * The transfer list for an RPC reply: the buffer under each holder's own
 * typed-array and `ArrayBuffer` fields (a Map's or Set's values count as its
 * fields), once each. The caller names the holders it allocated for this call;
 * an `undefined` holder is skipped. A typed array passed as a holder yields
 * nothing: pass the object that owns it.
 *
 * The holders come as one array rather than as arguments, since a spread of
 * every region's sources can pass the engine's argument limit (a RangeError
 * near 150k in V8).
 *
 * One level into each holder, never into an array. A reply also carries plain
 * data — a `featureIds` array of half a million strings — and walking that
 * costs 20-230 ms a reply, so a producer whose buffers sit deeper names those
 * holders too (`...pairRuns.map(r => r.expected)`). Path strings are built
 * only on the error path (explainTransferError), not here.
 *
 * Deduped because several fields can view one allocation, and postMessage
 * rejects a list that repeats a buffer: wiggle's `processFeaturesFromArrays`
 * aliases min and max onto the scores where no feature is a summary, and a
 * variant spanning two regions ships one `genotypeCodes` in both. A
 * `SharedArrayBuffer` is left out, since it can only be cloned.
 *
 * Transferring MOVES the buffer. Every one a holder reaches must be allocated
 * by the call that replies: a module-level empty result that a broader walk
 * swept in was detached by the first call, and every later call failed (the
 * `hg002_haplotypes_*` figures, 2026-08-15). When a detached buffer reaches
 * postMessage anyway, the server's reply names its field (explainTransferError).
 */
export function transferableBuffers(holders: readonly (object | undefined)[]) {
  const buffers = new Set<ArrayBuffer>()
  const add = (value: unknown) => {
    const buffer = ArrayBuffer.isView(value) ? value.buffer : value
    if (buffer instanceof ArrayBuffer) {
      buffers.add(buffer)
    }
  }
  for (const holder of holders) {
    // `for...in` rather than containerEntries or Object.values, since one
    // holder per feature is common and allocating an entry per field measured
    // two to four times slower. Own keys only, as containerEntries reads.
    if (holder instanceof Map || holder instanceof Set) {
      for (const value of holder.values()) {
        add(value)
      }
    } else if (holder) {
      for (const key in holder) {
        if (Object.hasOwn(holder, key)) {
          add((holder as Record<string, unknown>)[key])
        }
      }
    }
  }
  return [...buffers]
}
