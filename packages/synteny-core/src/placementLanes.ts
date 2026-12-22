import { cumBpInEntry } from './bpRegionIndex.ts'

import type { PlacedBlock } from './placeBlockInRegions.ts'

/** Where a worker's alignments draw, one entry per place. */
export interface PlacementLanes {
  /** cumBp corners, `p11` pairing with `p21` and `p12` with `p22` */
  p11: Float64Array
  p12: Float64Array
  p21: Float64Array
  p22: Float64Array
  /**
   * The alignment row each placement draws. Absent where every alignment draws
   * in one place, which is every view showing a contig once, and a placement's
   * index is then its row's.
   */
  placementFeatureIdx?: Uint32Array
}

function grown<T extends Float64Array | Uint32Array>(lane: T, into: T) {
  into.set(lane)
  return into
}

export function createPlacementLanes(featureCount: number) {
  let capacity = featureCount
  let p11 = new Float64Array(capacity)
  let p12 = new Float64Array(capacity)
  let p21 = new Float64Array(capacity)
  let p22 = new Float64Array(capacity)
  let features = new Uint32Array(capacity)
  let n = 0
  let split = false
  return {
    /** One alignment's placements are added in a run, in row order */
    add(
      featureIdx: number,
      strand: number,
      { start, end, mateStart, mateEnd }: PlacedBlock,
      { own, mate }: NonNullable<PlacedBlock['entries']>,
    ) {
      if (n === capacity) {
        capacity *= 2
        p11 = grown(p11, new Float64Array(capacity))
        p12 = grown(p12, new Float64Array(capacity))
        p21 = grown(p21, new Float64Array(capacity))
        p22 = grown(p22, new Float64Array(capacity))
        features = grown(features, new Uint32Array(capacity))
      }
      p11[n] = cumBpInEntry(own, strand === -1 ? end : start)
      p12[n] = cumBpInEntry(own, strand === -1 ? start : end)
      p21[n] = cumBpInEntry(mate, mateStart)
      p22[n] = cumBpInEntry(mate, mateEnd)
      features[n] = featureIdx
      split ||= n > 0 && features[n - 1] === featureIdx
      n++
    },
    finish(): PlacementLanes {
      return {
        p11: p11.subarray(0, n),
        p12: p12.subarray(0, n),
        p21: p21.subarray(0, n),
        p22: p22.subarray(0, n),
        placementFeatureIdx: split ? features.subarray(0, n) : undefined,
      }
    },
  }
}

/** What a geometry build says of the lines or ribbons it emitted, per instance */
export interface InstanceLanes {
  /** the alignment row an instance draws part of */
  instanceFeatureIdx: Uint32Array
  /**
   * The placement it is part of. Absent where every alignment draws in one
   * place, and `instanceFeatureIdx` then says both: read it through
   * `instancePlacements`.
   */
  instancePlacementIdx?: Uint32Array
}

/** Per instance, which run of instances draws one alignment in one pair of
 * displayed regions */
export function instancePlacements(lanes: InstanceLanes) {
  return lanes.instancePlacementIdx ?? lanes.instanceFeatureIdx
}

/** The lanes of a build that walked placements, from each instance's */
export function instanceLanesOf(
  placements: Uint32Array,
  placementFeatureIdx: Uint32Array | undefined,
): InstanceLanes {
  return placementFeatureIdx
    ? {
        instanceFeatureIdx: placements.map(p => placementFeatureIdx[p]!),
        instancePlacementIdx: placements,
      }
    : { instanceFeatureIdx: placements }
}
