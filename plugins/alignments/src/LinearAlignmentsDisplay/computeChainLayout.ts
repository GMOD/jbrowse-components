import { svSignalTier } from '@jbrowse/alignments-core'
import {
  SAM_FLAG_FIRST_IN_PAIR,
  SAM_FLAG_PAIRED,
  SAM_FLAG_SECONDARY,
  SAM_FLAG_SECOND_IN_PAIR,
  SAM_FLAG_SUPPLEMENTARY,
  SV_INDEL_MIN_BP,
} from '@jbrowse/cigar-utils'
import Flatbush from '@jbrowse/core/util/flatbush'
import { getOrCreate } from '@jbrowse/core/util/getOrCreate'

import {
  cloneWithLayout,
  placeRectCapped,
  stackSecondaryBelow,
  withoutLayout,
} from '../RenderAlignmentDataRPC/sortLayout.ts'
import { UNCAPPED, isChainData } from '../RenderAlignmentDataRPC/types.ts'
import { screenOrderOf } from '../features/linkedReads/computeOverlay.ts'
import { emptyOverlapsUploadData } from '../features/overlap/types.ts'
import {
  OVERLAP_MATES,
  OVERLAP_SEGMENTS,
} from '../shaders/slang/overlap.consts.generated.ts'
import { mergeSortedSpans, subtractSortedSpans } from './spanOverlaps.ts'

import type { RegionBounds } from '../RenderAlignmentDataRPC/sortLayout.ts'
import type {
  ChainPileupData,
  ChainedPileupData,
  LaidOutPileupData,
  RowCap,
  RowCapSource,
} from '../RenderAlignmentDataRPC/types'
import type { OverlapsUploadData } from '../features/overlap/types.ts'
import type { Span } from './spanOverlaps.ts'
import type { ReadKey } from '@jbrowse/alignments-core'

interface ReadSpan extends Span {
  read: number
}

const byStart = (a: Span, b: Span) => a.start - b.start

const NOT_PRIMARY = SAM_FLAG_SECONDARY | SAM_FLAG_SUPPLEMENTARY
const MATE_ENDS = SAM_FLAG_FIRST_IN_PAIR | SAM_FLAG_SECOND_IN_PAIR

// Total order over chains: a one-row chain in several displayed regions first,
// since a row cap drops from the end and those chains are what joins the
// regions; then the stacked chains, forward-topped before reverse-topped, so a
// pile of folds reads as two blocks of one colour order each, a block's own
// region-crossing chains leading it; then the rest by the `svSignalTier`s
// their reads reach (ADR-293), strongest first as the pileup's svSignal sort
// ranks reads and a chain with a second kind of evidence ahead of one without,
// so the molecules carrying an event sit above the ones that do not and each
// kind of evidence is a block of its own; then packing distance, widest
// first among chains in one region, so a pair spanning an event sits above the
// reads stacked at its two ends, and tightest first among chains in several,
// which all cross the seam, so the ones that join it closest lead the pile;
// then span, then chain name.
// The tiebreaks matter for the same reason `compareReadsCanonically`
// (sortLayout.ts) needs them — first-fit-lowest-row placement is arrival-order
// sensitive and JS sort is stable, so a distance-only comparator hands ties to
// whatever order chains were numbered in. Ties are the rule here: distance
// is `maxEnd - minStart` (or |TLEN|), so every singleton chain of a fixed-length
// read set shares one value. Across regions `mergeChains` orders by which region
// first showed a chain, so a pan that re-split the regions reshuffled the rows.
interface PackedChain {
  name: string
  minStart: number
  maxEnd: number
  distance: number
  crossesRegions: boolean
  height: number
  stackRank: number
  svEvidence: number
  secondary: boolean
}

const FORWARD_ON_TOP = 0
const REVERSE_ON_TOP = 1
const NOT_STACKED = 2

const ALL_EVIDENCE = 0b111

function placementGroup({
  crossesRegions,
  stackRank,
  svEvidence,
}: PackedChain) {
  return stackRank !== NOT_STACKED
    ? stackRank + 1
    : crossesRegions
      ? 0
      : NOT_STACKED + 1 + ALL_EVIDENCE - svEvidence
}

function compareChainsCanonically(a: PackedChain, b: PackedChain) {
  return (
    placementGroup(a) - placementGroup(b) ||
    Number(b.crossesRegions) - Number(a.crossesRegions) ||
    (a.crossesRegions ? a.distance - b.distance : b.distance - a.distance) ||
    a.minStart - b.minStart ||
    a.maxEnd - b.maxEnd ||
    (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  )
}

// The index of a row's first span ending after `start`, by binary search: a
// row's spans are disjoint and sorted, so their ends are too (`placeRect`).
function firstSpanEndingAfter(row: number[], start: number) {
  let lo = 0
  let hi = row.length >>> 1
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (row[mid * 2 + 1]! <= start) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo * 2
}

function blockIsFree(
  rows: number[][],
  top: number,
  height: number,
  start: number,
  paddedEnd: number,
) {
  for (let r = top; r < top + height && r < rows.length; r++) {
    const row = rows[r]!
    const j = firstSpanEndingAfter(row, start)
    if (j < row.length && row[j]! < paddedEnd) {
      return false
    }
  }
  return true
}

// A stacked chain takes `height` consecutive rows over its whole extent, so
// its sub-rows read as one block and its connectors stay inside it.
function placeChainBlock(
  rows: number[][],
  start: number,
  end: number,
  height: number,
  maxRows: number,
) {
  if (height === 1) {
    return placeRectCapped(rows, start, end, maxRows)
  }
  const paddedEnd = end + 2
  let top = 0
  while (!blockIsFree(rows, top, height, start, paddedEnd)) {
    top++
  }
  if (top + height > maxRows) {
    return maxRows
  }
  for (let r = top; r < top + height; r++) {
    const row = rows[r] ?? []
    rows[r] = row
    row.splice(firstSpanEndingAfter(row, start), 0, start, paddedEnd)
  }
  return top
}

function buildChainRowMap(
  chains: PackedChain[],
  maxRows = Number.POSITIVE_INFINITY,
) {
  chains.sort(compareChainsCanonically)
  const rowMap = new Map<string, number>()
  const { maxY, truncated } = stackSecondaryBelow(
    chains,
    chain => chain.secondary,
    maxRows,
    (items, cap, firstRow) => {
      const rows: number[][] = []
      let clipped = false
      for (const { name, minStart, maxEnd, height } of items) {
        const y = placeChainBlock(rows, minStart, maxEnd, height, cap)
        rowMap.set(name, firstRow + y)
        clipped = clipped || y === cap
      }
      return { maxY: rows.length, truncated: clipped }
    },
  )
  return { rowMap, maxY, truncated }
}

// One chain's merged state while `mergeChains` folds the regions into it.
// `minStart`/`maxEnd` are on the screen-order placement axis and drive
// placement; `reach`/`refSeen`/`refMin`/`refMax` are genomic coordinates and
// drive the packing key alone — see the note where `distance` is resolved.
interface MergedChain {
  minStart: number
  maxEnd: number
  distance: number
  crossesRegions: boolean
  svEvidence: number
  secondary: boolean
  reach: number
  refSeen: string | undefined
  refMin: number
  refMax: number
}

// The chain-mode entries of one refName, so the reach fold below sees all of a
// chain's occurrences on a given chromosome consecutively. Grouping is what makes
// that fold exact rather than approximate: a view can revisit a refName
// (`chr22 … chr9 … chr22` is a real locstring — see the K562 amplicon figure), and
// ungrouped iteration would fold that refName twice, each time with a partial
// span. Few groups (one per refName in view), so this is cheap.
function chainEntriesByRefName(
  entries: [number, ChainedPileupData][],
  refNameOf: (idx: number) => string | undefined,
) {
  const byRef = new Map<string | undefined, [number, ChainPileupData][]>()
  for (const [idx, data] of entries) {
    if (isChainData(data)) {
      getOrCreate(byRef, refNameOf(idx), () => []).push([idx, data])
    }
  }
  return byRef
}

// A secondary alignment is a chain of one (`chainGroupingKey`).
function secondaryChains({
  readFlags,
  readChainIndices,
  chainNames,
}: ChainPileupData) {
  const secondary = new Uint8Array(chainNames.length)
  for (let i = 0; i < readChainIndices.length; i++) {
    if ((readFlags[i]! & SAM_FLAG_SECONDARY) !== 0) {
      secondary[readChainIndices[i]!] = 1
    }
  }
  return secondary
}

// A bit per `svSignalTier` above 0 that some read of the chain reaches, the
// strongest tier the highest bit.
function chainSvEvidence({
  readCategoryBits,
  readChainIndices,
  chainNames,
}: ChainPileupData) {
  const evidence = new Uint8Array(chainNames.length)
  for (let i = 0; i < readChainIndices.length; i++) {
    const chain = readChainIndices[i]!
    evidence[chain] =
      evidence[chain]! | ((1 << svSignalTier(readCategoryBits[i]!)) >> 1)
  }
  return evidence
}

// Negated for a whole-view flip, so its rows mirror the unflipped view's.
function placementAxis(
  entries: [number, ChainedPileupData][],
  regions: ReadonlyMap<number, RegionBounds> | undefined,
) {
  const reversedOf = (idx: number) => regions?.get(idx)?.reversed
  const sign =
    entries.length > 0 && entries.every(([idx]) => reversedOf(idx) === true)
      ? -1
      : 1
  return (idx: number) => {
    const reversed = reversedOf(idx)
    return (bp: number) => sign * screenOrderOf(reversed, idx, bp)
  }
}

// Chains spanning multiple regions are merged by name. min/max give the true
// span; `distance` is a packing-order key only (`compareChainsCanonically` sorts
// it DESCENDING, so the widest chains take the top rows) — placement itself
// uses the merged min/max, so the key can never cause a collision, only a worse
// ordering. It used to take the max of what each region reported, which for the
// case this layout exists to serve is every region understating it: a fusion's
// read is a singleton in each of the two regions, so a chain crossing the whole
// view carried one alignment's distance and packed among the tight ones. See
// `reach` at the end.
function mergeChains(
  entries: [number, ChainedPileupData][],
  regions: ReadonlyMap<number, RegionBounds> | undefined,
  stackRanks: ReadonlyMap<string, number>,
) {
  const refNameOf = (idx: number) => regions?.get(idx)?.refName
  const axisOf = placementAxis(entries, regions)
  const merged = new Map<string, MergedChain>()
  for (const [refName, group] of chainEntriesByRefName(entries, refNameOf)) {
    for (const [idx, data] of group) {
      const axis = axisOf(idx)
      const { chainNames, chainAbsMinStarts, chainAbsMaxEnds, chainDistances } =
        data
      const secondaryChain = secondaryChains(data)
      const chainEvidence = chainSvEvidence(data)
      for (let i = 0; i < chainNames.length; i++) {
        const name = chainNames[i]!
        const secondary = secondaryChain[i] === 1
        const svEvidence = chainEvidence[i]!
        const lo = chainAbsMinStarts[i]!
        const hi = chainAbsMaxEnds[i]!
        const distance = chainDistances[i]!
        const a = axis(lo)
        const b = axis(hi)
        const minStart = Math.min(a, b)
        const maxEnd = Math.max(a, b)
        const existing = merged.get(name)
        if (!existing) {
          merged.set(name, {
            minStart,
            maxEnd,
            distance,
            crossesRegions: false,
            svEvidence,
            secondary,
            reach: 0,
            refSeen: refName,
            refMin: lo,
            refMax: hi,
          })
          continue
        }
        existing.crossesRegions = true
        if (minStart < existing.minStart) {
          existing.minStart = minStart
        }
        if (maxEnd > existing.maxEnd) {
          existing.maxEnd = maxEnd
        }
        if (distance > existing.distance) {
          existing.distance = distance
        }
        if (existing.refSeen === refName) {
          if (lo < existing.refMin) {
            existing.refMin = lo
          }
          if (hi > existing.refMax) {
            existing.refMax = hi
          }
        } else {
          // Moved onto another chromosome: bank the one just finished and start
          // the next. Exact because `chainEntriesByRefName` groups the entries.
          existing.reach = Math.max(
            existing.reach,
            existing.refMax - existing.refMin,
          )
          existing.refSeen = refName
          existing.refMin = lo
          existing.refMax = hi
        }
      }
    }
  }
  // `reach` — how far the chain covers within any ONE refName, in genomic
  // coordinates — is the floor under the packing key, and the last refName's
  // span is banked here. It is a distance, not a difference of placement-axis
  // coordinates, which lay regions a fixed stride apart and so measure nothing
  // genomic: charged that, every cross-region chain sorted behind every local
  // one, and a row-capped fusion view lost its own read support below the
  // fold. Two ends on two chromosomes are not a distance apart at all, so the
  // chain reaches the furthest it reaches on any one of them.
  return [...merged.entries()].map(([name, b]) => ({
    name,
    minStart: b.minStart,
    maxEnd: b.maxEnd,
    distance: Math.max(b.distance, b.reach, b.refMax - b.refMin),
    crossesRegions: b.crossesRegions,
    height: stackRanks.has(name) ? 2 : 1,
    stackRank: stackRanks.get(name) ?? NOT_STACKED,
    svEvidence: b.svEvidence,
    secondary: b.secondary,
  }))
}

export function readYsFromRowMap(
  data: ChainedPileupData,
  rowMap: Map<string, number>,
  subRows?: Uint8Array,
  maxRows = Number.POSITIVE_INFINITY,
) {
  const numReads = data.readKeys.length
  const readYs = new Uint16Array(numReads)
  if (isChainData(data)) {
    const { readChainIndices, chainNames } = data
    for (let i = 0; i < numReads; i++) {
      const base = rowMap.get(chainNames[readChainIndices[i]!]!) ?? 0
      readYs[i] = base === maxRows ? base : base + (subRows?.[i] ?? 0)
    }
  }
  return readYs
}

export const CHAIN_SUBROW_MIN_OVERLAP_BP = SV_INDEL_MIN_BP

interface ChainSegment {
  start: number
  end: number
  strand: number
}

export interface ChainPiece extends ChainSegment {
  key: ReadKey
  refName?: string
  clip: number
  flags: number
}

const mateEnd = (flags: number) => flags & MATE_ENDS

const compareKeys = (a: ReadKey, b: ReadKey) => (a < b ? -1 : a > b ? 1 : 0)

function foldsOnto(a: ChainPiece, b: ChainPiece, minOverlap: number) {
  return (
    a.refName === b.refName &&
    a.strand * b.strand < 0 &&
    mateEnd(a.flags) === mateEnd(b.flags) &&
    Math.min(a.end, b.end) - Math.max(a.start, b.start) >= minOverlap
  )
}

function inGenomicOrder(a: ChainPiece, b: ChainPiece) {
  return a.start - b.start || a.end - b.end || compareKeys(a.key, b.key)
}

function inReadOrder(a: ChainPiece, b: ChainPiece) {
  return (
    a.clip - b.clip ||
    a.start - b.start ||
    a.end - b.end ||
    compareKeys(a.key, b.key)
  )
}

const leavesFromStart = (s: ChainSegment, forward: boolean) =>
  s.strand < 0 === forward

function firstJunction(segments: ChainSegment[], forward: boolean) {
  const walk = forward ? segments : segments.toReversed()
  return walk
    .slice(1)
    .map((to, i) => {
      const from = walk[i]!
      const departure = leavesFromStart(from, forward) ? from.start : from.end
      const arrival = leavesFromStart(to, forward) ? to.end : to.start
      return {
        rightward: arrival > departure,
        leftFoot: Math.min(arrival, departure),
        moves: arrival !== departure,
      }
    })
    .find(junction => junction.moves)
}

/**
 * Whether to walk segments given in read order as given (else reversed), from
 * geometry alone so one molecule read off either strand walks the same way:
 * the way its first junction moves rightward on the reference, or where both
 * ways' first junctions move alike, the way that starts at the leftmost one.
 * Read order where neither decides.
 */
export function walksForward(segments: ChainSegment[]) {
  const forward = firstJunction(segments, true)
  const backward = firstJunction(segments, false)
  return !forward || !backward
    ? true
    : forward.rightward !== backward.rightward
      ? forward.rightward
      : forward.leftFoot <= backward.leftFoot
}

// The sets of pieces joined, directly or through each other, by folds.
function foldComponents(pieces: ChainPiece[], minOverlap: number) {
  const parent = pieces.map((_, i) => i)
  const root = (i: number): number =>
    parent[i] === i ? i : (parent[i] = root(parent[i]!))
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      if (foldsOnto(pieces[i]!, pieces[j]!, minOverlap)) {
        parent[root(i)] = root(j)
      }
    }
  }
  const byRoot = Map.groupBy(pieces.keys(), i => root(i))
  return [...byRoot.values()].filter(members => members.length > 1)
}

/**
 * Sub-row, 0 or 1, of each piece of one chain, in the order given. Two pieces
 * fold onto each other when they overlap by `minOverlap` bp or more on the
 * opposite mapping strand with the same mate end. A fold only ever joins the
 * two strands, so each set of pieces joined by folds puts one strand on each
 * sub-row: the strand its read-order walk starts on,
 * walked the way `walksForward` picks over that set alone, takes the top one.
 * Two pieces of one strand never part, so a tandem duplication's overlap keeps
 * one row, and a piece that folds onto nothing stays on the top sub-row and
 * never moves a fold's arms.
 */
export function assignChainSubRows(
  pieces: ChainPiece[],
  minOverlap = CHAIN_SUBROW_MIN_OVERLAP_BP,
) {
  const rows = new Array<number>(pieces.length).fill(0)
  for (const members of foldComponents(pieces, minOverlap)) {
    const walk = members.map(m => pieces[m]!).toSorted(inReadOrder)
    const top = walksForward(walk) ? walk[0]! : walk.at(-1)!
    for (const m of members) {
      rows[m] = pieces[m]!.strand === top.strand ? 0 : 1
    }
  }
  return rows
}

function chainReadsOf(data: ChainPileupData, names: ReadonlySet<string>) {
  const { readChainIndices, chainNames } = data
  const isNamed = chainNames.map(name => names.has(name))
  const reads: number[] = []
  for (let i = 0; i < readChainIndices.length; i++) {
    if (isNamed[readChainIndices[i]!]) {
      reads.push(i)
    }
  }
  return reads
}

const chainNameOf = (data: ChainPileupData, i: number) =>
  data.chainNames[data.readChainIndices[i]!]!

const FORWARD = 1
const REVERSE = 2
const SPLIT = 4
const FOLDABLE = FORWARD | REVERSE | SPLIT

// The chains some region shows on both strands with a supplementary among
// them. A fold is two pieces of one read overlapping on opposite strands, and
// a read has one primary, so any region a fold shows in holds both pieces and a
// supplementary; every other chain is left out without reading its name.
function foldableChains(entries: [number, ChainPileupData][]) {
  const names = new Set<string>()
  for (const [, data] of entries) {
    const { readChainIndices, readStrands, readFlags, chainNames } = data
    const seen = new Uint8Array(chainNames.length)
    for (let i = 0; i < readChainIndices.length; i++) {
      const chain = readChainIndices[i]!
      const strand = readStrands[i]!
      seen[chain] =
        seen[chain]! |
        (strand > 0 ? FORWARD : strand < 0 ? REVERSE : 0) |
        (readFlags[i]! & SAM_FLAG_SUPPLEMENTARY ? SPLIT : 0)
    }
    for (let chain = 0; chain < seen.length; chain++) {
      if (seen[chain] === FOLDABLE) {
        names.add(chainNames[chain]!)
      }
    }
  }
  return names
}

// Each region's reads of the chains that can fold, copies in regions that
// show no fold included, so a piece sits on one row wherever it is drawn.
function foldableReadsByRegion(entries: [number, ChainPileupData][]) {
  const foldable = foldableChains(entries)
  return new Map(
    entries.map(([idx, data]) => [
      idx,
      foldable.size > 0 ? chainReadsOf(data, foldable) : [],
    ]),
  )
}

// Sub-rows are worked out once per chain from its pieces in every region, one
// piece per read key however many regions hold a copy, so a molecule sits on
// the same rows on both sides of a seam and its copies agree.
function chainSubRows(
  entries: [number, ChainedPileupData][],
  regions: ReadonlyMap<number, RegionBounds> | undefined,
  minOverlap: number,
) {
  const chainEntries = entries.filter(
    (entry): entry is [number, ChainPileupData] => isChainData(entry[1]),
  )
  const foldReads = foldableReadsByRegion(chainEntries)
  const piecesByChain = new Map<string, Map<ReadKey, ChainPiece>>()
  for (const [idx, data] of chainEntries) {
    const refName = regions?.get(idx)?.refName
    const { readPositions, readKeys } = data
    for (const i of foldReads.get(idx)!) {
      const byKey = getOrCreate(
        piecesByChain,
        chainNameOf(data, i),
        () => new Map(),
      )
      byKey.set(readKeys[i]!, {
        key: readKeys[i]!,
        refName,
        start: readPositions[i * 2]!,
        end: readPositions[i * 2 + 1]!,
        clip: data.readClipAtStart[i]!,
        flags: data.readFlags[i]!,
        strand: data.readStrands[i]!,
      })
    }
  }
  const stackRanks = new Map<string, number>()
  const subRowOf = new Map<ReadKey, number>()
  for (const [name, byKey] of piecesByChain) {
    const pieces = [...byKey.values()]
    const rows = assignChainSubRows(pieces, minOverlap)
    const lowerArm = pieces
      .filter((_, k) => rows[k] === 1)
      .toSorted(inGenomicOrder)[0]
    if (lowerArm) {
      stackRanks.set(
        name,
        lowerArm.strand < 0 ? FORWARD_ON_TOP : REVERSE_ON_TOP,
      )
      for (const [k, piece] of pieces.entries()) {
        subRowOf.set(piece.key, rows[k]!)
      }
    }
  }
  const subRowsByRegion = new Map<number, Uint8Array>()
  if (subRowOf.size > 0) {
    for (const [idx, data] of chainEntries) {
      const subRows = new Uint8Array(data.readKeys.length)
      for (const i of foldReads.get(idx)!) {
        subRows[i] = subRowOf.get(data.readKeys[i]!) ?? 0
      }
      subRowsByRegion.set(idx, subRows)
    }
  }
  return { stackRanks, subRowsByRegion }
}

/**
 * Compute chain layout across multiple regions, deduplicating chains that
 * span region boundaries by read name. Returns a rowMap keyed by chain name
 * for distributing rows back to each region. Unlike computeMultiRegionLayout()
 * in sortLayout.ts, which packs on the genomic axis segmented per refName, it
 * packs on the screen order of the displayed regions, since a chain's connector
 * runs across them. Without `regions` every region reads as forward.
 */
export function computeMultiRegionChainLayout(
  entries: [number, ChainedPileupData][],
  regions?: ReadonlyMap<number, RegionBounds>,
  maxRows = Number.POSITIVE_INFINITY,
  minOverlap = CHAIN_SUBROW_MIN_OVERLAP_BP,
) {
  const { stackRanks, subRowsByRegion } = chainSubRows(
    entries,
    regions,
    minOverlap,
  )
  return {
    ...buildChainRowMap(mergeChains(entries, regions, stackRanks), maxRows),
    subRowsByRegion,
  }
}

/**
 * Row count (maxY) chain layout would produce, without cloning any region.
 * Chain layout already computes maxY cheaply (no per-feature clone), so this
 * just runs the shared row-map pass and drops the clones — the count-only twin
 * of `pileupLayoutMaxY` for the fit-height pass.
 */
export function chainLayoutMaxY({
  dataMap,
  regions,
  maxRows = Number.POSITIVE_INFINITY,
}: {
  dataMap: ReadonlyMap<number, ChainedPileupData>
  regions?: ReadonlyMap<number, RegionBounds>
  maxRows?: number
}) {
  const withReads = [...dataMap].filter(([, v]) => v.readKeys.length > 0)
  return withReads.length === 0
    ? 0
    : computeMultiRegionChainLayout(withReads, regions, maxRows).maxY
}

// Chain index → the read indices belonging to that chain in this region, for the
// chains that have more than one. A single-read chain can't self-overlap, so
// counting first and grouping only the multi-read chains keeps this from
// allocating a one-element array per read — the common shape at depth, where
// most chains contribute one on-screen segment.
function groupMultiReadChains(
  readChainIndices: Uint32Array,
  numChains: number,
) {
  const counts = new Uint32Array(numChains)
  for (const chainIdx of readChainIndices) {
    counts[chainIdx]!++
  }
  const byChain = new Map<number, number[]>()
  for (let i = 0; i < readChainIndices.length; i++) {
    const chainIdx = readChainIndices[i]!
    if (counts[chainIdx]! > 1) {
      getOrCreate(byChain, chainIdx, () => []).push(i)
    }
  }
  return byChain
}

// Reads in a chain share one row unless they fold onto each other and take
// sub-rows, so reads that overlap on one strand, or by less than the
// threshold, paint on top of each other and the overlap is invisible. For each
// chain and sub-row, find the intervals where its reads overlap, and of which
// kind; the overlap mark
// (GPU + Canvas2D) fills them. Reads are grouped per-region because rendering
// is per-region; a chain's mates in other regions live in their own region's
// data and never visually overlap these.
function buildChainOverlaps(
  data: ChainPileupData,
  readYs: Uint16Array,
  multiReadChains: Map<number, number[]>,
) {
  const {
    readChainIndices,
    readFlags,
    segmentPositions,
    segmentReadIndices,
    numSegments,
  } = data

  const positions: number[] = []
  const ys: number[] = []
  const kinds: number[] = []
  const emit = (spans: Span[], y: number, kind: number) => {
    for (const { start, end } of spans) {
      positions.push(start, end)
      ys.push(y)
      kinds.push(kind)
    }
  }
  // Exon spans, not read extents: a spliced read does not cover its own
  // introns, so `readPositions` claimed an overlap across an intron the mate
  // was alone in. One pass over the segments, bucketed straight to the chain,
  // since only multi-read chains have anything to find.
  const spansByChain = new Map<number, ReadSpan[]>()
  for (let i = 0; i < numSegments; i++) {
    const read = segmentReadIndices[i]!
    const chainIdx = readChainIndices[read]!
    if (multiReadChains.has(chainIdx)) {
      getOrCreate(spansByChain, chainIdx, () => []).push({
        read,
        start: segmentPositions[i * 2]!,
        end: segmentPositions[i * 2 + 1]!,
      })
    }
  }
  const emitRow = (spans: ReadSpan[], y: number) => {
    const { segments, mates } = chainOverlapsByKind(spans, readFlags)
    emit(segments, y, OVERLAP_SEGMENTS)
    emit(mates, y, OVERLAP_MATES)
  }
  for (const spans of spansByChain.values()) {
    const y = readYs[spans[0]!.read]!
    if (spans.every(span => readYs[span.read] === y)) {
      emitRow(spans, y)
    } else {
      for (const [row, rowSpans] of Map.groupBy(
        spans,
        span => readYs[span.read]!,
      )) {
        emitRow(rowSpans, row)
      }
    }
  }

  return {
    overlapPositions: Uint32Array.from(positions),
    overlapYs: Uint16Array.from(ys),
    overlapKinds: Uint8Array.from(kinds),
  }
}

function areOverlappingMates(flagsA: number, flagsB: number) {
  return (
    (flagsA & flagsB & SAM_FLAG_PAIRED) !== 0 &&
    ((flagsA | flagsB) & NOT_PRIMARY) === 0 &&
    ((flagsA ^ flagsB) & MATE_ENDS) !== 0
  )
}

/**
 * Where one chain's segments of DIFFERENT reads overlap, split by what the two
 * reads are: the two primary mates of a pair, or anything with a split or
 * supplementary segment in it. Each kind merged; where both apply the span is
 * a segment overlap, so the two lists are disjoint.
 */
function chainOverlapsByKind(spans: ReadSpan[], readFlags: ArrayLike<number>) {
  const sorted = spans.toSorted((a, b) => a.start - b.start)
  const segments: Span[] = []
  const mates: Span[] = []
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i]!
    for (let j = i + 1; j < sorted.length && sorted[j]!.start < a.end; j++) {
      const b = sorted[j]!
      if (a.read !== b.read) {
        const span = { start: b.start, end: Math.min(a.end, b.end) }
        if (areOverlappingMates(readFlags[a.read]!, readFlags[b.read]!)) {
          mates.push(span)
        } else {
          segments.push(span)
        }
      }
    }
  }
  const mergedSegments = mergeSortedSpans(segments.sort(byStart))
  return {
    segments: mergedSegments,
    mates: subtractSortedSpans(
      mergeSortedSpans(mates.sort(byStart)),
      mergedSegments,
    ),
  }
}

interface ChainOverlapsAndIndex extends OverlapsUploadData {
  chainFlatbush: Flatbush | undefined
}

function emptyChainOverlapsAndIndex(): ChainOverlapsAndIndex {
  return {
    ...emptyOverlapsUploadData(),
    chainFlatbush: undefined,
  }
}

/**
 * A chain region's intra-chain overlap intervals and the Flatbush index of
 * each chain's span on its row, for hit testing. Empty when the input has no
 * chain metadata. The pileup connectors join a chain's reads.
 */
export function buildChainOverlapsAndIndex(
  data: ChainedPileupData,
  readYs: Uint16Array,
) {
  if (!isChainData(data)) {
    return emptyChainOverlapsAndIndex()
  }

  const {
    readChainIndices,
    chainFirstReadIndices,
    chainAbsMinStarts,
    chainAbsMaxEnds,
  } = data
  const numChains = chainFirstReadIndices.length
  const multiReadChains = groupMultiReadChains(readChainIndices, numChains)
  const topRows = new Uint16Array(numChains).fill(0xffff)
  const bottomRows = new Uint16Array(numChains)
  for (let read = 0; read < readChainIndices.length; read++) {
    const chainIdx = readChainIndices[read]!
    const y = readYs[read]!
    if (y < topRows[chainIdx]!) {
      topRows[chainIdx] = y
    }
    if (y > bottomRows[chainIdx]!) {
      bottomRows[chainIdx] = y
    }
  }
  const chainFlatbush = numChains > 0 ? new Flatbush(numChains) : undefined
  for (let i = 0; i < numChains; i++) {
    chainFlatbush?.add(
      chainAbsMinStarts[i]!,
      topRows[i]!,
      chainAbsMaxEnds[i],
      bottomRows[i],
    )
  }
  chainFlatbush?.finish()

  return {
    ...buildChainOverlaps(data, readYs, multiReadChains),
    chainFlatbush,
  }
}

// Pileup clone + chain overlap / Flatbush data layered on top.
function cloneWithChainLayout(
  data: ChainedPileupData,
  readYs: Uint16Array,
  maxY: number,
  clippedBy: RowCapSource | undefined,
): LaidOutPileupData {
  return {
    ...cloneWithLayout(data, readYs, maxY, clippedBy),
    ...buildChainOverlapsAndIndex(data, readYs),
  }
}

/**
 * Build a laid-out chain-mode pileup map from raw fetched data.
 *
 * Pass-through for entries with no reads. `computeMultiRegionChainLayout`
 * assigns a shared rowMap keyed by chain name so mates across region
 * boundaries share a row; that path is correct for one region too.
 */
export function buildLaidOutChainMap({
  dataMap,
  regions,
  rowCap = UNCAPPED,
}: {
  dataMap: ReadonlyMap<number, ChainedPileupData>
  regions?: ReadonlyMap<number, RegionBounds>
  // The cap and the policy that set it — see `PileupLayoutArgs.rowCap`.
  rowCap?: RowCap
}): Map<number, LaidOutPileupData> {
  const out = new Map<number, LaidOutPileupData>()
  const withReads: [number, ChainedPileupData][] = []
  for (const [k, v] of dataMap) {
    if (v.readKeys.length === 0) {
      out.set(k, withoutLayout(v))
    } else {
      withReads.push([k, v])
    }
  }
  if (withReads.length === 0) {
    return out
  }
  const { rowMap, maxY, truncated, subRowsByRegion } =
    computeMultiRegionChainLayout(withReads, regions, rowCap.rows)
  const clippedBy = truncated ? rowCap.source : undefined
  for (const [idx, data] of withReads) {
    const readYs = readYsFromRowMap(
      data,
      rowMap,
      subRowsByRegion.get(idx),
      rowCap.rows,
    )
    out.set(idx, cloneWithChainLayout(data, readYs, maxY, clippedBy))
  }
  return out
}
