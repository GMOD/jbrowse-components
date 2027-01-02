import {
  classifyConnection,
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

import { pickRows, rowEnd } from './util.ts'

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

/** Where each row places a bp, its width and its zoom. */
export interface RowPlacer {
  layouts: { width: number; bpPerPx: number }[]
  getX: (
    level: number,
    refName: string,
    coord: number,
  ) => ReturnType<typeof placeOnRow>
}

/**
 * A connection with both ends laid out, before any pan or zoom picks between
 * the rows that hold an end.
 */
export interface LaidOutConnection extends ClassifiedConnection {
  connection: ReadConnection<ReadEntry>
  /** the read chain it belongs to, so a hover can emphasize the whole route */
  chainIndex: number
  /** each end's read, once per row that lays it out */
  copies1: ReadEntry[]
  copies2: ReadEntry[]
}

export function layOutConnections(
  chains: ReadChain[],
  entryLayouts: ReadonlyMap<ReadEntry, LayoutRecord>,
  rows: Pick<ConnectorRow, 'minimized'>[],
): LaidOutConnection[] {
  return chains.flatMap(({ entries, connections }, chainIndex) => {
    const drawable = entries.filter(
      e => entryLayouts.has(e) && !rows[e.level]?.minimized,
    )
    const copiesOf = (read: ReadEntry) =>
      drawable.filter(e => readKeyAt(e) === readKeyAt(read))
    return connections.flatMap(connection => {
      const copies1 = copiesOf(connection.e1)
      const copies2 = copiesOf(connection.e2)
      return copies1.length > 0 && copies2.length > 0
        ? [
            {
              ...classifyConnection(connection),
              connection,
              chainIndex,
              copies1,
              copies2,
            },
          ]
        : []
    })
  })
}

function inSeveralRows(copies: ReadEntry[]) {
  return copies.some(e => e.level !== copies[0]!.level)
}

function rowEnds(
  copies: ReadEntry[],
  bp: number,
  { layouts, getX }: RowPlacer,
) {
  return copies.flatMap((e, index) => {
    const placed = getX(e.level, e.refName, bp)
    return placed
      ? [{ index, ...rowEnd(e.level, placed, layouts[e.level]!) }]
      : []
  })
}

function hasRowChoice({ copies1, copies2 }: LaidOutConnection) {
  return inSeveralRows(copies1) || inSeveralRows(copies2)
}

/**
 * For each connection with an end several rows hold, in order, which copy each
 * of its two ends is drawn from. `rowPlacer` reads every row's scroll and zoom,
 * so it is called only where some connection has the choice.
 */
export function pickCopies(
  connections: LaidOutConnection[],
  rowPlacer: () => RowPlacer,
) {
  const choices = connections.filter(hasRowChoice)
  if (choices.length === 0) {
    return []
  }
  const rows = rowPlacer()
  return choices.flatMap(({ copies1, copies2, bp1, bp2 }) => {
    const pair = pickRows(
      rowEnds(copies1, bp1, rows),
      rowEnds(copies2, bp2, rows),
    )
    return pair ? [pair[0].index, pair[1].index] : [0, 0]
  })
}

export interface PlacedConnection extends LaidOutConnection {
  c1: LayoutRecord
  c2: LayoutRecord
}

/** Each connection drawn from the copies `pickCopies` chose for its ends. */
export function placeConnections(
  connections: LaidOutConnection[],
  entryLayouts: ReadonlyMap<ReadEntry, LayoutRecord>,
  picks: number[],
): PlacedConnection[] {
  let next = 0
  return connections.map(laidOut => {
    const { copies1, copies2 } = laidOut
    const chosen = hasRowChoice(laidOut)
    const e1 = copies1[chosen ? picks[next++]! : 0]!
    const e2 = copies2[chosen ? picks[next++]! : 0]!
    return {
      ...laidOut,
      connection: { ...laidOut.connection, e1, e2 },
      c1: entryLayouts.get(e1)!,
      c2: entryLayouts.get(e2)!,
    }
  })
}

/** What every curve of one read chain shares, so they light as one. */
export function chainEmphasisGroup(chainIndex: number) {
  return `chain-${chainIndex}`
}

/** The chain holding one of `readIds`, where the overlay draws any of it. */
export function drawnChainIndex(
  readIds: readonly string[],
  drawn: PlacedConnection[],
  chains: ReadChain[],
) {
  const index = chains.findIndex(c =>
    c.entries.some(e => readIds.includes(readIdOf(e))),
  )
  return drawn.some(c => c.chainIndex === index) ? index : undefined
}

/** A pileup that links its own reads already draws the connections inside it. */
export function isOverlayConnection(
  { connection: { e1, e2 } }: PlacedConnection,
  rows: Pick<ConnectorRow, 'linksReads'>[],
) {
  return e1.level !== e2.level || !rows[e1.level]?.linksReads
}
