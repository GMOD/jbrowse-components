// `postMessage` names a bad transfer-list entry by index at best, and in no
// two runtimes the same way. Measured:
//
//   Chrome 152  ArrayBuffer at index 19 is already detached.
//               ArrayBuffer at index 2 is a duplicate of an earlier ArrayBuffer.
//   Node 24     Cannot transfer object of unsupported type.  (detached entry)
//               An ArrayBuffer is detached and could not be cloned.  (field)
//
// and Firefox says "could not be cloned" for a duplicate. None names the FIELD,
// and acting on "index 19" means re-deriving the list's layout from source,
// which for synteny moves with the track's attribute-channel count. So the
// message is not parsed at all: the defect is read off the transfer list and
// the payload themselves, and each is named by field.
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
 * The error to send when `postMessage` rejects a reply, with what is wrong in
 * its transfer list named by field: an entry that repeats an earlier one, a
 * view or SharedArrayBuffer where a buffer belongs, a detached buffer whether
 * the list or only the payload carries it.
 *
 * Returns the original error untouched when neither shows a defect: an
 * unserializable payload ("() => {} could not be cloned") has nothing to do
 * with the transfer list, so a report about transfers would point at the
 * wrong thing entirely.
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
  const paths = bufferPaths(value)
  // a list entry the payload does not carry gives away something the worker
  // still owns, which is a bug in the list rather than the payload
  const fieldsOf = (entry: unknown) => {
    const fields = paths.get(entry as ArrayBufferLike)
    return fields ? `at ${fields.join(', ')}` : 'not in the payload'
  }

  const defects: string[] = []
  // a Map rather than indexOf per entry: a variant reply lists a buffer per
  // variant, and the quadratic scan would stall the error itself
  const firstIndex = new Map<Transferable, number>()
  for (const [i, entry] of transferables.entries()) {
    const first = firstIndex.get(entry)
    if (first !== undefined) {
      defects.push(
        `index ${i} repeats index ${first}, one allocation ${fieldsOf(entry)}`,
      )
      continue
    }
    firstIndex.set(entry, i)
    if (ArrayBuffer.isView(entry)) {
      defects.push(`index ${i} is a view, where its .buffer belongs`)
    } else if (entry instanceof SharedArrayBuffer) {
      defects.push(`index ${i} is a SharedArrayBuffer, which only clones`)
    } else if (entry instanceof ArrayBuffer && isDetached(entry)) {
      defects.push(`index ${i} is detached, ${fieldsOf(entry)}`)
    }
  }
  for (const [buffer, fields] of paths) {
    if (!firstIndex.has(buffer as ArrayBuffer) && isDetached(buffer)) {
      defects.push(`${fields.join(', ')} carries a detached buffer`)
    }
  }
  if (defects.length === 0) {
    return error
  }
  const advice = defects.some(d => d.includes('detached'))
    ? '; a detached buffer was held across calls and moved by an earlier reply, so allocate it per call'
    : ''
  return annotate(error, `${defects.join('; ')}${advice}`, method)
}

// `detached` is ES2024, which every supported runtime has (Node 24, Electron,
// current browsers); a SharedArrayBuffer has none and is never detached
function isDetached(buffer: ArrayBufferLike) {
  return (buffer as { detached?: boolean }).detached === true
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
