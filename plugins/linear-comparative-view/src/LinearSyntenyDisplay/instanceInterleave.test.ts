import { createInstanceCache } from '@jbrowse/render-core/instanceCache'

import {
  KIND_BASE,
  KIND_BASE_TILE,
  KIND_CIGAR_I,
  KIND_MARKER,
} from '../LinearSyntenyRPC/syntenyKinds.ts'
import {
  SYNTENY_INSTANCE_CACHE,
  interleaveInstances,
  packClickedOutlineInstances,
} from './instanceInterleave.ts'
import {
  INSTANCE_OFFSET_F32,
  INSTANCE_STRIDE_BYTES,
} from './shaders/syntenyFillStraight.iface.generated.ts'

import type { SyntenyInstanceData } from '../LinearSyntenyRPC/buildSyntenyGeometry.ts'

// Distinct, deterministic values in every lane so a mis-targeted patch (wrong
// stride/offset, or clobbering a neighbour lane) shows up as a byte diff.
function makeData(colors: Uint32Array): SyntenyInstanceData {
  const n = colors.length
  const seq = (base: number) =>
    Float32Array.from({ length: n }, (_, i) => base + i)
  return {
    bp1: seq(1000),
    bp2: seq(2000),
    bp3: seq(3000),
    bp4: seq(4000),
    base0: 0,
    base1: 0,
    colors,
    kinds: Uint8Array.from({ length: n }, (_, i) => i % 7),
    instanceFeatureIdx: Uint32Array.from({ length: n }, (_, i) => i),
    instanceCount: n,
  }
}

describe('SYNTENY_INSTANCE_CACHE', () => {
  // The recolor fast path reuses a packed buffer and rewrites only the color
  // lane. That is correct iff it lands byte-identical to a full re-interleave
  // carrying the new colors over the same geometry — this asserts exactly that,
  // through the cache the renderer builds from these options, so a wrong lane
  // offset in them fails here rather than painting wrong colors.
  test('a recolor equals a full re-interleave with the new colors', () => {
    const cache = createInstanceCache(SYNTENY_INSTANCE_CACHE)
    const data = makeData(
      Uint32Array.from([0x11111111, 0x22222222, 0x33333333]),
    )
    const newColors = Uint32Array.from([0xaabbccdd, 0x01020304, 0xfffefdfc])

    const packed = cache.get(data)
    // Same geometry arrays, new colors: this must patch in place, and the
    // identity check is what says the fast path ran rather than a re-pack
    // trivially satisfying the byte comparison below.
    const patched = cache.get({ ...data, colors: newColors })
    expect(patched).toBe(packed)

    const fullReinterleave = interleaveInstances({ ...data, colors: newColors })
    expect(new Uint8Array(patched)).toEqual(new Uint8Array(fullReinterleave))
  })

  test('new geometry re-packs rather than reusing the buffer', () => {
    const cache = createInstanceCache(SYNTENY_INSTANCE_CACHE)
    const colors = Uint32Array.from([0x11111111, 0x22222222, 0x33333333])
    const first = cache.get(makeData(colors))
    expect(cache.get(makeData(colors))).not.toBe(first)
  })
})

function cullLanes(buf: ArrayBuffer, i: number) {
  const f = new Float32Array(buf, i * INSTANCE_STRIDE_BYTES)
  return [
    f[INSTANCE_OFFSET_F32.cullBp1],
    f[INSTANCE_OFFSET_F32.cullBp2],
    f[INSTANCE_OFFSET_F32.cullBp3],
    f[INSTANCE_OFFSET_F32.cullBp4],
  ]
}

describe('interleaveInstances cull corners', () => {
  // Every instance of a feature is culled on its feature's base, so a tile
  // carries the base's corners, not its own.
  test("an instance carries its feature's base corners", () => {
    const data: SyntenyInstanceData = {
      ...makeData(new Uint32Array(3)),
      instanceFeatureIdx: Uint32Array.from([1, 0, 1]),
      featureCorners: {
        bp1: Float32Array.from([10, 20]),
        bp2: Float32Array.from([11, 21]),
        bp3: Float32Array.from([12, 22]),
        bp4: Float32Array.from([13, 23]),
      },
    }
    const buf = interleaveInstances(data)
    expect([0, 1, 2].map(i => cullLanes(buf, i))).toEqual([
      [20, 21, 22, 23],
      [10, 11, 12, 13],
      [20, 21, 22, 23],
    ])
  })

  // The multi-way stack names no feature base, so each piece is its own.
  test('without feature corners an instance is culled on its own', () => {
    const buf = interleaveInstances(makeData(new Uint32Array(2)))
    expect([0, 1].map(i => cullLanes(buf, i))).toEqual([
      [1000, 2000, 3000, 4000],
      [1001, 2001, 3001, 4001],
    ])
  })
})

describe('packClickedOutlineInstances', () => {
  // One feature spread over a base instance, a CIGAR tile and a marker tick,
  // plus a second feature — the four cases isClickedSilhouette distinguishes.
  function makeKindData(): SyntenyInstanceData {
    const kinds = Uint8Array.from([
      KIND_BASE,
      KIND_CIGAR_I,
      KIND_MARKER,
      KIND_BASE,
    ])
    const featureIdx = Uint32Array.from([0, 0, 0, 1])
    const n = kinds.length
    const seq = (base: number) =>
      Float32Array.from({ length: n }, (_, i) => base + i)
    return {
      bp1: seq(1000),
      bp2: seq(2000),
      bp3: seq(3000),
      bp4: seq(4000),
      base0: 0,
      base1: 0,
      colors: Uint32Array.from({ length: n }, (_, i) => 0x11111111 * (i + 1)),
      kinds,
      instanceFeatureIdx: featureIdx,
      instanceCount: n,
    }
  }

  function recordAt(buf: ArrayBuffer, i: number) {
    return new Uint8Array(
      buf.slice(i * INSTANCE_STRIDE_BYTES, (i + 1) * INSTANCE_STRIDE_BYTES),
    )
  }

  // The whole point of the dedicated buffer: the edge pass must be handed the
  // clicked feature's BASE instance only, not the region. A CIGAR tile would
  // outline every indel and a marker tick is an interior line, so both are the
  // shader's own exclusions (isClickedSilhouette), and a different feature's
  // base is simply not the selection.
  test('keeps only the clicked feature base instance', () => {
    const data = makeKindData()
    const interleaved = interleaveInstances(data)

    // clickedFeatureId is 1-based: featureIdx 0 -> 1.
    const { buf, count } = packClickedOutlineInstances(data, 1, interleaved)

    expect(count).toBe(1)
    // Byte-identical to instance 0's record in the source buffer — the outline
    // and the fill must draw the same polygon from the same numbers.
    expect(recordAt(buf, 0)).toEqual(recordAt(interleaved, 0))
  })

  test('picks the second feature when it is the one clicked', () => {
    const data = makeKindData()
    const interleaved = interleaveInstances(data)

    const { buf, count } = packClickedOutlineInstances(data, 2, interleaved)

    expect(count).toBe(1)
    expect(recordAt(buf, 0)).toEqual(recordAt(interleaved, 3))
  })

  // A clicked feature whose instances all live in another region. The caller
  // skips the draw on count 0 rather than issuing an empty one.
  test('packs nothing when the clicked feature is not in the region', () => {
    const data = makeKindData()

    const { buf, count } = packClickedOutlineInstances(
      data,
      99,
      interleaveInstances(data),
    )

    expect(count).toBe(0)
    expect(buf.byteLength).toBe(0)
  })

  // A feature drawn as match tiles is outlined as one ribbon: its first tile's
  // start edge and its last tile's end edge, whatever is drawn between them.
  test('packs a tiled feature as one record spanning its tiles', () => {
    const kinds = Uint8Array.from([
      KIND_BASE_TILE,
      KIND_CIGAR_I,
      KIND_BASE_TILE,
      KIND_BASE_TILE,
      KIND_BASE,
    ])
    const n = kinds.length
    const seq = (base: number) =>
      Float32Array.from({ length: n }, (_, i) => base + i)
    const data: SyntenyInstanceData = {
      bp1: seq(1000),
      bp2: seq(2000),
      bp3: seq(3000),
      bp4: seq(4000),
      base0: 0,
      base1: 0,
      colors: new Uint32Array(n).fill(0x11111111),
      kinds,
      instanceFeatureIdx: Uint32Array.from([0, 0, 0, 0, 1]),
      instanceCount: n,
      featureCorners: {
        bp1: Float32Array.from([900, 950]),
        bp2: Float32Array.from([2100, 2150]),
        bp3: Float32Array.from([3100, 3150]),
        bp4: Float32Array.from([3900, 3950]),
      },
    }

    const { buf, count } = packClickedOutlineInstances(
      data,
      1,
      interleaveInstances(data),
    )

    expect(count).toBe(1)
    const f = new Float32Array(buf)
    expect([
      f[INSTANCE_OFFSET_F32.bp1],
      f[INSTANCE_OFFSET_F32.bp2],
      f[INSTANCE_OFFSET_F32.bp3],
      f[INSTANCE_OFFSET_F32.bp4],
      f[INSTANCE_OFFSET_F32.featureId],
      f[INSTANCE_OFFSET_F32.kind],
    ]).toEqual([1000, 2003, 3003, 4000, 1, KIND_BASE_TILE])
    expect(cullLanes(buf, 0)).toEqual([900, 2100, 3100, 3900])
  })
})
