import type { RawFeatureArrays } from '../util.ts'
import type { BigWig, BigWigHeaderWithRefNames } from '@gmod/bbi'
import type { openLocation } from '@jbrowse/core/util/io'

// Two, because under the second tier's floor the raw section already holds
// about a row a pixel on the files ADR-129 measures, and a third tier's bins
// would not halve the rows there, so binning would only cost a refetch.
const SYNTHETIC_TIER_COUNT = 2

const MIN_SYNTHETIC_BIN_BP = 2

const CIR_TREE_MAGIC = 0x2468ace0
const CIR_TREE_HEADER_BYTES = 48
const CIR_NODE_HEADER_BYTES = 4
const CIR_LEAF_ITEM_BYTES = 32
const CIR_INNER_ITEM_BYTES = 24

// The range cache grows a shorter request to 64 KiB, so scattered small reads
// cost 64 KiB each. Half of that holds the root and its first three children,
// and stays inside the request bbi's own read of this index makes.
const SAMPLE_INDEX_BYTES = 32 * 1024
const SAMPLE_DATA_BYTES = 64 * 1024
const SAMPLE_MIN_RECORDS = 64

/**
 * The bins a file's synthetic tiers can hold, finest first, before
 * `sampledReductionLevels` weighs them against the data. Powers of two a
 * factor of 4 apart like bbi's own levels, the coarsest the smallest at or
 * above a quarter of the first level: under `tierSpanRange` a bin of `b` then
 * serves `[b/2, next/2)`, so with the next one kept a synthetic tier holds at
 * most two features a pixel, as a real one does. None under `MIN_SYNTHETIC_BIN_BP`, and none for a
 * file with no zoom levels.
 */
export function syntheticCandidateLevels(reductionLevels: readonly number[]) {
  const levels: number[] = []
  if (reductionLevels.length === 0) {
    return levels
  }
  let bin = 2 ** Math.ceil(Math.log2(Math.min(...reductionLevels) / 4))
  for (
    let i = 0;
    i < SYNTHETIC_TIER_COUNT && bin >= MIN_SYNTHETIC_BIN_BP;
    i++
  ) {
    levels.unshift(bin)
    bin /= 4
  }
  return levels
}

interface SampleSource {
  bigwig: Pick<BigWig, 'getFeaturesAsArraysMulti'>
  filehandle: Pick<ReturnType<typeof openLocation>, 'read'>
  header: Pick<BigWigHeaderWithRefNames, 'unzoomedIndexOffset' | 'refsByNumber'>
  fileLevels: readonly number[]
  firstLevel: number
}

interface IndexItem {
  refId: number
  start: number
  end: number
  /** where the child node, or a leaf's data block, starts in the file */
  offset: number
  /** the data block's length; 0 on an inner node, whose items state none */
  bytes: number
}

interface IndexNode {
  isLeaf: boolean
  items: IndexItem[]
}

function dataViewOf(bytes: Uint8Array) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
}

// The raw index's node at `at`, or undefined where `bytes` doesn't hold it whole
function indexNode(bytes: Uint8Array, at: number): IndexNode | undefined {
  const itemsAt = at + CIR_NODE_HEADER_BYTES
  if (at < 0 || itemsAt > bytes.byteLength) {
    return undefined
  }
  const view = dataViewOf(bytes)
  const isLeaf = view.getUint8(at) === 1
  const count = view.getUint16(at + 2, true)
  const itemBytes = isLeaf ? CIR_LEAF_ITEM_BYTES : CIR_INNER_ITEM_BYTES
  if (itemsAt + count * itemBytes > bytes.byteLength) {
    return undefined
  }
  const uint64 = (p: number) =>
    view.getUint32(p, true) + view.getUint32(p + 4, true) * 2 ** 32
  return {
    isLeaf,
    items: Array.from({ length: count }, (_, i) => {
      const p = itemsAt + i * itemBytes
      return {
        refId: view.getUint32(p, true),
        start: view.getUint32(p + 4, true),
        end: view.getUint32(p + 12, true),
        offset: uint64(p + 16),
        bytes: isLeaf ? uint64(p + 24) : 0,
      }
    }),
  }
}

// Several nodes of one level as one node
function pooled(nodes: readonly IndexNode[]): IndexNode | undefined {
  const first = nodes[0]
  return (
    first && {
      isLeaf: first.isLeaf,
      items: nodes.flatMap(node => node.items),
    }
  )
}

// The data blocks the index's first bytes list, or one leaf's where those bytes
// hold no leaf. Writers put a level's nodes in a row after the level above, so
// on most files the first leaves come with the root and cost no request.
//
// Every node held counts, and of two children the first is read: a writer fills
// a level's nodes in order, so the last holds what is left over, which can be a
// few records of a trailing scaffold.
async function sampleBlocks(
  { filehandle, header }: SampleSource,
  opts: { signal?: AbortSignal },
) {
  const indexStart = header.unzoomedIndexOffset
  const head = await filehandle.read(SAMPLE_INDEX_BYTES, indexStart, opts)
  if (
    head.byteLength < CIR_TREE_HEADER_BYTES ||
    dataViewOf(head).getUint32(0, true) !== CIR_TREE_MAGIC
  ) {
    return []
  }
  const nodeBytes =
    CIR_NODE_HEADER_BYTES +
    dataViewOf(head).getUint32(4, true) * CIR_LEAF_ITEM_BYTES
  const readNode = async (offset: number) =>
    indexNode(await filehandle.read(nodeBytes, offset, opts), 0)

  let node =
    indexNode(head, CIR_TREE_HEADER_BYTES) ??
    (await readNode(indexStart + CIR_TREE_HEADER_BYTES))
  while (node && !node.isLeaf) {
    const held = node.items.flatMap(
      item => indexNode(head, item.offset - indexStart) ?? [],
    )
    const child = node.items[(node.items.length - 1) >> 1]
    node = pooled(held) ?? (child && (await readNode(child.offset)))
  }
  return node?.items ?? []
}

// Blocks in a row around the middle one, as many as one request holds, which on
// a file with under 64 KiB of raw data is all of them
function middleRun(blocks: readonly IndexItem[]) {
  let first = blocks.length >> 1
  let end = first
  let bytes = 0
  const fits = (block: IndexItem | undefined) =>
    block !== undefined &&
    (first === end || bytes + block.bytes <= SAMPLE_DATA_BYTES)
  while (fits(blocks[end])) {
    bytes += blocks[end]!.bytes
    end++
  }
  while (fits(blocks[first - 1])) {
    first--
    bytes += blocks[first]!.bytes
  }
  return blocks.slice(first, end)
}

// The region each ref's blocks cover. A block holds one ref's records, so a
// file of small scaffolds takes many of them to make a sample.
function regionsOf(
  blocks: readonly IndexItem[],
  refsByNumber: SampleSource['header']['refsByNumber'],
) {
  const regions = new Map<
    number,
    { refName: string; start: number; end: number }
  >()
  for (const { refId, start, end } of blocks) {
    const region = regions.get(refId)
    const ref = refsByNumber[refId]
    if (region) {
      region.end = Math.max(region.end, end)
    } else if (ref) {
      regions.set(refId, { refName: ref.name, start, end })
    }
  }
  return [...regions.values()]
}

/**
 * The bin widths the adapter serves between the raw section and a file's first
 * zoom level, finest first: the candidates that at least halve the rows of a
 * sample of the raw section. A binned row is wider than a raw one, so a bin
 * that saves fewer is dropped and its zooms read raw records.
 *
 * The sample is one run of data blocks at a place fixed by the file, so a pan
 * or a refetch cannot flip a locus between bins and raw. Its records are
 * binned rather than their spans averaged, since one record spanning a
 * centromere outweighs thousands of short ones in a mean and is still one row.
 *
 * Under `SAMPLE_MIN_RECORDS` keeps no bin: data that sparse ships few raw rows
 * at any zoom a synthetic tier would serve.
 */
export async function sampledReductionLevels(
  source: SampleSource,
  { signal }: { signal?: AbortSignal } = {},
) {
  const { bigwig, header, fileLevels, firstLevel } = source
  const regions = regionsOf(
    middleRun(await sampleBlocks(source, { signal })),
    header.refsByNumber,
  )
  if (regions.length === 0) {
    return []
  }
  const { starts, ends, scores, regionOffsets } =
    await bigwig.getFeaturesAsArraysMulti(regions, {
      signal,
      basesPerSpan: firstLevel / 4,
    })
  if (starts.length < SAMPLE_MIN_RECORDS) {
    return []
  }
  // A region that starts and ends mid-bin touches one bin more than its bases
  // fill, which would drop a bin of exactly two records
  const extraBins = (start: number, end: number, binBp: number) =>
    Math.ceil(end / binBp) -
    Math.floor(start / binBp) -
    Math.ceil((end - start) / binBp)
  const binnedRows = (binBp: number) =>
    regions.reduce(
      (rows, { start, end }, i) =>
        rows -
        extraBins(start, end, binBp) +
        binRawRegion(
          starts,
          ends,
          scores,
          regionOffsets[i]!,
          regionOffsets[i + 1]!,
          start,
          end,
          binBp,
        ).count,
      0,
    )
  return syntheticCandidateLevels(fileLevels).filter(
    binBp => binnedRows(binBp) <= Math.ceil(starts.length / 2),
  )
}

/**
 * The bin a fetch aggregates raw records into: the picked level's reduction
 * (`2 * lo` off `tierSpanRange`), when that level is synthetic.
 */
export function syntheticBinBp(tierLo: number, firstLevel: number) {
  const reduction = tierLo * 2
  return reduction > 0 && reduction < firstLevel ? reduction : undefined
}

/**
 * The fetch extent whose records decide every bin `[start, end)` touches, so
 * an edge bin's value doesn't depend on where the region happens to start.
 */
export function binAlignedExtent(start: number, end: number, binBp: number) {
  return {
    start: Math.max(0, Math.floor(start / binBp) * binBp),
    end: Math.ceil(end / binBp) * binBp,
  }
}

// bbi's Int32 positions wrap past 2^31, so rows leave this file unsigned
export function unsigned({ buffer, byteOffset, length }: Int32Array) {
  return new Uint32Array(buffer, byteOffset, length)
}

/** Rows `[lo, hi)` of bbi's packed arrays, copy-free. */
export function sliceRows(
  rows: {
    starts: Int32Array
    ends: Int32Array
    scores: Float32Array
    minScores?: Float32Array
    maxScores?: Float32Array
  },
  lo: number,
  hi: number,
): RawFeatureArrays {
  return {
    starts: unsigned(rows.starts.subarray(lo, hi)),
    ends: unsigned(rows.ends.subarray(lo, hi)),
    scores: rows.scores.subarray(lo, hi),
    summary:
      rows.minScores && rows.maxScores
        ? {
            minScores: rows.minScores.subarray(lo, hi),
            maxScores: rows.maxScores.subarray(lo, hi),
          }
        : undefined,
    count: hi - lo,
  }
}

/**
 * Raw records `[lo, hi)`, fetched over `binAlignedExtent(regionStart,
 * regionEnd, binBp)`, as bbi-style summary rows over absolute `binBp` bins.
 *
 * A bin's score is the mean over the bases its records cover, each record
 * weighted by the bases it overlaps the bin with, so a record crossing a
 * boundary counts in both bins and sparse data isn't diluted by empty bases;
 * min and max are over those records. A row spans the bases its bin covers,
 * not the whole bin, so a bin holding one record reproduces that record, and a
 * bin with no data (or only NaN) emits nothing. Adjacent rows with identical
 * mean, min and max merge, which keeps a long record one row. A row whose
 * bases all fall outside the region is dropped: an edge bin's data can sit
 * wholly in the bin-aligned margin.
 *
 * Whether a zoom bins at all is the file's call (`sampledReductionLevels`),
 * never the region's, so a base reads the same value at a zoom however it is
 * fetched. A merged row's bounds do follow the fetch: the extent's edge cuts a
 * run of identical bins, since the bins past it aren't known.
 *
 * bbi's Int32 positions wrap past 2^31, so they are read unsigned here.
 */
export function binRawRegion(
  starts: Int32Array | Uint32Array,
  ends: Int32Array | Uint32Array,
  scores: Float32Array,
  lo: number,
  hi: number,
  regionStart: number,
  regionEnd: number,
  binBp: number,
): RawFeatureArrays {
  const { start: extentStart, end: extentEnd } = binAlignedExtent(
    regionStart,
    regionEnd,
    binBp,
  )
  // A record adds at most three rows: its start bin, a run of whole bins, and
  // the bin its tail shares with the next record. Each row also covers bins no
  // other row does, so neither bound can be passed.
  const capacity = Math.min(3 * (hi - lo), (extentEnd - extentStart) / binBp)
  const positions = new Uint32Array(capacity * 2)
  const values = new Float32Array(capacity * 3)
  const outStarts = positions.subarray(0, capacity)
  const outEnds = positions.subarray(capacity)
  const outMeans = values.subarray(0, capacity)
  const outMins = values.subarray(capacity, capacity * 2)
  const outMaxs = values.subarray(capacity * 2)

  function emit(
    n: number,
    s: number,
    e: number,
    sum: number,
    covered: number,
    min: number,
    max: number,
  ) {
    const avg = sum / covered
    const mean = Math.fround(
      min === max ? min : avg < min ? min : avg > max ? max : avg,
    )
    const last = n - 1
    if (
      last >= 0 &&
      outEnds[last] === s &&
      outMeans[last] === mean &&
      outMins[last] === min &&
      outMaxs[last] === max
    ) {
      outEnds[last] = e
      return n
    }
    if (s >= regionEnd) {
      return n
    }
    if (last >= 0 && outEnds[last]! <= regionStart) {
      n = last
    }
    outStarts[n] = s
    outEnds[n] = e
    outMeans[n] = mean
    outMins[n] = min
    outMaxs[n] = max
    return n + 1
  }

  let n = 0
  let windowEnd = -1
  let sum = 0
  let covered = 0
  let min = 0
  let max = 0
  let coveredStart = 0
  let coveredEnd = 0
  for (let i = lo; i < hi; i++) {
    const score = scores[i]!
    if (score !== score) {
      continue
    }
    const recordStart = starts[i]! >>> 0
    const recordEnd = ends[i]! >>> 0
    let s = recordStart > extentStart ? recordStart : extentStart
    const e = recordEnd < extentEnd ? recordEnd : extentEnd
    while (s < e) {
      if (s >= windowEnd) {
        if (windowEnd >= 0) {
          n = emit(n, coveredStart, coveredEnd, sum, covered, min, max)
        }
        const bin = s - (s % binBp)
        windowEnd =
          s === bin && e - bin >= binBp ? e - ((e - bin) % binBp) : bin + binBp
        sum = 0
        covered = 0
        min = score
        max = score
        coveredStart = s
      }
      const segmentEnd = e < windowEnd ? e : windowEnd
      const bases = segmentEnd - s
      sum += score * bases
      covered += bases
      if (score < min) {
        min = score
      } else if (score > max) {
        max = score
      }
      coveredEnd = segmentEnd
      s = segmentEnd
    }
  }
  if (windowEnd >= 0) {
    n = emit(n, coveredStart, coveredEnd, sum, covered, min, max)
  }
  if (n > 0 && outEnds[n - 1]! <= regionStart) {
    n--
  }

  return {
    starts: outStarts.subarray(0, n),
    ends: outEnds.subarray(0, n),
    scores: outMeans.subarray(0, n),
    summary: {
      minScores: outMins.subarray(0, n),
      maxScores: outMaxs.subarray(0, n),
    },
    count: n,
  }
}
