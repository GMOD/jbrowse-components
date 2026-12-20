import { explainTransferError } from './explainTransferError.ts'

// Every failure here is real: posted through a node MessageChannel, which
// shares a worker's serializer, with a list that really is wrong. The function
// reads the defect off the list and the payload, never off the message, so a
// message typed out to match would test nothing.
function postError(value: unknown, transfer: Transferable[]) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { MessageChannel } = require('node:worker_threads') as {
    MessageChannel: typeof globalThis.MessageChannel
  }
  const { port1, port2 } = new MessageChannel()
  try {
    port1.postMessage(value, transfer)
  } catch (e) {
    // node's DOMException comes from node's realm, where `instanceof Error`
    // against the test's realm fails; a worker has one realm, so carry the real
    // wording and name over into this one
    const { message, name, stack } = e as Error
    return Object.assign(new Error(message), { name, stack })
  } finally {
    port1.close()
    port2.close()
  }
  throw new Error('expected the post to fail')
}

function explain(value: unknown, list: Transferable[], method?: string) {
  return explainTransferError(postError(value, list), value, list, method)
}

function detachedArray() {
  const array = new Uint32Array(4)
  array.buffer.transfer()
  return array
}

// The case a module-level buffer produces: the first reply moved it, and the
// next one re-sends it. Still the same object under its view, so the walk
// names the field.
test('names the field of a detached entry, with the per-call advice', () => {
  const starts = new Uint32Array(4)
  const alignmentLengths = detachedArray()
  const value = { starts, instanceData: { alignmentLengths } }

  const { message } = explain(value, [
    starts.buffer,
    alignmentLengths.buffer,
  ]) as Error

  expect(message).toContain(
    'index 1 is detached, at instanceData.alignmentLengths',
  )
  expect(message).toContain('allocate it per call')
})

test('names a detached field the list left out', () => {
  const value = { scores: detachedArray() }

  const { message } = explain(value, []) as Error

  expect(message).toContain('scores carries a detached buffer')
})

// Chrome says an entry duplicates "an earlier ArrayBuffer" without saying
// which, and Firefox only that it "could not be cloned". Both fields share one
// allocation, so both are worth printing.
test('a duplicate names the earlier index and every field sharing the buffer', () => {
  const shared = new Float32Array(8)
  const value = { a: shared.subarray(0, 4), b: shared.subarray(4, 8) }

  const { message } = explain(value, [value.a.buffer, value.b.buffer]) as Error

  expect(message).toContain('index 1 repeats index 0')
  expect(message).toContain('a, b')
  expect(message).not.toContain('allocate it per call')
})

test('names a view listed where its buffer belongs', () => {
  const starts = new Uint32Array(4)

  const { message } = explain({ starts }, [starts]) as Error

  expect(message).toContain('index 0 is a view')
})

// An unserializable payload has nothing to do with the transfer list, and
// appending a report about transfers would send the next reader somewhere
// wrong.
test('leaves a failure the list does not explain alone', () => {
  const value = { fn: () => {}, starts: new Uint32Array(4) }
  const error = postError(value, [value.starts.buffer])

  expect(explainTransferError(error, value, [value.starts.buffer])).toBe(error)
})

// Both of these pin MAX_DEPTH from below, and each was found the same way: too
// short, the walk reports every entry of a long list as "not in the payload",
// which reads as a bug in the transfer list rather than in the walk. At 2 the
// alignments result reported all 86 of its buffers that way; at 3 the variant
// one reported all 109 of its genotype-code arrays, and the test-only check in
// rpcResult threw, taking the fetch behind the matrix and the SVG export.
test('reaches a buffer three containers down, as the alignments result is', () => {
  const starts = new Uint32Array(4)
  const mismatchStarts = detachedArray()
  const value = {
    groups: [{ data: { starts } }, { data: { mismatchStarts } }],
  }

  const { message } = explain(value, [
    starts.buffer,
    mismatchStarts.buffer,
  ]) as Error

  expect(message).toContain('at groups.1.data.mismatchStarts')
})

test('reaches a buffer four containers down, as the variant result is', () => {
  const genotypeCodes = detachedArray()
  const value = {
    perRegionCellData: {
      0: { featureInfo: [{ genotypeCodes }] },
    },
  }

  const { message } = explain(value, [genotypeCodes.buffer]) as Error

  expect(message).toContain(
    'at perRegionCellData.0.featureInfo.0.genotypeCodes',
  )
})

test('terminates on a cyclic payload', () => {
  const starts = detachedArray()
  const value: Record<string, unknown> = { starts }
  value.self = value

  const { message } = explainTransferError(
    new Error('could not be cloned'),
    value,
    [starts.buffer],
  ) as Error

  expect(message).toContain('at starts')
})

test('says when a detached entry is not in the payload', () => {
  const starts = new Uint32Array(4)
  const orphan = detachedArray().buffer

  const { message } = explain({ starts }, [starts.buffer, orphan]) as Error

  expect(message).toContain('index 1 is detached, not in the payload')
})

// The annotation has to survive serializeError, which reads name/message/stack
// off the Error — a plain `new Error(...)` would relabel a DataCloneError as
// "Error" and drop the throw site.
test('keeps the error name and the original stack', () => {
  const starts = detachedArray()
  const error = postError({ starts }, [starts.buffer])

  const annotated = explainTransferError(error, { starts }, [
    starts.buffer,
  ]) as Error

  expect(annotated.name).toBe('DataCloneError')
  expect(annotated.stack).toBe(error.stack)
})

test('passes a non-Error rejection straight through', () => {
  expect(explainTransferError('nope', {}, [])).toBe('nope')
})

// Which method built the list is not on the stack — the post runs in a `.then`
// off the method's promise — and a transfer list is only locatable once you know
// which one it is.
test('names the method that built the list', () => {
  const starts = detachedArray()

  const { message } = explain(
    { starts },
    [starts.buffer],
    'SyntenyGetFeaturesAndPositions',
  ) as Error

  expect(message).toContain(
    'SyntenyGetFeaturesAndPositions: index 0 is detached',
  )
})
