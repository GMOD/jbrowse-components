import { transferableBuffers } from './rpc.ts'

test('lists each field buffer once and skips what cannot transfer', () => {
  const shared = new Uint32Array(4)
  const raw = new ArrayBuffer(8)
  const nested = new Float32Array(2)
  const buffers = transferableBuffers([
    { a: shared, b: shared.subarray(1), raw, name: 'x', n: 3 },
    { nested, sab: new Uint8Array(new SharedArrayBuffer(4)) },
  ])
  expect(buffers).toEqual([shared.buffer, raw, nested.buffer])
  expect(buffers.map(b => b === shared.buffer)).toEqual([true, false, false])
})

// wiggle's min and max alias its scores where no feature is a summary, across
// holders as well as within one, and postMessage rejects a repeated buffer
test('dedupes a buffer two holders share', () => {
  const scores = new Float32Array(2)
  const buffers = transferableBuffers([
    { featureScores: scores, featureMinScores: scores },
    { featureMaxScores: scores },
  ])
  expect(buffers).toEqual([scores.buffer])
})

// `Object.entries` is blank on both, which is how a matrix keyed by sample name
// once read as an empty payload
test('takes a Map or Set holder by its values', () => {
  const row = new Float32Array(2)
  const member = new Uint8Array(2)
  expect(
    transferableBuffers([new Map([['HG002', row]]), new Set([member])]),
  ).toEqual([row.buffer, member.buffer])
})

test('skips an undefined holder', () => {
  const instances = new Float32Array(2)
  expect(transferableBuffers([{ instances }, undefined])).toEqual([
    instances.buffer,
  ])
})

// One level only: a nested group is the caller's to name, and an array is
// plain data (a featureIds array of half a million strings) walking which
// would cost a reply tens of milliseconds
test('does not descend into an array or a nested object', () => {
  const inArray = new Uint32Array(2)
  const inGroup = new Uint32Array(2)
  expect(
    transferableBuffers([{ list: [inArray], group: { inGroup } }]),
  ).toEqual([])
})

// containerEntries reads own fields only, and so does this: a buffer on a
// prototype is shared by every instance, so moving it would break the next
test('skips an inherited field', () => {
  const holder = Object.create({ cached: new Uint8Array(4) }) as object
  expect(transferableBuffers([holder])).toEqual([])
})
