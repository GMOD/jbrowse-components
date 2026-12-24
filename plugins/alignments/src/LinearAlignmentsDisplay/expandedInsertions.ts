import { GAP_SKIP } from '../shaders/slang/gap.consts.generated.ts'
import { QUAL_UNAVAILABLE } from '../shaders/slang/mismatch.consts.generated.ts'

import type { PileupDataResult } from '../RenderAlignmentDataRPC/types.ts'
import type { ReadKey } from '@jbrowse/alignments-core'
import type { Region } from '@jbrowse/core/util/types'

type RegionMap = ReadonlyMap<number, PileupDataResult>

/** The longest insertion one region's reads carry at `pos`, 0 for none. */
export function longestInsertionAt(
  data: {
    interbasePositions: Uint32Array
    interbaseLengths: Uint32Array
    numInsertions: number
  },
  pos: number,
) {
  let longest = 0
  for (let i = 0; i < data.numInsertions; i++) {
    if (data.interbasePositions[i] === pos) {
      longest = Math.max(longest, data.interbaseLengths[i]!)
    }
  }
  return longest
}

// `data` with nothing in it: each array empty, each count 0.
function emptied(data: PileupDataResult): PileupDataResult {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(data)) {
    out[key] = ArrayBuffer.isView(value)
      ? new (value.constructor as Uint32ArrayConstructor)(0)
      : value instanceof ArrayBuffer
        ? new ArrayBuffer(0)
        : Array.isArray(value)
          ? []
          : typeof value === 'number'
            ? 0
            : typeof value === 'string'
              ? ''
              : undefined
  }
  return {
    ...(out as unknown as PileupDataResult),
    coverageBinSize: 1,
    coverageStatsBinSize: 1,
    maxY: data.maxY,
  }
}

// `data` without the markers of the insertions at `pos`, which are drawn open.
function withoutMarkersAt(
  data: PileupDataResult,
  pos: number,
): PileupDataResult {
  const { interbasePositions, numInsertions } = data
  const kept = [...interbasePositions.keys()].filter(
    i => i >= numInsertions || interbasePositions[i] !== pos,
  )
  const dropped = interbasePositions.length - kept.length
  const u32 = (a: Uint32Array) => Uint32Array.from(kept, i => a[i]!)
  const u8 = (a: Uint8Array) => Uint8Array.from(kept, i => a[i]!)
  return dropped === 0
    ? data
    : {
        ...data,
        interbasePositions: u32(interbasePositions),
        interbaseLengths: u32(data.interbaseLengths),
        interbaseReadIndices: u32(data.interbaseReadIndices),
        interbaseTypes: u8(data.interbaseTypes),
        interbaseFrequencies: u8(data.interbaseFrequencies),
        interbaseYs: Uint16Array.from(kept, i => data.interbaseYs[i]!),
        interbaseSequences: data.interbaseSequences.filter(
          (_, i) => interbasePositions[i] !== pos,
        ),
        numInsertions: numInsertions - dropped,
      }
}

/**
 * What the pileup draws in an expanded insertion's columns, on the rows the
 * reads hold either side of it: each read's inserted bases from the first
 * column, and a line through the columns a read crossing the position has no
 * base in.
 */
function insertionColumns(
  flanks: PileupDataResult[],
  pos: number,
  columns: number,
): PileupDataResult {
  const seen = new Set<ReadKey>()
  const cells: { x: number; row: number; base: number }[] = []
  const lines: { start: number; row: number }[] = []
  for (const data of flanks) {
    const inserted = new Map<number, number>()
    for (let i = 0; i < data.numInsertions; i++) {
      if (data.interbasePositions[i] === pos) {
        inserted.set(data.interbaseReadIndices[i]!, i)
      }
    }
    for (const [r, key] of data.readKeys.entries()) {
      const at = inserted.get(r)
      const crosses =
        data.readPositions[r * 2]! < pos && data.readPositions[r * 2 + 1]! > pos
      if (seen.has(key) || (at === undefined && !crosses)) {
        continue
      }
      seen.add(key)
      const row = data.readYs[r]!
      const sequence = at === undefined ? '' : data.interbaseSequences[at]!
      const length = at === undefined ? 0 : data.interbaseLengths[at]!
      for (let x = 0; x < Math.min(sequence.length, columns); x++) {
        cells.push({ x, row, base: sequence.charCodeAt(x) & ~0x20 })
      }
      if (length < columns) {
        lines.push({ start: length, row })
      }
    }
  }
  return {
    ...emptied(flanks[0]!),
    mismatchPositions: Uint32Array.from(cells, c => c.x),
    mismatchBases: Uint8Array.from(cells, c => c.base),
    mismatchYs: Uint16Array.from(cells, c => c.row),
    mismatchStrands: new Int8Array(cells.length),
    mismatchReadIndices: new Uint32Array(cells.length),
    mismatchFrequencies: new Uint8Array(cells.length).fill(255),
    mismatchQuals: new Uint8Array(cells.length).fill(QUAL_UNAVAILABLE),
    gapPositions: Uint32Array.from(lines.flatMap(l => [l.start, columns])),
    gapTypes: new Uint8Array(lines.length).fill(GAP_SKIP),
    gapYs: Uint16Array.from(lines, l => l.row),
    gapReadIndices: new Uint32Array(lines.length),
    gapFrequencies: new Uint8Array(lines.length).fill(255),
  }
}

/**
 * Each group's laid-out regions with the view's expanded insertions drawn: a
 * region of inserted bases at each one's displayed region index, and its
 * markers gone from the rest of its contig. The same map where none is open.
 */
export function withExpandedInsertions<M extends RegionMap>(
  byGroup: ReadonlyMap<string, M>,
  displayedRegions: readonly Region[],
): ReadonlyMap<string, RegionMap> {
  const open = [...displayedRegions.entries()].flatMap(([index, r]) =>
    r.insertion ? [{ index, ...r.insertion, columns: r.end - r.start }] : [],
  )
  return open.length === 0
    ? byGroup
    : new Map(
        [...byGroup].map(([key, regions]) => {
          const out = new Map<number, PileupDataResult>(regions)
          for (const { index, refName, pos, columns } of open) {
            const beside = [index - 1, index + 1].flatMap(i => {
              const data = regions.get(i)
              return data ? [data] : []
            })
            if (beside.length > 0) {
              out.set(index, insertionColumns(beside, pos, columns))
            }
            // every region of the contig: a marker is wider than its base, so
            // one past the next gap still reaches in
            for (const [i, data] of out) {
              if (displayedRegions[i]?.refName === refName) {
                out.set(i, withoutMarkersAt(data, pos))
              }
            }
          }
          return [key, out]
        }),
      )
}
