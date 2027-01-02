import type { SyntenyGeometry } from '../LinearSyntenyRPC/buildSyntenyGeometry.ts'

/**
 * The geometry with the instances of the features `under` names moved ahead of
 * the rest, which draws them beneath: paint order is instance order on every
 * backend, in the pick and in an export. Each part keeps its own order.
 */
export function withDrawnUnder(
  data: SyntenyGeometry,
  under: (featureIdx: number) => boolean,
): SyntenyGeometry {
  const { instanceFeatureIdx, instanceCount: n } = data
  const order = new Uint32Array(n)
  let at = 0
  for (const first of [true, false]) {
    for (let i = 0; i < n; i++) {
      if (under(instanceFeatureIdx[i]!) === first) {
        order[at++] = i
      }
    }
  }
  const f32 = (lane: Float32Array) => {
    const out = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      out[i] = lane[order[i]!]!
    }
    return out
  }
  const u32 = (lane: Uint32Array) => {
    const out = new Uint32Array(n)
    for (let i = 0; i < n; i++) {
      out[i] = lane[order[i]!]!
    }
    return out
  }
  const kinds = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    kinds[i] = data.kinds[order[i]!]!
  }
  return {
    ...data,
    bp1: f32(data.bp1),
    bp2: f32(data.bp2),
    bp3: f32(data.bp3),
    bp4: f32(data.bp4),
    kinds,
    instanceFeatureIdx: u32(instanceFeatureIdx),
    ...(data.instancePlacementIdx
      ? { instancePlacementIdx: u32(data.instancePlacementIdx) }
      : {}),
  }
}
