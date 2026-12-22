import { partitionPoint } from '@jbrowse/core/util/binarySearch'

import { matchSampleId, parseAssemblyAndRefName } from './parseAssemblyName.ts'

export interface VirtualOffset {
  blockPosition: number // offset of the compressed data block
  dataPosition: number // offset into the uncompressed data
}

export interface ByteRange {
  start: number
  virtualOffset: VirtualOffset
}

/**
 * A parsed `.tai`. A `Map` because the key order is load-bearing —
 * `nextRefNameFirstEntry` reads "the chromosome after this one" off it and means
 * next *in the file*, which a plain object cannot express: JS enumerates
 * integer-like keys numerically, so an Ensembl-style index (`1`..`22`) put `2`
 * after `1` whatever the file's order.
 */
export type IndexData = Map<string, ByteRange[]>

// bgzf blocks are at most 64KiB of uncompressed data; a raw virtual offset
// packs (block << 16) | dataPosition.
const BGZF_BLOCK_SIZE = 65536

/**
 * The chromosome named by a `.tai` source token (`assembly.chr`, or
 * `assembly.version.chr` for a haplotype genome like `Species1.1.chr3`), split
 * by the same `parseAssemblyAndRefName` the MAF-tabix and bigMaf paths use. A bare
 * token with no assembly prefix is the chromosome itself.
 *
 * A listed sample id longer than that split's assembly wins, since only the list
 * can tell `Wm82.a4.v1.Gm01` is `Gm01`. A shorter one does not: `K12` listed for
 * `K12#1#chr` would leave `1#chr`.
 *
 * Taking the last dotted segment — which this replaces — mangled any chromosome
 * whose own name contains a dot: `hg38.GL000009.2` keyed as `2`, so
 * `getRefNames` advertised a name no region ever queries, and every dotted
 * accession sharing a suffix collapsed into one key whose entries then
 * interleave two chromosomes' offsets and break `selectIndexEntries`' ascending
 * binary search.
 */
function refNameOfSource(name: string, sampleIds?: Set<string>) {
  const split = parseAssemblyAndRefName(name)
  const listed = sampleIds && matchSampleId(name, sampleIds)
  const { assemblyName, refName } =
    listed?.refName && listed.assemblyName.length > split.assemblyName.length
      ? listed
      : split
  return refName === '' ? assemblyName : refName
}

/**
 * Whether a block's reference source token names `refName` — the chromosome
 * filter both bgzip adapters apply to what they decode. Coordinates restart per
 * chromosome, so filtering on numeric overlap alone puts any block of another
 * chromosome a slice carries at real positions on the queried scaffold.
 *
 * Compared through `refNameOfSource`, which is how the `.tai` keys
 * `getRefNames` advertises are built, so both sides are in one namespace.
 * Memoized like `makeSourceResolver`: one source token, tens of thousands of
 * blocks.
 */
export function makeRefNameFilter(refName: string, sampleIds?: Set<string>) {
  const answers = new Map<string, boolean>()
  return (sourceName: string) => {
    let onRefName = answers.get(sourceName)
    if (onRefName === undefined) {
      onRefName = refNameOfSource(sourceName, sampleIds) === refName
      answers.set(sourceName, onRefName)
    }
    return onRefName
  }
}

/**
 * Parse a `.tai` Taffy index into per-chromosome byte-range entries.
 *
 * Each row is tab-separated `chr  start  virtualOffset`. A `*` in the chr
 * column marks a *relative* row whose start/virtualOffset are deltas added
 * to the running absolute values of the previous row (mirrors taffy's tai
 * writer). Offsets split into a bgzf (block, data) pair, deltas carrying into
 * it, since a raw offset passes 2^53 once the file passes 128 GiB.
 */
export function parseTaiIndex(
  text: string,
  sampleIds?: Set<string>,
): IndexData {
  const lines = text.split('\n')
  const entries: IndexData = new Map()
  let lastRefName = ''
  let lastStart = 0
  let blockPosition = 0
  let dataPosition = 0

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex]!.trim()
    if (line !== '') {
      const [sourceName = '', start, virtualOffset] = line.split('\t')
      if (start === undefined || virtualOffset === undefined) {
        throw new Error(
          `.tai line ${lineIndex + 1} is not chr<TAB>start<TAB>virtualOffset: "${line}"`,
        )
      }
      const isRelative = sourceName === '*'
      const entryRefName = isRelative
        ? lastRefName
        : refNameOfSource(sourceName, sampleIds)
      const absStart = isRelative ? lastStart + +start : +start

      if (isRelative) {
        const data = dataPosition + +virtualOffset
        const carry = Math.floor(data / BGZF_BLOCK_SIZE)
        blockPosition += carry
        dataPosition = data - carry * BGZF_BLOCK_SIZE
      } else {
        const raw = BigInt(virtualOffset)
        blockPosition = Number(raw >> 16n)
        dataPosition = Number(raw & 0xffffn)
      }

      let refNameEntries = entries.get(entryRefName)
      if (refNameEntries === undefined) {
        refNameEntries = []
        entries.set(entryRefName, refNameEntries)
      }
      refNameEntries.push({
        start: absStart,
        virtualOffset: { blockPosition, dataPosition },
      })
      lastRefName = entryRefName
      lastStart = absStart
    }
  }
  return entries
}

/**
 * The index entries bracketing a query `[queryStart, queryEnd)`. The `.tai` is
 * sparse, so `firstEntry` is the one before the first entry at or past
 * `queryStart` (clamped to 0), and `nextEntry` is the first entry at or past
 * `queryEnd`: blocks are in reference order, so a block starting there cannot
 * overlap the query and the read stops at its bgzf block. `nextEntry` is
 * undefined once no entry reaches `queryEnd`, and the last entry, which taffy
 * places by genomic distance, may sit far from the end of its data.
 */
export function selectIndexEntries(
  records: ByteRange[],
  queryStart: number,
  queryEnd: number,
) {
  const firstAtOrPast = (bp: number) =>
    partitionPoint(0, records.length, i => records[i]!.start < bp)
  const startIdx = firstAtOrPast(queryStart)
  const endIdx = firstAtOrPast(queryEnd)
  return {
    firstEntry: records[Math.max(startIdx - 1, 0)],
    nextEntry: records[endIdx],
  }
}

/**
 * The first index entry of the chromosome after `refName`, i.e. where
 * `refName`'s data ends — `undefined` if `refName` is the last chromosome. TAF
 * and MAF are sorted by reference position so each chromosome's blocks are
 * contiguous, and the index preserves that file order. Used to bound a read that
 * runs past a chromosome's last sparse index entry without needing the file
 * size.
 *
 * File order is the whole point, which is why `IndexData` is a `Map` — see its
 * own comment for what an object's integer-like key ordering did to this.
 */
export function nextRefNameFirstEntry(index: IndexData, refName: string) {
  let seenRefName = false
  let next: ByteRange[] | undefined
  for (const [entryRefName, entries] of index) {
    if (seenRefName) {
      next = entries
      break
    }
    seenRefName = entryRefName === refName
  }
  return next?.[0]
}

/** The index entries and compressed block span one region query resolves to. */
interface QueryBlockSpan {
  firstEntry: ByteRange
  /**
   * The entry the read ends at, in the same rule whichever side of the
   * chromosome's last sparse entry the query sits: the first entry at or past
   * the query end, else the next chromosome's first entry. undefined only on
   * the last chromosome, where `toEnd` is set.
   */
  boundEntry: ByteRange | undefined
  /** compressed byte offset of the bgzf block the read starts in */
  startBlock: number
  /**
   * compressed byte offset of the bounding entry's bgzf block, or with `toEnd`
   * of the chromosome's last entry's (`readLength` adds the one-block cushion)
   */
  endBlock: number
  /**
   * Compressed bytes a read of this span actually pulls, cushion included —
   * what `getFeatures` passes to `file.read` and what `getRegionByteSize`
   * reports to the fetch gate.
   *
   * The cushion is not slack to be dropped from the estimate: the bounding
   * entry names the bgzf block the next bracket *starts* in, so the block
   * itself still has to be read whole, and a query inside one bracket makes the
   * span zero-width while the read is a full block. Reporting the span alone
   * told the gate a real 64KB download was free.
   *
   * With `toEnd`, the first step of a read that runs to the end of the file,
   * reaching one block past the last entry. The data after that is not counted:
   * nothing knows its length without asking the server.
   */
  readLength: number
  /** no entry bounds the read, so it runs to the end of the file */
  toEnd: boolean
}

/**
 * Minimum compressed bytes to read for any span. A bgzf block holds at most
 * 64KiB *uncompressed*, so one block is always covered — and the block the span
 * ends in has to be read whole to decode the entries inside it.
 */
const MIN_BLOCK_SIZE = 65536

/**
 * Resolve a `[queryStart, queryEnd)` region on `refName` to the bgzf block span
 * a read of it covers. Undefined when the chromosome isn't in the index.
 *
 * The single source for both the read in `getFeatures` and the byte estimate in
 * `getRegionByteSize` — hence `readLength` rather than each caller deriving its
 * own from `startBlock`/`endBlock`. They already disagreed twice: the estimate
 * once measured to the fallback entry and skipped the past-the-end chromosome
 * bound, and it then went on reporting the raw span while the read added a
 * one-block cushion, so both a narrow query inside a single bracket and one
 * running past a chromosome's last sparse entry estimated 0 bytes for a real
 * 64KB download. That is exactly the case the fetch gate exists to catch.
 *
 * A query past the last sparse entry has no entry of its own to bound at, and
 * taffy gives no guarantee that entry is near the chromosome's data end — so
 * the bound is the next chromosome's first entry, or on the last chromosome the
 * read runs to the end of the file (`toEnd`). Either way `boundEntry` is the
 * one entry the read ends at, and `readTaiSlice` trims the decoded slice there.
 */
export function queryBlockSpan(
  index: IndexData,
  refName: string,
  queryStart: number,
  queryEnd: number,
): QueryBlockSpan | undefined {
  const records = index.get(refName) ?? []
  const lastEntry = records.at(-1)
  const { firstEntry, nextEntry } = selectIndexEntries(
    records,
    queryStart,
    queryEnd,
  )
  if (!firstEntry || !lastEntry) {
    return undefined
  }
  const boundEntry = nextEntry ?? nextRefNameFirstEntry(index, refName)
  const startBlock = firstEntry.virtualOffset.blockPosition
  const endBlock = (boundEntry ?? lastEntry).virtualOffset.blockPosition
  return {
    firstEntry,
    boundEntry,
    startBlock,
    endBlock,
    readLength: Math.max(endBlock, startBlock) + MIN_BLOCK_SIZE - startBlock,
    toEnd: boundEntry === undefined,
  }
}
