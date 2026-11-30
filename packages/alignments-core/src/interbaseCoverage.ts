/**
 * Compute the interbase histogram's stacked segments and the indicator
 * triangles in a single per-position bucket sweep: the segments as the packed
 * instance buffer `coverageInterbase.slang` and the Canvas2D draw read, the
 * triangles as the positions and type codes render-core's point mark reads.
 *
 * The buffers ARE the representation: there is no parallel-typed-array form of
 * these segments any more. They used to be built as four arrays, copied into
 * the packed buffer, and then both shipped — 29 bytes a segment across the RPC
 * boundary for 16 that anything read, and two spellings of the same record for
 * a reader to pick the wrong one of. `interbaseSegments.ts` is the decode side,
 * used by the hit test and by tests.
 */
import { passesFloor } from '@jbrowse/core/util/fieldPredicate'

import { interbaseDepthAt } from './coverageDownsampling.ts'
import { DEFAULT_INTERBASE_INDICATOR_RULE } from './coverageInterbaseConfigSchema.ts'
import {
  INSTANCE_OFFSET_F32 as SEGMENT_F32,
  INSTANCE_OFFSET_U32 as SEGMENT_U32,
  INSTANCE_STRIDE_BYTES as SEGMENT_STRIDE_BYTES,
  INSTANCE_STRIDE_WORDS as SEGMENT_STRIDE,
} from './interbaseHistogramLayout.generated.ts'

import type { InterbaseIndicatorRule } from './coverageInterbaseConfigSchema.ts'

export interface InsertionEntry {
  position: number
  length: number
  sequence?: string
}

export interface ClipEntry {
  position: number
  length: number
}

interface InterbaseBucket {
  insertion: number
  softclip: number
  hardclip: number
  // Filled by the count pass below, read by the fill pass: 0 = not significant,
  // else the dominant type code. Kept on the bucket because classifying costs a
  // coverage-depth lookup per position and both passes need the answer.
  indicatorType: number
}

type InterbaseField = 'insertion' | 'softclip' | 'hardclip'

function bumpInterbase(
  map: Map<number, InterbaseBucket>,
  entries: { position: number }[],
  field: InterbaseField,
) {
  for (const { position } of entries) {
    let bucket = map.get(position)
    if (!bucket) {
      bucket = { insertion: 0, softclip: 0, hardclip: 0, indicatorType: 0 }
      map.set(position, bucket)
    }
    bucket[field]++
  }
}

// 0 = not a significant indicator; otherwise the dominant type code
// (1=insertion 2=softclip 3=hardclip). An indicator is emitted only where local
// depth is deep enough and the interbase events are enough reads and exceed a
// fraction of it.
function indicatorTypeFor(
  entry: InterbaseBucket,
  position: number,
  coverageDepths: Float32Array,
  coverageStartPos: number,
  rule: InterbaseIndicatorRule,
) {
  const total = entry.insertion + entry.softclip + entry.hardclip
  const localDepth = interbaseDepthAt(
    coverageDepths,
    coverageStartPos,
    position,
  )
  let dominantType = 0
  if (
    passesFloor(localDepth, rule.depth) &&
    passesFloor(total, rule.count) &&
    passesFloor(total / localDepth, rule.fraction)
  ) {
    dominantType = 1
    let dominantCount = entry.insertion
    if (entry.softclip > dominantCount) {
      dominantType = 2
      dominantCount = entry.softclip
    }
    if (entry.hardclip > dominantCount) {
      dominantType = 3
    }
  }
  return dominantType
}

function emptyResult() {
  return {
    interbasePackedBuffer: new ArrayBuffer(0),
    indicatorPositions: new Uint32Array(0),
    indicatorTypes: new Float32Array(0),
    maxCount: 0,
    segmentCount: 0,
    indicatorCount: 0,
  }
}

export function computeInterbaseCoverage(
  insertions: InsertionEntry[],
  softclips: ClipEntry[],
  hardclips: ClipEntry[],
  coverage: { depths: Float32Array; maxDepth: number; startPos: number },
  indicatorRule: InterbaseIndicatorRule = DEFAULT_INTERBASE_INDICATOR_RULE,
) {
  const {
    depths: coverageDepths,
    maxDepth,
    startPos: coverageStartPos,
  } = coverage
  const interbaseByPosition = new Map<number, InterbaseBucket>()
  bumpInterbase(interbaseByPosition, insertions, 'insertion')
  bumpInterbase(interbaseByPosition, softclips, 'softclip')
  bumpInterbase(interbaseByPosition, hardclips, 'hardclip')

  if (interbaseByPosition.size === 0) {
    return emptyResult()
  }

  const scale = Math.max(maxDepth, 1)

  // Ascending genomic order, which the Map's own iteration (first-bump order,
  // i.e. read order) is not. Two readers want it: the hit test binary-searches
  // these positions on every mousemove instead of scanning them twice, and the
  // draw walks the buffer in screen order. It also makes the output a function
  // of the data rather than of the order reads happened to arrive in.
  const orderedPositions = new Uint32Array(interbaseByPosition.keys()).sort()

  // Count pass: one stacked segment per non-empty type per position, plus the
  // significant-indicator count, so the buffers are sized exactly and filled by
  // index. The indicator classification is banked on the bucket rather than
  // recomputed in the fill pass: it is a coverage-depth lookup per interbase
  // position, and running it twice made this the only quantity in the function
  // derived twice.
  let segmentCount = 0
  let indicatorCount = 0
  for (let i = 0; i < orderedPositions.length; i++) {
    const position = orderedPositions[i]!
    const entry = interbaseByPosition.get(position)!
    if (entry.insertion > 0) {
      segmentCount++
    }
    if (entry.softclip > 0) {
      segmentCount++
    }
    if (entry.hardclip > 0) {
      segmentCount++
    }
    entry.indicatorType = indicatorTypeFor(
      entry,
      position,
      coverageDepths,
      coverageStartPos,
      indicatorRule,
    )
    if (entry.indicatorType !== 0) {
      indicatorCount++
    }
  }

  const interbasePackedBuffer = new ArrayBuffer(
    segmentCount * SEGMENT_STRIDE_BYTES,
  )
  const segU32 = new Uint32Array(interbasePackedBuffer)
  const segF32 = new Float32Array(interbasePackedBuffer)
  const indicatorPositions = new Uint32Array(indicatorCount)
  const indicatorTypes = new Float32Array(indicatorCount)

  let s = 0
  let ind = 0
  for (let i = 0; i < orderedPositions.length; i++) {
    const position = orderedPositions[i]!
    const entry = interbaseByPosition.get(position)!
    // colorType 1=insertion 2=softclip 3=hardclip, stacked by accumulating
    // yOffset. Unrolled to avoid a per-position array allocation. A position's
    // segments are written consecutively, which the hit test's stack walk
    // relies on to be O(3) rather than O(segments).
    //
    // Indices are inline against the generated per-view offset maps, NOT the
    // generated `setInstance<Field>` accessors: those measured 0.46x on this
    // loop's shape (`benches/instanceAccessors.bench.ts`, control 1.02). The
    // cost is the call, not the arithmetic — an accessor taking a hoisted word
    // offset measured no better. The maps still bind each field to a view, so
    // `segF32[o + SEGMENT_U32.position]` is the residual mistake available
    // here, and it is one line from the buffer it writes.
    let yOffset = 0
    if (entry.insertion > 0) {
      const height = entry.insertion / scale
      const o = s++ * SEGMENT_STRIDE
      segU32[o + SEGMENT_U32.position] = position
      segF32[o + SEGMENT_F32.yOffset] = yOffset
      segF32[o + SEGMENT_F32.segHeight] = height
      segF32[o + SEGMENT_F32.colorType] = 1
      yOffset += height
    }
    if (entry.softclip > 0) {
      const height = entry.softclip / scale
      const o = s++ * SEGMENT_STRIDE
      segU32[o + SEGMENT_U32.position] = position
      segF32[o + SEGMENT_F32.yOffset] = yOffset
      segF32[o + SEGMENT_F32.segHeight] = height
      segF32[o + SEGMENT_F32.colorType] = 2
      yOffset += height
    }
    if (entry.hardclip > 0) {
      const o = s++ * SEGMENT_STRIDE
      segU32[o + SEGMENT_U32.position] = position
      segF32[o + SEGMENT_F32.yOffset] = yOffset
      segF32[o + SEGMENT_F32.segHeight] = entry.hardclip / scale
      segF32[o + SEGMENT_F32.colorType] = 3
    }
    if (entry.indicatorType !== 0) {
      indicatorPositions[ind] = position
      indicatorTypes[ind++] = entry.indicatorType
    }
  }

  return {
    interbasePackedBuffer,
    indicatorPositions,
    indicatorTypes,
    maxCount: scale,
    segmentCount,
    indicatorCount,
  }
}

/**
 * The zero-event result, for the paths that skip the coverage band entirely.
 *
 * Allocated fresh per call rather than shared: the worker transfers these
 * buffers, which detaches them, so a module-level singleton would throw
 * DataCloneError on the second RPC reply.
 */
export function emptyInterbaseCoverage() {
  return emptyResult()
}
