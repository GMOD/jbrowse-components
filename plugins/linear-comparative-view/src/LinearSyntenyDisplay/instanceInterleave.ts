import { createInstanceCache } from '@jbrowse/render-core/instanceCache'

import {
  INSTANCE_OFFSET_F32,
  INSTANCE_OFFSET_U32,
  INSTANCE_STRIDE_BYTES,
  INSTANCE_STRIDE_WORDS,
} from './shaders/syntenyFillStraight.iface.generated.ts'
import {
  isCigarKind,
  isMarkerKind,
  isTileKind,
} from './shaders/syntenyTypes.js.generated.ts'

import type { SyntenyInstanceData } from '../LinearSyntenyRPC/buildSyntenyGeometry.ts'
import type { InstanceCacheOpts } from '@jbrowse/render-core/instanceCache'

// A raw loop, and deliberately neither generated packer.
//
// `packInstances` is out because this layout's `featureId` is
// `instanceFeatureIdx[i] + 1`, so feeding it would mean materializing a whole
// extra n-length array. The generated `InstanceWriter` fits the signature and
// was tried here — it is **1.5x to 2.3x slower on this loop**
// (`benches/instanceWriter.bench.ts`, which carries the control arm that says
// so). The writer costs a
// method call, a growth branch that never fires and a `this.count` round trip
// per instance, and this loop has nothing to set against that: it knows `n` up
// front, writes every instance, and hoists both views out of the loop, so it
// uses neither the growth nor the right-sizing the writer exists for.
//
// The writer is the right tool where an append is already happening — maf's
// merged runs, multi-row's filtered features, where it is ~10% FASTER than the
// closure-mutated counter it replaced. It is the wrong tool for a plain indexed
// loop over a known count. Don't re-unify these.
//
// Only the loop is local: the offsets and stride still come from the shader's
// generated interface, so the layout itself cannot drift.
export function interleaveInstances(data: SyntenyInstanceData) {
  const {
    bp1,
    bp2,
    bp3,
    bp4,
    colors,
    kinds,
    instanceFeatureIdx,
    instanceCount: n,
    featureCorners,
  } = data
  const cull = featureCorners ?? data
  const buf = new ArrayBuffer(n * INSTANCE_STRIDE_BYTES)
  const f = new Float32Array(buf)
  const u32 = new Uint32Array(buf)

  for (let i = 0; i < n; i++) {
    const off = i * INSTANCE_STRIDE_WORDS
    f[off + INSTANCE_OFFSET_F32.bp1] = bp1[i]!
    f[off + INSTANCE_OFFSET_F32.bp2] = bp2[i]!
    f[off + INSTANCE_OFFSET_F32.bp3] = bp3[i]!
    f[off + INSTANCE_OFFSET_F32.bp4] = bp4[i]!
    u32[off + INSTANCE_OFFSET_U32.color] = colors[i]!
    // featureId goes through the Float32 view (shader reads it as a float
    // attribute + compares to the float hovered/clickedFeatureId uniforms), so
    // it's exact only to 2^24 ~= 16.7M features. Past that, adjacent ids
    // collide and hover/click highlights the wrong feature (visual only).
    // Genome-size-independent; likeliest to surface on dense all-vs-all PAF.
    // Fix = make featureId a uint attribute+uniform. See
    // agent-docs/ideas/waiting-on-someone-else/synteny-hover-picks-the-wrong-feature-past-16-7m-instances.md
    f[off + INSTANCE_OFFSET_F32.featureId] = instanceFeatureIdx[i]! + 1
    f[off + INSTANCE_OFFSET_F32.kind] = kinds[i]!
    const c = featureCorners ? instanceFeatureIdx[i]! : i
    f[off + INSTANCE_OFFSET_F32.cullBp1] = cull.bp1[c]!
    f[off + INSTANCE_OFFSET_F32.cullBp2] = cull.bp2[c]!
    f[off + INSTANCE_OFFSET_F32.cullBp3] = cull.bp3[c]!
    f[off + INSTANCE_OFFSET_F32.cullBp4] = cull.bp4[c]!
  }
  return buf
}

// How the renderer caches the buffer above and recolors it: an `encoding.color`
// or `encoding.opacity` field change produces new `colors` over unchanged geometry, so
// patching the single 4-byte color field per instance skips re-packing the
// other lanes. The GPU re-upload still happens (the HAL has no
// partial-buffer update), but the dominant CPU interleave is avoided.
//
// Declared beside `interleaveInstances` because the offsets are the ones it
// writes; a patch landing in a different lane than the pack is the one way this
// goes wrong, and reading both off the same generated constants is what stops
// it. `bp1` is the geometry token because a refetch replaces every coordinate
// array atomically — a color array would never invalidate.
export const SYNTENY_INSTANCE_CACHE: InstanceCacheOpts<SyntenyInstanceData> = {
  geomToken: d => d.bp1,
  colors: d => d.colors,
  interleave: interleaveInstances,
  strideWords: INSTANCE_STRIDE_WORDS,
  colorOffsetWords: INSTANCE_OFFSET_U32.color,
}

// Module-level, and the token keying is what makes that safe: the mark list is
// module-level too, so a cache keyed by track would be one map shared by every
// band on the page — while two tracks never hold one `bp1`. The outline pack
// reads the same entry the fill filled, so a selection costs no interleave.
export const syntenyInstanceCache = createInstanceCache(SYNTENY_INSTANCE_CACHE)

// The instances the clicked-outline (edge) pass would actually paint, copied out
// of an already-interleaved region buffer into a buffer of their own.
//
// The edge pass used to be drawn against the fill pass's buffer, which meant
// every instance in the region ran the vertex shader and all but the clicked
// one early-outed to a degenerate vertex: on a 500k-instance whole-genome view,
// 3M wasted vertex invocations per frame in straight mode and 24M in curve mode
// (48 verts/instance), for one outline, for as long as the selection is live.
// A base feature is one instance per region, so this makes the pass ~1.
//
// A feature drawn as match tiles (`KIND_BASE_TILE`, see `cigarSegmentKind`) is
// outlined once, as the hull `clickedTileHull` spans: its first tile's record
// with the end edge of its last. Stroking each tile's own side edges put two
// hairlines on every drawn indel, hundreds across a divergent alignment.
//
// The predicate is `isClickedSilhouette` in syntenyTypes.slang — the kind tests
// here are that shader's own, generated (adr-051), so this is not a second
// copy. The shader keeps evaluating it too, which is what makes this narrowing
// safe: it can only ever remove instances the GPU would have discarded anyway.
// A DELIBERATE divergence, in one direction only: the shader compares
// featureIds as Float32 (`abs(diff) < 0.5`), which aliases neighbours past 2^24
// features (see interleaveInstances), while the integer compare here cannot.
export function packClickedOutlineInstances(
  data: SyntenyInstanceData,
  clickedFeatureId: number,
  interleaved: ArrayBuffer,
) {
  const { instanceFeatureIdx, kinds, instanceCount } = data
  const matches: number[] = []
  for (let i = 0; i < instanceCount; i++) {
    const kind = kinds[i]!
    if (
      instanceFeatureIdx[i]! + 1 === clickedFeatureId &&
      !isCigarKind(kind) &&
      !isMarkerKind(kind) &&
      !isTileKind(kind)
    ) {
      matches.push(i)
    }
  }
  const hull = clickedTileHull(data, clickedFeatureId)
  const count = matches.length + (hull ? 1 : 0)
  const buf = new ArrayBuffer(count * INSTANCE_STRIDE_BYTES)
  const dst = new Uint8Array(buf)
  const src = new Uint8Array(interleaved)
  const copy = (from: number, to: number) => {
    const off = from * INSTANCE_STRIDE_BYTES
    dst.set(
      src.subarray(off, off + INSTANCE_STRIDE_BYTES),
      to * INSTANCE_STRIDE_BYTES,
    )
  }
  for (let m = 0; m < matches.length; m++) {
    copy(matches[m]!, m)
  }
  if (hull) {
    copy(hull.first, matches.length)
    const f = new Float32Array(buf)
    const off = matches.length * INSTANCE_STRIDE_WORDS
    f[off + INSTANCE_OFFSET_F32.bp2] = data.bp2[hull.last]!
    f[off + INSTANCE_OFFSET_F32.bp3] = data.bp3[hull.last]!
  }
  return { buf, count }
}

// The first and last match tile of the clicked feature, whose start and end
// edges are its outline, or undefined where it is not drawn as tiles.
export function clickedTileHull(
  data: SyntenyInstanceData,
  clickedFeatureId: number,
) {
  const { instanceFeatureIdx, kinds, instanceCount } = data
  let first = -1
  let last = -1
  for (let i = 0; i < instanceCount; i++) {
    if (
      instanceFeatureIdx[i]! + 1 === clickedFeatureId &&
      isTileKind(kinds[i]!)
    ) {
      first = first < 0 ? i : first
      last = i
    }
  }
  return first < 0 ? undefined : { first, last }
}
