import { positionOrder } from '@jbrowse/alignments-core'

import {
  INTERBASE_HARDCLIP,
  INTERBASE_INSERTION,
  INTERBASE_SOFTCLIP,
} from './types.ts'

import type {
  HardclipData,
  InsertionData,
  SoftclipData,
} from './webglRpcTypes.ts'

interface InterbaseInput {
  readIndex: number
  position: number
  length: number
  sequence?: string
}

// Merges insertions + softclips + hardclips into a single typed-array set
// laid out as (insertions, softclips, hardclips). The renderer slices
// each subrange via `subarray` (no copy). Numeric type codes
// (1/2/3) match shader expectations and the indicator pass.
//
// Each block is emitted in ASCENDING POSITION ORDER — sorted WITHIN itself, not
// across the three. That is the shape `forEachAtPosition` reads, one binary
// search per block, and it is what lets the interbase hover readers keep no side
// index: `interbaseOrder.test.ts` pins it.
//
// Sorting the whole array instead would be simpler to read and would break three
// GPU passes: the block boundaries are a published contract (`numInsertions` /
// `numSoftclips` / `numHardclips`), sliced by `insertion/packGpu.ts`,
// `features/clip/packGpu.ts` and `shared/uploadTypes.ts` so they never re-scan
// `interbaseTypes`. Sorting inside the blocks keeps every one of those slices
// exactly where it was, which is why it beat shipping a separate order array.
export function buildInterbaseArrays(
  insertions: InsertionData[],
  softclips: SoftclipData[],
  hardclips: HardclipData[],
) {
  const totalInterbases =
    insertions.length + softclips.length + hardclips.length

  const interbasePositions = new Uint32Array(totalInterbases)
  // 32 bits because an insertion is not bounded by the read's reference span:
  // an assembly-to-reference BAM (dipcall, `minimap2 -a` on contigs, a pangenome
  // graph path) carries insertions of 100 kb and up, and the length here is what
  // both the on-screen label and the tooltip report. At 16 bits every one of
  // those read "65535". The GPU field is already u32 (packInsertions).
  const interbaseLengths = new Uint32Array(totalInterbases)
  const interbaseTypes = new Uint8Array(totalInterbases)
  const interbaseReadIndices = new Uint32Array(totalInterbases)
  const interbaseSequences: string[] = []

  let idx = 0
  // Walks `items` in ascending position order. The order is computed off a
  // throwaway positions array through the shared counting sort rather than by
  // `items.sort((a, b) => …)`: a per-compare JS callback over a deep pileup's
  // clips measured 38-41x the counting sort on the equivalent mismatch shape
  // (`benches/hoverIndex.bench.ts` header), and these are the same objects.
  function addItems(items: InterbaseInput[], type: number) {
    // Only insertions ship their bases: a clip's string would cost a long read
    // kilobases per entry, and its letters come from the softclip-base arrays.
    // Insertions lead the layout, so the list stops at `numInsertions` and a
    // clip has no entry at all rather than a cloned ''.
    const shipsSequence = type === INTERBASE_INSERTION
    const raw = new Uint32Array(items.length)
    for (let i = 0; i < items.length; i++) {
      raw[i] = items[i]!.position
    }
    const { order } = positionOrder(raw)
    for (let k = 0; k < items.length; k++) {
      const item = items[order[k]!]!
      interbasePositions[idx] = item.position
      interbaseLengths[idx] = item.length
      interbaseTypes[idx] = type
      interbaseReadIndices[idx] = item.readIndex
      if (shipsSequence) {
        interbaseSequences.push(item.sequence ?? '')
      }
      idx++
    }
  }

  addItems(insertions, INTERBASE_INSERTION)
  addItems(softclips, INTERBASE_SOFTCLIP)
  addItems(hardclips, INTERBASE_HARDCLIP)

  return {
    interbasePositions,
    interbaseLengths,
    interbaseTypes,
    interbaseReadIndices,
    interbaseSequences,
    // Counts per type in the canonical layout (ins, then soft, then hard).
    // Lets consumers slice subranges directly without re-scanning types.
    numInsertions: insertions.length,
    numSoftclips: softclips.length,
    numHardclips: hardclips.length,
  }
}
