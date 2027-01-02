import { touchesAny, windowsByRegion } from '@jbrowse/display-kit/keyWindows'

import { ARC_COLOR_INTERCHROM } from '../features/arcs/arcColors.ts'
import {
  connectorEnds,
  connectorInWindows,
} from '../features/linkedReads/connectorFeed.ts'
import { GAP_DELETION } from '../shaders/slang/gap.consts.generated.ts'
import { flooredExonShade } from '../shaders/slang/read.js.generated.ts'
import { interbaseTypeName } from '../shared/types.ts'
import { MAPQ_UNAVAILABLE } from '../shared/util.ts'
import { READ_COLOR_CATEGORY_BY_INDEX } from './colorUtils.ts'

import type {
  PileupLayoutArrays,
  WorkerPileupData,
} from '../RenderAlignmentDataRPC/types.ts'
import type { CrossRegionArc } from '../features/arcs/arcTypes.ts'
import type { ArcsUploadData } from '../features/arcs/types.ts'
import type { JunctionKind } from '../features/junctions/junctionClass.ts'
import type { MergedJunction } from '../features/junctions/junctions.ts'
import type { CigarMarkKind } from '../shared/legendUtils.ts'
import type { ReadColorCategory } from './colorUtils.ts'
import type { KeyWindow } from '@jbrowse/display-kit/keyWindows'

interface ConnectorPair {
  e1: { displayedRegionIndex: number }
  e2: { displayedRegionIndex: number }
  c: { bp1: number; bp2: number; colorType: number }
  hiddenSegmentsBetween?: readonly unknown[]
}

type ByGroup<D> = ReadonlyMap<string, ReadonlyMap<number, D>>

type Reads<K extends keyof WorkerPileupData> = ByGroup<
  Pick<WorkerPileupData, 'readPositions' | K>
>

/** The read-color buckets of the reads that touch a window. */
export function readCategoriesInWindows(
  byGroup: ByGroup<
    Pick<WorkerPileupData, 'readPositions'> & {
      readColorCategories: Uint8Array
    }
  >,
  windows: readonly KeyWindow[],
) {
  const regions = windowsByRegion(windows)
  const present = new Set<ReadColorCategory>()
  for (const map of byGroup.values()) {
    for (const [regionIndex, d] of map) {
      const ranges = regions.get(regionIndex)
      if (ranges) {
        const pos = d.readPositions
        const cats = d.readColorCategories
        for (let i = 0; i < cats.length; i++) {
          if (touchesAny(ranges, pos[i * 2]!, pos[i * 2 + 1]!)) {
            present.add(READ_COLOR_CATEGORY_BY_INDEX[cats[i]!]!)
          }
        }
      }
    }
  }
  return present
}

/**
 * The interbase marks (insertion, soft clip, hard clip), deletions and
 * mismatches inside a window, as the CIGAR type names that label them. Each
 * walk stops at its first find, since the interbase kinds are few and a deep
 * pileup holds millions of mismatches.
 */
export function cigarMarkKindsInWindows(
  byGroup: ByGroup<
    Pick<
      WorkerPileupData,
      | 'interbasePositions'
      | 'interbaseTypes'
      | 'gapPositions'
      | 'gapTypes'
      | 'mismatchPositions'
    >
  >,
  windows: readonly KeyWindow[],
) {
  const regions = windowsByRegion(windows)
  const present = new Set<CigarMarkKind>()
  for (const map of byGroup.values()) {
    for (const [regionIndex, d] of map) {
      const ranges = regions.get(regionIndex)
      if (ranges) {
        const ib = d.interbasePositions
        for (let i = 0; i < ib.length && present.size < 5; i++) {
          if (touchesAny(ranges, ib[i]!, ib[i]! + 1)) {
            present.add(interbaseTypeName(d.interbaseTypes[i]!))
          }
        }
        const gaps = d.gapPositions
        for (let i = 0; i < d.gapTypes.length; i++) {
          if (
            d.gapTypes[i] === GAP_DELETION &&
            touchesAny(ranges, gaps[i * 2]!, gaps[i * 2 + 1]!)
          ) {
            present.add('deletion')
            break
          }
        }
        const mm = d.mismatchPositions
        for (let i = 0; i < mm.length; i++) {
          if (touchesAny(ranges, mm[i]!, mm[i]! + 1)) {
            present.add('mismatch')
            break
          }
        }
      }
    }
  }
  return present
}

/** Whether a window holds an exon of a spliced read drawn wider than it is. */
export function widenedExonsInWindows(
  byGroup: ByGroup<
    Pick<WorkerPileupData, 'segmentPositions' | 'segmentEdgeFlags'>
  >,
  windows: readonly KeyWindow[],
  bpPerPx: number,
) {
  const regions = windowsByRegion(windows)
  let found = false
  for (const map of byGroup.values()) {
    for (const [regionIndex, d] of map) {
      const ranges = regions.get(regionIndex)
      if (ranges) {
        const pos = d.segmentPositions
        const flags = d.segmentEdgeFlags
        for (let i = 0; i < flags.length && !found; i++) {
          const start = pos[i * 2]!
          const end = pos[i * 2 + 1]!
          found =
            flooredExonShade((end - start) / bpPerPx, flags[i]!) < 1 &&
            touchesAny(ranges, start, end)
        }
      }
    }
  }
  return found
}

/** How many pileup rows down the deepest read touching a window sits. */
export function readRowsInWindows(
  byGroup: ByGroup<
    Pick<WorkerPileupData, 'readPositions'> & Pick<PileupLayoutArrays, 'readYs'>
  >,
  windows: readonly KeyWindow[],
) {
  const regions = windowsByRegion(windows)
  let rows = 0
  for (const map of byGroup.values()) {
    for (const [regionIndex, d] of map) {
      const ranges = regions.get(regionIndex)
      if (ranges) {
        const pos = d.readPositions
        const ys = d.readYs
        for (let i = 0; i < ys.length; i++) {
          if (
            ys[i]! >= rows &&
            touchesAny(ranges, pos[i * 2]!, pos[i * 2 + 1]!)
          ) {
            rows = ys[i]! + 1
          }
        }
      }
    }
  }
  return rows
}

/** The MAPQs of the reads that touch a window, as a categorical key lists them. */
export function readMapqsInWindows(
  byGroup: Reads<'readMapqs'>,
  windows: readonly KeyWindow[],
) {
  const regions = windowsByRegion(windows)
  const seen = new Uint8Array(MAPQ_UNAVAILABLE)
  for (const map of byGroup.values()) {
    for (const [regionIndex, d] of map) {
      const ranges = regions.get(regionIndex)
      if (ranges) {
        const pos = d.readPositions
        const mapqs = d.readMapqs
        for (let i = 0; i < mapqs.length; i++) {
          if (touchesAny(ranges, pos[i * 2]!, pos[i * 2 + 1]!)) {
            seen[mapqs[i]!] = 1
          }
        }
      }
    }
  }
  const present = new Set<string>()
  seen.forEach((hit, mapq) => {
    if (hit) {
      present.add(`${mapq}`)
    }
  })
  return present
}

/** The tag or mate values of the reads that touch a window. */
export function readTagValuesInWindows(
  byGroup: Reads<'readTagValues'>,
  windows: readonly KeyWindow[],
) {
  const regions = windowsByRegion(windows)
  const present = new Set<string>()
  for (const map of byGroup.values()) {
    for (const [regionIndex, d] of map) {
      const ranges = regions.get(regionIndex)
      const values = d.readTagValues
      if (ranges) {
        const pos = d.readPositions
        for (let i = 0; i < values.length; i++) {
          if (touchesAny(ranges, pos[i * 2]!, pos[i * 2 + 1]!)) {
            present.add(values[i]!)
          }
        }
      }
    }
  }
  return present
}

/**
 * The modification types of the calls inside a window. A region's walk stops
 * once it has found every type the region carries, since a deep modBAM holds
 * millions of calls and a key has a handful of rows.
 */
export function modificationTypesInWindows(
  byGroup: ByGroup<
    Pick<
      WorkerPileupData,
      'modificationPositions' | 'modificationTypeIndices' | 'modificationTypes'
    >
  >,
  windows: readonly KeyWindow[],
) {
  const regions = windowsByRegion(windows)
  const present = new Set<string>()
  for (const map of byGroup.values()) {
    for (const [regionIndex, d] of map) {
      const ranges = regions.get(regionIndex)
      const types = d.modificationTypes
      if (ranges) {
        const pos = d.modificationPositions
        const typeIdx = d.modificationTypeIndices
        const found = new Set<string>()
        for (let i = 0; i < pos.length && found.size < types.length; i++) {
          if (touchesAny(ranges, pos[i]!, pos[i]! + 1)) {
            found.add(types[typeIdx[i]!]!)
          }
        }
        for (const type of found) {
          present.add(type)
        }
      }
    }
  }
  return present
}

/**
 * The kinds of the chain or collapsed-row overlap intervals touching a window,
 * and, given each lane's `rows` on screen, lying on one of them: a track cut
 * at its height fetched rows it never draws.
 */
export function overlapKindsInWindows(
  byGroup: ByGroup<
    Pick<PileupLayoutArrays, 'overlapPositions' | 'overlapYs' | 'overlapKinds'>
  >,
  windows: readonly KeyWindow[],
  rows?: ReadonlyMap<string, { first: number; last: number }>,
) {
  const regions = windowsByRegion(windows)
  const present = new Set<number>()
  for (const [groupKey, map] of byGroup) {
    const span = rows ? rows.get(groupKey) : { first: 0, last: Infinity }
    if (span) {
      for (const [regionIndex, d] of map) {
        const ranges = regions.get(regionIndex)
        if (ranges) {
          const pos = d.overlapPositions
          for (let i = 0; i < pos.length; i += 2) {
            const y = d.overlapYs[i / 2]!
            if (
              y >= span.first &&
              y <= span.last &&
              touchesAny(ranges, pos[i]!, pos[i + 1]!)
            ) {
              present.add(d.overlapKinds[i / 2]!)
            }
          }
        }
      }
    }
  }
  return present
}

/**
 * The connection color slots drawn in a window: an arc whose span touches
 * one, since its dome crosses the screen whichever feet are on it, a tick at
 * its foot, and an arc between displayed regions as a connector is
 * (`connectorInWindows`), since it crosses the regions between its feet.
 */
export function arcSlotsInWindows(
  {
    byGroup,
    crossRegionByGroup,
  }: {
    byGroup: ByGroup<
      Pick<
        ArcsUploadData,
        | 'numArcs'
        | 'arcX1'
        | 'arcX2'
        | 'arcColorTypes'
        | 'numArcLines'
        | 'arcLinePositions'
      >
    >
    crossRegionByGroup: ReadonlyMap<
      string,
      readonly Pick<
        CrossRegionArc,
        'colorType' | 'p1' | 'p2' | 'p1RegionIndex' | 'p2RegionIndex'
      >[]
    >
  },
  displayedRegions: readonly { refName: string; reversed?: boolean }[],
  windows: readonly KeyWindow[],
) {
  const regions = windowsByRegion(windows)
  const present = new Set<number>()
  for (const map of byGroup.values()) {
    for (const [regionIndex, d] of map) {
      const ranges = regions.get(regionIndex)
      if (ranges) {
        for (let i = 0; i < d.numArcs; i++) {
          const a = d.arcX1[i]!
          const b = d.arcX2[i]!
          if (touchesAny(ranges, Math.min(a, b), Math.max(a, b) + 1)) {
            present.add(d.arcColorTypes[i]!)
          }
        }
        for (let i = 0; i < d.numArcLines; i++) {
          const p = d.arcLinePositions[i]!
          if (touchesAny(ranges, p, p + 1)) {
            present.add(ARC_COLOR_INTERCHROM)
          }
        }
      }
    }
  }
  for (const arcs of crossRegionByGroup.values()) {
    for (const arc of arcs) {
      const ends = {
        region: arc.p1RegionIndex,
        x: arc.p1.bp,
        x2Region: arc.p2RegionIndex,
        x2: arc.p2.bp,
      }
      if (connectorInWindows(ends, displayedRegions, windows)) {
        present.add(arc.colorType)
      }
    }
  }
  return present
}

/**
 * What the connectors drawn in a window key: the class color types of those
 * painted in their class color, and whether any junction through a region
 * not shown is drawn (`throughHidden`), which paints its own color in place
 * of its class's. The straight-line pass's pairs and the overlay's count, each
 * by the rule the drawn connectors and the tables share
 * (`connectorInWindows`), so one crossing a window with both ends off screen
 * still keys.
 */
export function connectorKeyInWindows(
  connectorsByGroup: ReadonlyMap<
    string,
    {
      linePairs: readonly ConnectorPair[]
      overlayPairs: readonly ConnectorPair[]
    }
  >,
  displayedRegions: readonly { refName: string; reversed?: boolean }[],
  windows: readonly KeyWindow[],
) {
  const colorTypes = new Set<number>()
  let throughHidden = false
  const add = (pair: ConnectorPair) => {
    const ends = connectorEnds(pair, displayedRegions)
    if (ends && connectorInWindows(ends, displayedRegions, windows)) {
      if (pair.hiddenSegmentsBetween?.length) {
        throughHidden = true
      } else {
        colorTypes.add(pair.c.colorType)
      }
    }
  }
  for (const { linePairs, overlayPairs } of connectorsByGroup.values()) {
    linePairs.forEach(add)
    overlayPairs.forEach(add)
  }
  return { colorTypes, throughHidden }
}

/**
 * Whether a junction's span touches a window on its reference, or for a join
 * between two references, whether a window holds either foot.
 */
export function junctionInWindows(
  junction: Pick<MergedJunction, 'refName' | 'start' | 'endRefName' | 'end'>,
  windows: readonly KeyWindow[],
) {
  const { refName, start, endRefName, end } = junction
  const holds = (w: KeyWindow, name: string, bp: number) =>
    w.refName === name && bp >= w.start && bp <= w.end
  return windows.some(w =>
    endRefName === refName
      ? w.refName === refName && start < w.end && end > w.start
      : holds(w, refName, start) || holds(w, endRefName, end),
  )
}

/**
 * The splice junction strands and the other junction kinds a junctions key
 * rows: those of the junctions touching a window. Only a splice has a
 * transcript strand.
 */
export function junctionKeyOf(
  junctions: Iterable<
    Pick<
      MergedJunction,
      'refName' | 'start' | 'endRefName' | 'end' | 'strand' | 'kind'
    >
  >,
  windows: readonly KeyWindow[],
) {
  const strands = new Set<number>()
  const kinds = new Set<JunctionKind>()
  for (const j of junctions) {
    if (junctionInWindows(j, windows)) {
      if (j.kind === 'splice') {
        strands.add(j.strand)
      } else {
        kinds.add(j.kind)
      }
    }
  }
  return { strands, kinds }
}

/**
 * The insert-size band every region touching a window classifies by, which a
 * key can state in bp; undefined where a region has none or two disagree.
 */
export function insertSizeBandInWindows(
  byGroup: ByGroup<Pick<WorkerPileupData, 'insertSizeStats'>>,
  windows: readonly KeyWindow[],
) {
  const regions = windowsByRegion(windows)
  const bands = new Map<string, { lower: number; upper: number }>()
  let unsampled = false
  for (const map of byGroup.values()) {
    for (const [regionIndex, { insertSizeStats }] of map) {
      if (regions.has(regionIndex)) {
        if (insertSizeStats) {
          bands.set(
            `${insertSizeStats.lower}:${insertSizeStats.upper}`,
            insertSizeStats,
          )
        } else {
          unsampled = true
        }
      }
    }
  }
  return bands.size === 1 && !unsampled ? [...bands.values()][0] : undefined
}
