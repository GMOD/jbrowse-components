// `postMessage` addresses a bad transfer-list entry by index and nothing else.
// Measured in a real worker (Chrome 152), which is where these are read:
//
//   ArrayBuffer at index 19 is already detached.
//   ArrayBuffer at index 2 is a duplicate of an earlier ArrayBuffer.
//   Value at index 0 does not have a transferable type.
//
// Node (and so the jest suites) words it without an index at all, measured:
//
//   Cannot transfer object of unsupported type.      (a detached list entry)
//   An ArrayBuffer is detached and could not be cloned.   (a detached field)
//
// So with no index, a detached buffer is looked for directly (see
// explainDetached), the one cause worth naming without the browser's help.
//
// Chrome names the CAUSE, in its own words, and separates the three. What it
// never names is the FIELD — and the list is assembled by hand at each call
// site, so acting on "index 19" means re-deriving that list's layout from
// source. The synteny list's layout moves with the track's attribute-channel
// count, so that answer is not even stable across tracks. Supplying the field
// is the whole job here; do not re-derive the cause, which is already in the
// sentence this appends to.
//
// Only runs on the error path.

// The deepest RPC result in the tree is the multi-sample variant one:
// `perRegionCellData.0.featureInfo.<index>.genotypeCodes` — four containers
// down. The alignments result is three (`groups.3.data.mismatchStarts`),
// synteny two (`instanceData.bp1`, `attributes.identity`) and most are one. The
// walk is capped rather than unbounded because a payload also carries plain data
// — a featureIds array of half a million strings — and there is no reason to
// descend past where buffers are known to live.
//
// A cap that is too SHORT fails silently and expensively: it reports the blamed
// entry as "not in the payload", which reads as a bug in the transfer list. That
// is how this number was found to be wrong twice, so it is stated with the shape
// it has to cover rather than left as a bare 2.
const MAX_DEPTH = 4

// The allocation a payload node names, whether it is a view or the buffer.
function bufferOf(node: unknown) {
  return ArrayBuffer.isView(node)
    ? node.buffer
    : node instanceof ArrayBuffer
      ? node
      : undefined
}

/**
 * What a container holds, as `[path, value]` — the one place that knows a Map
 * and a Set carry payload the way an object's fields do.
 *
 * `Object.entries` yields `[]` for both, so a matrix keyed by sample name read
 * as an EMPTY payload to every walk in this file. That is the shape
 * `MultiWiggleGetScoreMatrix` and `MultiSampleVariantGetGenotypeMatrix` return,
 * and it failed in both directions at once: the wiggle matrix's hand-built list
 * is correct and `checkTransferList` reported every entry of it as "not in the
 * payload" — the exact wording {@link bufferPaths} exists to avoid — while the
 * variant matrix transfers nothing and no check could say so.
 *
 * A Map's key is worth printing (`rows.HG002` names the sample); a Set has no
 * name for its members, so they get their position.
 */
export function* containerEntries(
  obj: object,
  prefix: string,
): Generator<[string, unknown]> {
  const join = (key: string) => (prefix ? `${prefix}.${key}` : key)
  if (obj instanceof Map) {
    for (const [key, value] of obj) {
      yield [join(String(key)), value]
    }
  } else if (obj instanceof Set) {
    let i = 0
    for (const value of obj) {
      yield [join(`<${i++}>`), value]
    }
  } else {
    for (const [key, value] of Object.entries(obj)) {
      yield [join(key), value]
    }
  }
}

/**
 * Every payload field each transferred buffer is reachable by.
 *
 * Several fields can name one buffer, so this collects all of them rather than
 * the first: subarrays of a shared allocation are exactly how a duplicate entry
 * gets into a hand-built list, and naming both ends is what makes that
 * actionable.
 */
export function bufferPaths(value: unknown) {
  const paths = new Map<ArrayBufferLike, string[]>()
  const seen = new WeakSet<object>()
  const visit = (node: unknown, prefix: string, depth: number) => {
    if (!node || typeof node !== 'object' || depth > MAX_DEPTH) {
      return
    }
    // A result can BE a buffer rather than hold one — `rpcResult(buf, [buf])`.
    // Without this the root has no fields to walk, so the entry blamed by index
    // reads as "not in the payload", which is the one wording that sends the
    // reader looking for a list bug that isn't there.
    const root = bufferOf(node)
    if (root) {
      paths.set(root, [...(paths.get(root) ?? []), prefix || '<result>'])
      return
    }
    // structuredClone accepts a cyclic payload, so the walk over one has to
    // terminate on its own
    if (seen.has(node)) {
      return
    }
    seen.add(node)
    for (const [path, child] of containerEntries(node, prefix)) {
      const buffer = bufferOf(child)
      if (buffer) {
        paths.set(buffer, [...(paths.get(buffer) ?? []), path])
      } else {
        visit(child, path, depth + 1)
      }
    }
  }
  visit(value, '', 0)
  return paths
}

/**
 * The error to send when `postMessage` rejects a reply, with the transfer-list
 * entry it blamed named by field.
 *
 * Returns the original error untouched when the message addresses no index: an
 * unserializable payload ("() => {} could not be cloned") reports that way and
 * has nothing to do with the transfer list, so a report about transfers would
 * point at the wrong thing entirely.
 */
export function explainTransferError(
  error: unknown,
  value: unknown,
  transferables: readonly Transferable[],
  method?: string,
) {
  if (!(error instanceof Error)) {
    return error
  }
  const index = Number(/ at index (\d+)/.exec(error.message)?.[1])
  const entry = transferables[index]
  if (entry === undefined) {
    return explainDetached(error, value, transferables, method)
  }

  const paths = bufferPaths(value)
  const fields = (
    entry instanceof ArrayBuffer ? paths.get(entry) : undefined
  )?.join(', ')
  // A buffer the walk cannot reach is reported with the two counts, because
  // together they say which of the two things went wrong: "n-1 of n" means the
  // list names a buffer the result does not carry — the transfer is giving away
  // something the worker still owns, which is a bug in the list and not in the
  // walk. A low count means the payload is a shape this walk does not cover, and
  // the layout has to come from source after all.
  const reachable = transferables.filter(
    t => t instanceof ArrayBuffer && paths.has(t),
  ).length
  const at =
    fields ??
    `not in the payload (${reachable} of ${transferables.length} entries are)`
  const first = transferables.indexOf(entry)
  const detail =
    first < index
      ? `index ${index} repeats index ${first} — one allocation, reached by ${at}`
      : `index ${index} is ${at}`

  return annotate(error, detail, method)
}

// `detached` is ES2024, in every browser JBrowse supports; without it a zero
// length is the best guess, and on this path a wrong guess costs one sentence.
function isDetached(buffer: ArrayBufferLike) {
  return 'detached' in buffer
    ? (buffer as { detached: boolean }).detached
    : buffer.byteLength === 0
}

// For a message with no index: name every field carrying a detached buffer,
// whether the list names it or only the payload does. A detached buffer in a
// reply is one the worker kept across calls (a cache, a module-level empty),
// which an earlier reply moved. Anything else, such as an unserializable
// payload ("() => {} could not be cloned"), has nothing to do with the
// transfer list, and gets the original error back untouched.
function explainDetached(
  error: Error,
  value: unknown,
  transferables: readonly Transferable[],
  method?: string,
) {
  const listsOne = transferables.some(
    t => t instanceof ArrayBuffer && isDetached(t),
  )
  if (!listsOne && !/detached/i.test(error.message)) {
    return error
  }
  const fields = [...bufferPaths(value)]
    .filter(([buffer]) => isDetached(buffer))
    .flatMap(([, paths]) => paths)
  if (fields.length === 0) {
    return error
  }
  return annotate(
    error,
    `${fields.join(', ')} carr${fields.length === 1 ? 'ies' : 'y'} an already-detached buffer: one held across calls and moved by an earlier reply; allocate it per call`,
    method,
  )
}

function annotate(error: Error, detail: string, method?: string) {
  // Which method built the list is the other half of "which field", and it is
  // not on the stack: the post happens in a `.then` off the method's promise,
  // so the trace is `post` / `reply` and nothing above.
  const where = method ? `${method}: ` : ''
  const annotated = new Error(`${error.message} — ${where}${detail}`)
  // the throw site and the browser's own error name, both of which a plain
  // rethrow would drop
  annotated.stack = error.stack
  annotated.name = error.name
  return annotated
}
