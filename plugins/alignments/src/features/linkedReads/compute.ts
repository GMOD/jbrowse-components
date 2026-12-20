import {
  classifyConnection,
  isAbnormalConnection,
  pairFieldEntry,
  readGapBetween,
  readGroupConnections,
  readNameAt,
} from '@jbrowse/alignments-core'
import { getOrCreate } from '@jbrowse/core/util/getOrCreate'

import { isChainData } from '../../RenderAlignmentDataRPC/types.ts'
import {
  ARC_COLOR_INTERCHROM,
  ARC_COLOR_DEFAULT,
  pairColorType,
  splitJunctionSlot,
} from '../arcs/arcColors.ts'

import type { LaidOutPileupData } from '../../RenderAlignmentDataRPC/types.ts'
import type { CanonicalRefName } from '../arcs/arcTypes.ts'
import type { LinkedReadLinesUploadData } from './types.ts'
import type {
  ConnectionEndpoints,
  ConnectionKind,
  HiddenSegment,
} from '@jbrowse/alignments-core'

// No refName, unlike the arc path's entry: every comparison this path makes is
// between two on-screen entries, and the overlay resolves each end's refName
// through its own `displayedRegionIndex` at draw time. That difference is why
// the two paths build their own entries; the field ACCESSORS are shared
// (readGroupConnections).
export interface ReadEntry {
  displayedRegionIndex: number
  readIdx: number
  data: LaidOutPileupData
}

// Group reads across all displayed regions by readName. Used by both the
// straight-line emitter and the bezier-curve emitter.
//
// The arc path has the twin of this loop over its own entry type. Sharing them
// was tried and measured back out.
//
// A nameless feature is skipped rather than bucketed under '': the PAF/synteny
// blocks LGVSyntenyDisplay pushes through this pipeline carry no QNAME, so one
// bucket held every block in view and `splitJunctions` chained them into a run
// of fabricated junctions between features that share nothing. `chainGroupingKey`
// gives the layout the same answer from the other side.
export function groupReadsByName(
  laidOutPileupMap: ReadonlyMap<number, LaidOutPileupData>,
): Map<string, ReadEntry[]> {
  const readsByName = new Map<string, ReadEntry[]>()
  for (const [idx, data] of laidOutPileupMap) {
    const { readKeys } = data
    for (let i = 0; i < readKeys.length; i++) {
      const name = readNameAt(data, i)
      if (name) {
        getOrCreate(readsByName, name, () => []).push({
          displayedRegionIndex: idx,
          readIdx: i,
          data,
        })
      }
    }
  }
  return readsByName
}

export interface ClassifiedPair {
  bp1: number
  bp2: number
  // Actual mate / second-segment strand from the BAM (+1 or -1). Use this for
  // any geometric computation (e.g. bezier tangent direction).
  s1: number
  s2: number
  isNormal: boolean
  // A same-strand split whose next segment starts back upstream of where the
  // last one ended, so the read covers the stretch between twice.
  mapsBack: boolean
  // The connection's arc palette slot.
  colorType: number
  // Whether it paints inter-chromosomal: a mate on another chromosome, or a
  // connection whose two ends sit in regions of different chromosomes.
  interchrom: boolean
  // A split-read junction (drives the fold-back of the second endpoint's bezier
  // handle) vs a paired mate link. Same `isSplit` the resolver assigns; carried
  // through so the overlay doesn't re-derive it.
  isSplit: boolean
}

// This path's reading of the shared classification (`classifyConnection`,
// which the breakpoint split view draws from too): the kind's palette slot,
// and whether the connection is normal enough for the straight-line pass.
export function classifyPair(
  e1: ReadEntry,
  e2: ReadEntry,
  isSplit: boolean,
  crossesChromosomes = false,
): ClassifiedPair {
  const { kind, bp1, s1, bp2, s2 } = classifyConnection({ e1, e2, isSplit })
  const interchrom = kind === 'interchrom' || crossesChromosomes
  // The rule the arc band classes a junction by (`splitJunctionColor`): the read
  // extends right from its lower foot and left from its higher one. A split's
  // first foot is a trailing edge and its second a leading one, so the read
  // extends against s1 from the first and along s2 from the second. Two feet
  // on one base are a forward jump.
  const mapsBack =
    kind === 'splitSameStrand' &&
    e1.displayedRegionIndex === e2.displayedRegionIndex &&
    bp1 !== bp2 &&
    (bp1 < bp2 ? s1 === -1 : s1 === 1)
  return {
    bp1,
    bp2,
    s1,
    s2,
    isNormal: !mapsBack && !isAbnormalConnection(kind),
    mapsBack,
    colorType: connectionColorType(
      e1,
      e2,
      interchrom ? 'interchrom' : kind,
      isSplit,
      { s1, bp1, s2, bp2 },
    ),
    interchrom,
    isSplit,
  }
}

// The slots the arc band paints the same connection in (`getArcColorType`),
// which takes one crossing chromosomes as inter-chromosomal, a split read's
// included.
function connectionColorType(
  e1: ReadEntry,
  e2: ReadEntry,
  kind: ConnectionKind,
  isSplit: boolean,
  { s1, bp1, s2, bp2 }: ConnectionEndpoints,
) {
  if (kind === 'interchrom') {
    return ARC_COLOR_INTERCHROM
  }
  if (isSplit) {
    return kind === 'splitSameStrand' || kind === 'splitInverted'
      ? splitJunctionSlot(s1, bp1, s2, bp2, readGapBetween(e1, e2))
      : ARC_COLOR_DEFAULT
  }
  const { data, readIdx } = pairFieldEntry(e1, e2)
  return pairColorType(
    data.readPairOrientations[readIdx]!,
    data.readInsertSizes[readIdx]!,
    data.insertSizeStats,
  )
}

/** The refName of a displayed region, by its index. */
export type RefNameAt = (displayedRegionIndex: number) => string | undefined

/** Whether a connection's two ends sit in regions of different chromosomes. */
export function crossesChromosomes(
  e1: ReadEntry,
  e2: ReadEntry,
  refNameAt: RefNameAt,
) {
  return (
    e1.displayedRegionIndex !== e2.displayedRegionIndex &&
    refNameAt(e1.displayedRegionIndex) !== refNameAt(e2.displayedRegionIndex)
  )
}

export interface LinkedPair {
  e1: ReadEntry
  e2: ReadEntry
  c: ClassifiedPair
  // The segments this junction skips over — see `ReadConnection`. Carried on
  // the pair rather than folded into `ClassifiedPair`, which answers what the
  // connection IS; this answers what the view is missing of it.
  hiddenSegmentsBetween?: HiddenSegment[]
  // Every on-screen alignment of the read, the pair's own two included.
  segments: readonly ReadEntry[]
}

// Enumerate the connections across all displayed regions: group reads by name,
// then resolve each group into per-mate split junctions + the mate link
// (readGroupConnections owns filtering, read-order sorting, and paired/split
// partitioning). `resolveConnectors` walks it once for both the straight-line
// pass and the connector mark, so the rules that define "a linked pair" live in
// one place.
//
// `canonicalRefName` is what lets a junction report the segments it skipped
// (`hiddenSegmentsBetween`) in the view's own refName spelling. Both emitters
// pass one: the overlay names the skipped loci in its hover, and the
// straight-line pass leaves such a junction to the overlay.
//
// A read past its section's row cap sits on the overflow row `maxY`, at the
// section's bottom edge. A connection to one still draws, ending on that edge,
// while one between two such reads joins nothing in view.
function onDrawnRow({ data, readIdx }: ReadEntry) {
  return data.readYs[readIdx]! < data.maxY
}

export function* iterLinkedPairs(
  laidOutPileupMap: ReadonlyMap<number, LaidOutPileupData>,
  canonicalRefName?: CanonicalRefName,
  refNameAt?: RefNameAt,
): Generator<LinkedPair> {
  for (const [, entries] of groupReadsByName(laidOutPileupMap)) {
    // Pure fast path, NOT a correctness gate — a singleton group yields no
    // connection either way (nothing to chain, and a mate link needs both sides
    // present). It's here because that is the overwhelmingly common group at
    // depth, and skipping it avoids the resolver's dedup Map and its several
    // per-group arrays. Do not grow a branch off this count: which mates are on
    // screen is the mate partition's question, and answering it from an entry
    // count is what once dropped a split read's off-screen mate arc.
    if (entries.length >= 2) {
      for (const {
        e1,
        e2,
        isSplit,
        hiddenSegmentsBetween,
      } of readGroupConnections(entries, canonicalRefName)) {
        if (onDrawnRow(e1) || onDrawnRow(e2)) {
          yield {
            e1,
            e2,
            c: classifyPair(
              e1,
              e2,
              isSplit,
              !!refNameAt && crossesChromosomes(e1, e2, refNameAt),
            ),
            hiddenSegmentsBetween,
            segments: entries,
          }
        }
      }
    }
  }
}

/**
 * Whether a pair's two ends sit on different sub-rows of one molecule that
 * folds back over itself (ADR-290); in chain layout every other pair shares
 * its molecule's row.
 */
export function joinsSubRows({ e1, e2 }: LinkedPair) {
  return (
    isChainData(e1.data) &&
    e1.data.readYs[e1.readIdx] !== e2.data.readYs[e2.readIdx]
  )
}

// The pairs the GPU / Canvas2D straight-line pass draws: normal orientation,
// both ends in one displayed region, no unfetched segment between them, and
// not a join between a stacked molecule's sub-rows, which is an elbow. The
// overlay takes every other pair (`isConnectorMarkPair`), since only it can
// name a hidden-segment junction's loci in a hover or draw an elbow.
export function isGpuLinkedReadLine(pair: LinkedPair): boolean {
  const { e1, e2, c, hiddenSegmentsBetween } = pair
  return (
    c.isNormal &&
    e1.displayedRegionIndex === e2.displayedRegionIndex &&
    !hiddenSegmentsBetween?.length &&
    !joinsSubRows(pair)
  )
}

// Per-region straight-line records for the `isGpuLinkedReadLine` pairs given,
// one map entry per region holding a line, in the shape the renderers consume
// so it spreads straight onto the region's data. Positions are absolute genomic
// uint32 (worker contract); each end carries its own row because mates can sit
// on different rows when sorting is on.
export function linkedReadLinesByRegion(
  pairs: Iterable<LinkedPair>,
): Map<number, LinkedReadLinesUploadData> {
  // Collect raw records first by region, then materialize typed arrays.
  const acc = new Map<
    number,
    {
      positions: number[]
      ys: number[]
      colorTypes: number[]
    }
  >()

  for (const { e1, e2, c } of pairs) {
    const bucket = getOrCreate(acc, e1.displayedRegionIndex, () => ({
      positions: [],
      ys: [],
      colorTypes: [],
    }))
    bucket.positions.push(c.bp1, c.bp2)
    bucket.ys.push(e1.data.readYs[e1.readIdx]!, e2.data.readYs[e2.readIdx]!)
    bucket.colorTypes.push(c.colorType)
  }

  const out = new Map<number, LinkedReadLinesUploadData>()
  for (const [idx, bucket] of acc) {
    out.set(idx, {
      linkedReadLinePositions: Uint32Array.from(bucket.positions),
      linkedReadLineYs: Uint16Array.from(bucket.ys),
      linkedReadLineColorTypes: Uint16Array.from(bucket.colorTypes),
      numLinkedReadLines: bucket.colorTypes.length,
    })
  }
  return out
}
