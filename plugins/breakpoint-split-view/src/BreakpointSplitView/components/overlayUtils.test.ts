import { PAIR_DIRECTION_NUM } from '@jbrowse/alignments-core'
import { SimpleFeature } from '@jbrowse/core/util'
import { types } from '@jbrowse/mobx-state-tree'
import { waitFor } from '@testing-library/react'

import {
  isOverlayConnection,
  layOutConnections,
  pickCopies,
  placeConnections,
} from '../readChains.ts'
import {
  alignmentWidgetOpener,
  buildJunctionPath,
  chainHighlightRects,
} from './overlayUtils.tsx'

import type { ReadChain, ReadEntry } from '../readChains.ts'
import type { ConnectorRow, LayoutRecord, OverlayLevel } from '../types.ts'
import type { Feature } from '@jbrowse/core/util'
import type { ViewLayout } from '@jbrowse/core/util/Base1DUtils'

const row: ConnectorRow = { minimized: false, linksReads: false }

describe('chainHighlightRects', () => {
  const entry = (
    id: string,
    refName: string,
    level: number,
    displayedRegionIndex = 0,
  ): ReadEntry => ({
    level,
    groupKey: '',
    displayedRegionIndex,
    refName,
    data: {
      readKeys: [id],
    } as unknown as ReadEntry['data'],
    readIdx: 0,
  })
  const level = (yOffset: number): OverlayLevel => ({
    yOffset,
    height: 100,
    stickyTop: 0,
    scrollTop: 0,
    offsetPx: 0,
  })
  const layout = (refName: string): ViewLayout => ({
    displayedRegions: [
      { refName, start: 0, end: 1000, assemblyName: 'volvox' },
    ],
    bpPerPx: 1,
    offsetPx: 0,
    width: 500,
    minimumBlockWidth: 3,
  })
  const a = entry('a', 'chr1', 0)
  const b = entry('b', 'chr2', 1)
  const c = entry('c', 'chr3', 2)
  const ctx = {
    rows: [row, row, row],
    levels: [level(0), level(200), level(400)],
    layouts: [layout('chr1'), layout('chr2'), layout('chr3')],
    entryLayouts: new Map<ReadEntry, LayoutRecord>([
      [a, [10, 5, 60, 15]],
      [b, [20, 5, 70, 15]],
      [c, [30, 5, 80, 15]],
    ]),
  }

  test('boxes every panel a multi-hop read visits', () => {
    expect(chainHighlightRects({ ...ctx, entries: [a, b, c] })).toEqual([
      { key: '0-0-a', x: 10, y: 5, width: 50, height: 10 },
      { key: '1-0-b', x: 20, y: 205, width: 50, height: 10 },
      { key: '2-0-c', x: 30, y: 405, width: 50, height: 10 },
    ])
  })

  test('a minimized level contributes no box', () => {
    const rects = chainHighlightRects({
      ...ctx,
      rows: [row, { ...row, minimized: true }, row],
      entries: [a, b],
    })
    expect(rects.map(r => r.key)).toEqual(['0-0-a'])
  })

  test('a segment with no layout rect is left out', () => {
    const rects = chainHighlightRects({
      ...ctx,
      entries: [a, entry('d', 'chr2', 1)],
    })
    expect(rects.map(r => r.key)).toEqual(['0-0-a'])
  })

  // A read two overlapping windows of one panel both fetched is in the chain
  // once per window, and the two boxes need two keys.
  test('one record fetched by two windows boxes twice under distinct keys', () => {
    const again = entry('a', 'chr1', 0, 1)
    const rects = chainHighlightRects({
      ...ctx,
      entryLayouts: new Map<ReadEntry, LayoutRecord>([
        [a, [10, 5, 60, 15]],
        [again, [10, 5, 60, 15]],
      ]),
      entries: [a, again],
    })
    expect(rects.map(r => r.key)).toEqual(['0-0-a', '0-1-a'])
  })
})

describe('isOverlayConnection', () => {
  function drawnConnections(
    chains: ReadChain[],
    entryLayouts: ReadonlyMap<ReadEntry, LayoutRecord>,
    rows: ConnectorRow[],
  ) {
    const connections = layOutConnections(chains, entryLayouts, rows)
    const picks = pickCopies(connections, () => ({
      layouts: rows.map(() => ({ width: 1000, bpPerPx: 1 })),
      getX: (_level, _refName, x) => ({ x, reversed: false }),
    }))
    return placeConnections(connections, entryLayouts, picks).filter(c =>
      isOverlayConnection(c, rows),
    )
  }
  let reads = 0
  const entry = (
    refName: string,
    strand: number,
    level: number,
    orientation = 0,
    interchrom = 0,
  ): ReadEntry => ({
    level,
    groupKey: '',
    displayedRegionIndex: 0,
    refName,
    data: {
      readKeys: [`read${reads++}`],
      readPositions: Uint32Array.from([100, 200]),
      readFlags: Uint16Array.from([0]),
      readStrands: Int8Array.from([strand]),
      readInterchrom: Uint8Array.from([interchrom]),
      readPairOrientations: Uint8Array.from([orientation]),
    } as unknown as ReadEntry['data'],
    readIdx: 0,
  })
  const rows: ConnectorRow[] = [{ ...row, linksReads: true }, row]
  const kinds = (
    pairs: [ReadEntry, ReadEntry][],
    isSplit = true,
    drawnRows = rows,
  ) =>
    drawnConnections(
      pairs.map(([e1, e2]) => ({
        entries: [e1, e2],
        connections: [{ e1, e2, isSplit }],
      })),
      new Map(pairs.flat().map(e => [e, [0, 0, 0, 0] as LayoutRecord])),
      drawnRows,
    ).map(c => c.kind)

  test('a split junction takes its strands, on any pair of chromosomes', () => {
    expect(
      kinds([
        [entry('chr1', 1, 0), entry('chr1', -1, 1)],
        [entry('chr1', 1, 0), entry('chr2', 1, 1)],
      ]),
    ).toEqual(['splitInverted', 'splitSameStrand'])
  })

  test('drops an intra-view link only where the pileup links its own reads', () => {
    expect(kinds([[entry('chr1', 1, 0), entry('chr1', 1, 0)]])).toEqual([])
    expect(kinds([[entry('chr1', 1, 1), entry('chr1', 1, 1)]])).toEqual([
      'splitSameStrand',
    ])
  })

  test('a mate link takes its pair orientation, or inter-chromosomal ahead of it', () => {
    expect(
      kinds(
        [[entry('chr1', 1, 0, PAIR_DIRECTION_NUM.RL), entry('chr1', -1, 1)]],
        false,
      ),
    ).toEqual(['pairRL'])
    expect(
      kinds(
        [
          [
            entry('chr1', 1, 0, PAIR_DIRECTION_NUM.LR, 1),
            entry('chr2', -1, 1, PAIR_DIRECTION_NUM.LR, 1),
          ],
        ],
        false,
      ),
    ).toEqual(['interchrom'])
  })

  test('a connection touching a minimized row is not drawn', () => {
    expect(
      kinds([[entry('chr1', 1, 0), entry('chr2', 1, 1)]], true, [
        rows[0]!,
        { ...row, minimized: true },
      ]),
    ).toEqual([])
  })

  test('a read laid out in no row draws nothing', () => {
    const e1 = entry('chr1', 1, 0)
    const e2 = entry('chr2', 1, 1)
    expect(
      drawnConnections(
        [{ entries: [e1, e2], connections: [{ e1, e2, isSplit: true }] }],
        new Map([[e1, [0, 0, 0, 0] as LayoutRecord]]),
        rows,
      ),
    ).toEqual([])
  })
})

describe('buildJunctionPath', () => {
  // A deletion: its start keeps the sequence to its left, its end the
  // sequence to its right, so the feet point outward and the curve leaves
  // each end toward the other.
  const start = { x: 50, y: 100, tick: 30, keeps: -1, reversed: false }
  const end = { x: 150, y: 100, tick: 170, keeps: 1, reversed: false }

  function controls(path: string) {
    const [, c] = /C ([^C]*) \S+ \S+ L/.exec(path)!
    return c!.split(' ').map(Number)
  }

  test('feet run from each tick to its end', () => {
    const path = buildJunctionPath(start, end)
    expect(path.startsWith('M 30 100 L 50 100 C')).toBe(true)
    expect(path.endsWith('150 100 L 170 100')).toBe(true)
  })

  test('ends on different rows join with a straight line between their feet', () => {
    expect(buildJunctionPath(start, { ...end, y: 300 })).toBe(
      'M 30 100 L 50 100 L 150 300 L 170 300',
    )
  })

  test('a pair on one row leaves each end on the side it joins, and bows over the row', () => {
    const [c1x, c1y, c2x, c2y] = controls(buildJunctionPath(start, end))
    expect(c1x).toBeGreaterThan(50)
    expect(c2x).toBeLessThan(150)
    expect(c1y).toBeLessThan(100)
    expect(c2y).toBeLessThan(100)
  })

  test('a reversed region mirrors the side an end leaves from', () => {
    const [c1x] = controls(buildJunctionPath({ ...start, reversed: true }, end))
    expect(c1x).toBeLessThan(50)
  })
})

test('a read curve click opens the pair widget with each read on its own row view and track', async () => {
  const Display = types.model('LinearAlignmentsDisplay', {}).actions(() => ({
    async withFeatureById(id: string, onFeat: (feat: Feature) => void) {
      onFeat(
        new SimpleFeature({ uniqueId: id, refName: 'ctgA', start: 1, end: 2 }),
      )
    },
  }))
  const Row = types
    .model('Row', {
      width: 800,
      track: types.model('Track', {
        configuration: types.frozen({ trackId: 'reads' }),
        display: Display,
      }),
    })
    .actions(() => ({ setWidth() {} }))
  const root = types
    .model({
      rows: types.array(Row),
      configuration: types.frozen({}),
      rpcManager: types.frozen({}),
    })
    .create({ rows: [{ track: { display: {} } }, { track: { display: {} } }] })
  const [row1, row2] = root.rows
  const addWidget = jest.fn((..._args: unknown[]) => ({}))
  const entry = (level: number, id: string): ReadEntry => ({
    level,
    groupKey: '',
    displayedRegionIndex: 0,
    refName: 'ctgA',
    data: { readKeys: [id] } as unknown as ReadEntry['data'],
    readIdx: 0,
  })
  const session = { addWidget, showWidget: () => {} } as unknown as Parameters<
    typeof alignmentWidgetOpener
  >[0]
  alignmentWidgetOpener(
    session,
    root.rows.map(row => ({
      displays: [row.track.display],
    })) as unknown as Parameters<typeof alignmentWidgetOpener>[1],
    entry(0, 'r1'),
    entry(1, 'r2'),
  )()
  await waitFor(() => {
    expect(addWidget).toHaveBeenCalledWith(
      'BreakpointAlignmentsWidget',
      'breakpointAlignments',
      {
        read1: {
          featureData: expect.objectContaining({ uniqueId: 'r1' }),
          view: row1,
          track: row1!.track,
        },
        read2: {
          featureData: expect.objectContaining({ uniqueId: 'r2' }),
          view: row2,
          track: row2!.track,
        },
      },
    )
  })
})
