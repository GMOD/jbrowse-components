import {
  classifyConnection,
  connectionEndpoints,
  svSignalTier,
  flagsOf,
  isConcordantPairRead,
  pairFieldEntry,
  readGroupConnections,
  readIdAt,
  readNameAt,
} from '@jbrowse/alignments-core'
import { canonicalAdapterRefName } from '@jbrowse/core/util'
import { THROUGH_HIDDEN_LABEL } from '@jbrowse/sv-core'

import { isLevelPairMinimized, pickRowPair } from './util.ts'

import type { ConnectorRow, LayoutRecord } from './types.ts'
import type { RefNameCanonicalizer, placeOnRow } from './util.ts'
import type {
  ClassifiedConnection,
  ConnectionReadArrays,
  ReadConnection,
  ReadIdentity,
  ReadNames,
} from '@jbrowse/alignments-core'
import type { JBrowsePalette } from '@jbrowse/core/ui/palette'

export interface OverlayReadArrays
  extends ConnectionReadArrays, ReadIdentity, ReadNames {
  readCategoryBits: Uint8Array
}

/** What the split view reads off an alignments display in one of its rows. */
export interface ReadSource {
  readArraysByGroup: ReadonlyMap<string, ReadonlyMap<number, OverlayReadArrays>>
  loadedRegions: {
    get: (displayedRegionIndex: number) => { refName: string } | undefined
  }
  readLayoutRecord: (
    groupKey: string,
    displayedRegionIndex: number,
    idx: number,
  ) => LayoutRecord | undefined
  /** how the display's own connectors paint a connection, in `theme` */
  connectorStylerIn: (theme: JBrowsePalette) => ConnectorStyler
}

/**
 * A connection's color and key label, and how its ends relate where its
 * color is a split class.
 */
export interface ConnectionStyle {
  color: string
  label: string
  relation?: string
}

/**
 * A connection's style where it joins two segments of a read across
 * `hiddenSegments` the view never fetched: the `readThroughHidden` neutral
 * and its label in place of its class's, keeping how its ends relate.
 */
export function throughHiddenStyle(
  style: ConnectionStyle,
  hiddenSegments: readonly unknown[] | undefined,
  theme: Pick<JBrowsePalette, 'readThroughHidden'>,
) {
  return hiddenSegments?.length
    ? { ...style, color: theme.readThroughHidden, label: THROUGH_HIDDEN_LABEL }
    : style
}

/** A connection's style, as the display that holds `e1` paints it. */
export type ConnectorStyler = (
  e1: ReadEntry,
  e2: ReadEntry,
  isSplit: boolean,
  crossesChromosomes: boolean,
) => ConnectionStyle

export interface ReadEntry {
  level: number
  groupKey: string
  displayedRegionIndex: number
  refName: string
  data: OverlayReadArrays
  readIdx: number
}

/** One read name's segments across every row, and what connects them. */
export interface ReadChain {
  entries: ReadEntry[]
  connections: ReadConnection<ReadEntry>[]
}

// The `svSignal` definition the read filter and the sort use (ADR-229), read
// by read rather than by chain: the filter keeps a split read's concordant
// mate, but a curve to it would show no rearrangement.
export function isEvidenceRead(data: OverlayReadArrays, i: number) {
  return svSignalTier(data.readCategoryBits[i]!) > 0
}

// A junction is always evidence; a mate link only for a pair the aligner did
// not call concordant, so two split mates of a proper pair draw their
// junctions and no link between them.
function isEvidenceLink(c: ReadConnection<ReadEntry>) {
  const src = pairFieldEntry(c.e1, c.e2)
  return (
    c.isSplit ||
    !isConcordantPairRead(
      flagsOf(src),
      src.data.readPairOrientations[src.readIdx]!,
    )
  )
}

function readKeyAt(e: ReadEntry) {
  return e.data.readKeys[e.readIdx]
}

export function readIdOf(e: ReadEntry) {
  return readIdAt(e.data, e.readIdx) ?? ''
}

export function readNameOf(e: ReadEntry) {
  return readNameAt(e.data, e.readIdx)
}

export function readSpanOf(e: ReadEntry) {
  return {
    start: e.data.readPositions[e.readIdx * 2]!,
    end: e.data.readPositions[e.readIdx * 2 + 1]!,
  }
}

/**
 * The SV evidence reads across every row, grouped by read name and resolved
 * into split junctions and mate links.
 */
export function buildReadChains(
  sources: (ReadSource | undefined)[],
  assemblies: (RefNameCanonicalizer | undefined)[],
): ReadChain[] {
  const byName = new Map<string, ReadEntry[]>()
  for (const [level, source] of sources.entries()) {
    for (const [groupKey, byRegion] of source?.readArraysByGroup ?? []) {
      for (const [displayedRegionIndex, data] of byRegion) {
        const refName = source!.loadedRegions.get(displayedRegionIndex)?.refName
        if (refName !== undefined) {
          for (let i = 0; i < data.readKeys.length; i++) {
            const name = isEvidenceRead(data, i) ? readNameAt(data, i) : ''
            if (name) {
              const entry = {
                level,
                groupKey,
                displayedRegionIndex,
                refName,
                data,
                readIdx: i,
              }
              const entries = byName.get(name)
              if (entries) {
                entries.push(entry)
              } else {
                byName.set(name, [entry])
              }
            }
          }
        }
      }
    }
  }
  const chains: ReadChain[] = []
  for (const entries of byName.values()) {
    if (entries.length >= 2) {
      const assembly = assemblies[entries[0]!.level]
      const connections = readGroupConnections(entries, refName =>
        canonicalAdapterRefName(assembly, refName),
      ).filter(isEvidenceLink)
      if (connections.length > 0) {
        chains.push({ entries, connections })
      }
    }
  }
  return chains
}

interface BlockSpan {
  refName: string
  start: number
  end: number
}

/**
 * Each on-screen chain entry's layout rect in its own row's display. A read in
 * the display's prefetch margin has a layout too, but no place in the panel.
 */
export function layoutReadChains(
  chains: ReadChain[],
  sources: (ReadSource | undefined)[],
  blocksByLevel: BlockSpan[][],
) {
  const layouts = new Map<ReadEntry, LayoutRecord>()
  const onScreen = (e: ReadEntry) => {
    const { start, end } = readSpanOf(e)
    return !!blocksByLevel[e.level]?.some(
      b => b.refName === e.refName && b.start < end && start < b.end,
    )
  }
  for (const { entries } of chains) {
    for (const e of entries.filter(onScreen)) {
      const layout = sources[e.level]?.readLayoutRecord(
        e.groupKey,
        e.displayedRegionIndex,
        e.readIdx,
      )
      if (layout) {
        layouts.set(e, layout)
      }
    }
  }
  return layouts
}

/** Where each row places a bp, and its width: the overlay's per-row geometry. */
export interface RowPlacer {
  layouts: { width: number }[]
  getX: (
    level: number,
    refName: string,
    coord: number,
  ) => ReturnType<typeof placeOnRow>
}

/**
 * Each connection's two ends as indexes into its chain's entries, per chain. A
 * read two rows both lay out is an entry in each, and one read can leave by
 * its two ends in different rows. `undefined` where an end lies in no row.
 */
export function pickConnectionEntries(
  chains: ReadChain[],
  entryLayouts: ReadonlyMap<ReadEntry, LayoutRecord>,
  { layouts, getX }: RowPlacer,
) {
  return chains.map(({ entries, connections }) => {
    const copiesOf = (read: ReadEntry, bp: number) =>
      entries.flatMap((e, index) => {
        const placed =
          readKeyAt(e) === readKeyAt(read) && entryLayouts.has(e)
            ? getX(e.level, e.refName, bp)
            : undefined
        return placed
          ? [
              {
                index,
                level: e.level,
                x: placed.x,
                width: layouts[e.level]!.width,
              },
            ]
          : []
      })
    return connections.map(connection => {
      const { bp1, bp2 } = connectionEndpoints(connection)
      return pickRowPair(
        copiesOf(connection.e1, bp1),
        copiesOf(connection.e2, bp2),
      )?.map(end => end.index)
    })
  })
}

export interface PlacedConnection extends ClassifiedConnection {
  connection: ReadConnection<ReadEntry>
  /** the read chain it belongs to, so a hover can emphasize the whole route */
  chainIndex: number
  c1: LayoutRecord
  c2: LayoutRecord
}

/** The connections both of whose ends lie in a row, in the rows picked. */
export function placeConnections(
  chains: ReadChain[],
  entryLayouts: ReadonlyMap<ReadEntry, LayoutRecord>,
  picks: ReturnType<typeof pickConnectionEntries>,
): PlacedConnection[] {
  return chains.flatMap(({ entries, connections }, chainIndex) =>
    connections.flatMap((resolved, i) => {
      const [i1, i2] = picks[chainIndex]![i] ?? []
      if (i1 === undefined || i2 === undefined) {
        return []
      }
      const connection = { ...resolved, e1: entries[i1]!, e2: entries[i2]! }
      return [
        {
          ...classifyConnection(connection),
          connection,
          chainIndex,
          c1: entryLayouts.get(connection.e1)!,
          c2: entryLayouts.get(connection.e2)!,
        },
      ]
    }),
  )
}

/**
 * Whether the overlay draws a connection: neither row is minimized, and a
 * pileup that links its own reads already draws the ones inside it.
 */
export function isOverlayConnection(
  { connection: { e1, e2 } }: PlacedConnection,
  rows: ConnectorRow[],
) {
  return (
    !isLevelPairMinimized(rows, e1.level, e2.level) &&
    !(e1.level === e2.level && rows[e1.level]?.linksReads)
  )
}
