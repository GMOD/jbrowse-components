import v8 from 'node:v8'
import vm from 'node:vm'

import { makePileupDataResult } from '../RenderAlignmentDataRPC/pileupData.fixture.ts'
import {
  MIN_FIT_ROWS,
  buildLaidOutByGroup,
  ceilingCap,
  fitGroupMaxRows,
  groupMaxY,
  groupRowCaps,
  layoutGroupsToViewport,
  reclaimFitRows,
} from './groupLayout.ts'

import type {
  WorkerPileupData,
  RowCap,
} from '../RenderAlignmentDataRPC/types.ts'
import type {
  GroupLayoutContext,
  LaidOutByGroup,
  GroupSize,
} from './groupLayout.ts'

v8.setFlagsFromString('--expose-gc')
const runGc: () => void = vm.runInNewContext('gc')

// One pass can miss an object a stale stack slot or a background compile still
// holds. A leak outlives every pass.
const isFreed = async (ref: WeakRef<object>) => {
  for (let i = 0; i < 20 && ref.deref(); i++) {
    await new Promise(resolve => setTimeout(resolve, i))
    runGc()
  }
  return ref.deref() === undefined
}

// Two reads at the same position, so any real layout pass stacks them on rows 0
// and 1. One region, one group.
type ReadContext = Extract<GroupLayoutContext, { unit: 'read' }>

function overlappingReadsContext(): ReadContext {
  return {
    order: [{ key: 'g', label: 'g' }],
    rawByGroup: new Map([
      [
        'g',
        new Map([
          [
            0,
            makePileupDataResult({
              readPositions: new Uint32Array([100, 200, 100, 200]),
            }),
          ],
        ]),
      ],
    ]),
    unit: 'read',
    sortColumn: undefined,
    showSoftClips: false,
    layoutOrder: 'position' as const,
    regions: new Map([[0, { refName: 'ctgA', start: 0, end: 1000 }]]),
    collapseSections: false,
  }
}

// These two exercise the placement, not the cap policy, so any cap will do —
// `ceilingCap` because an ungrouped lane's is the one it would really get.
const cap = ceilingCap

function readYsOf(byGroup: LaidOutByGroup) {
  return [...(byGroup.get('g')?.get(0)?.readYs ?? [])]
}

test('buildLaidOutByGroup: places overlapping reads on their own rows', () => {
  const laid = buildLaidOutByGroup(overlappingReadsContext(), cap(100))
  expect(readYsOf(laid)).toEqual([0, 1])
  expect(groupMaxY(laid.get('g')!)).toBe(2)
})

// The label chip's chevron leaves a lane drawing its coverage band and no pileup,
// so `sections` reads its maxY as 0 however it was laid out. Placing the rows
// anyway spent a packing pass and `cloneWithLayout`'s per-base Y arrays on a band
// 0px tall — the same work `layoutGroupRowCounts` exists to skip.
test('buildLaidOutByGroup: a coverage-only lane is not laid out at all', () => {
  const laid = buildLaidOutByGroup(
    overlappingReadsContext(),
    cap(100),
    undefined,
    new Set(['g']),
  )
  expect(readYsOf(laid)).toEqual([0, 0])
  expect(groupMaxY(laid.get('g')!)).toBe(0)
})

test('fitGroupMaxRows: splits the post-overhead height evenly across groups', () => {
  // 1000px height, 2 groups, 100px of overhead between them => (1000 - 100)/2 =
  // 450px per group / 10px rows = 45 rows.
  expect(
    fitGroupMaxRows({
      height: 1000,
      visibleGroupCount: 2,
      rowHeight: 10,
      totalOverhead: 100,
      maxRows: 1000,
    }),
  ).toEqual({ rows: 45, source: 'budget' })
})

test('fitGroupMaxRows: never exceeds the display-wide cap', () => {
  expect(
    fitGroupMaxRows({
      height: 100000,
      visibleGroupCount: 2,
      rowHeight: 10,
      totalOverhead: 0,
      maxRows: 30,
    }),
    // and says so, which is what stops the label chip offering an expand that
    // would bank the very cap that clipped the lane
  ).toEqual({ rows: 30, source: 'ceiling' })
})

test('fitGroupMaxRows: floors to MIN_FIT_ROWS when the slice is tiny', () => {
  // Many groups / small viewport (8 groups, 45px each) => slice goes negative;
  // floor keeps a few rows (the stack then overflows and scrolls).
  expect(
    fitGroupMaxRows({
      height: 200,
      visibleGroupCount: 8,
      rowHeight: 10,
      totalOverhead: 360,
      maxRows: 1000,
    }),
  ).toEqual({ rows: MIN_FIT_ROWS, source: 'budget' })
})

test('fitGroupMaxRows: a collapsed group hands its pileup slice to the rest', () => {
  // 3 groups reserving 50px each (collapsed ones still show coverage), so
  // 1000 - 150 = 850px of pileup budget. With one group collapsed it divides
  // across the 2 still drawing => 425px / 10px = 42 rows (vs 283 -> 28 when all
  // three share it).
  expect(
    fitGroupMaxRows({
      height: 1000,
      visibleGroupCount: 3,
      rowHeight: 10,
      totalOverhead: 150,
      maxRows: 1000,
    }),
  ).toEqual({ rows: 28, source: 'budget' })
  expect(
    fitGroupMaxRows({
      height: 1000,
      visibleGroupCount: 2,
      rowHeight: 10,
      totalOverhead: 150,
      maxRows: 1000,
    }),
  ).toEqual({ rows: 42, source: 'budget' })
})

test('fitGroupMaxRows: all groups collapsed never divides by zero', () => {
  // No pileup is drawn, so the cap is irrelevant, but the math must stay finite.
  expect(
    fitGroupMaxRows({
      height: 1000,
      visibleGroupCount: 0,
      rowHeight: 10,
      totalOverhead: 150,
      maxRows: 60,
    }),
  ).toEqual({ rows: 60, source: 'ceiling' })
})

test('reclaimFitRows: sparse groups donate unused rows to truncated ones', () => {
  // cap 45. Group a fit in 5 rows (40 spare), b in 15 (30 spare), c truncated.
  // 70 spare -> one recipient c -> cap 45 + 70 = 115.
  expect(
    reclaimFitRows({
      outcomes: [
        { key: 'a', usedRows: 5, truncated: false },
        { key: 'b', usedRows: 15, truncated: false },
        { key: 'c', usedRows: 45, truncated: true },
      ],
      defaultMaxRows: 45,
      maxRows: 1000,
    }),
  ).toEqual(new Map([['c', { rows: 115, source: 'budget' }]]))
})

test('reclaimFitRows: spare splits evenly across multiple truncated groups', () => {
  // 60 spare from a, split across two truncated (b, c) => +30 each.
  expect(
    reclaimFitRows({
      outcomes: [
        { key: 'a', usedRows: 40, truncated: false },
        { key: 'b', usedRows: 100, truncated: true },
        { key: 'c', usedRows: 100, truncated: true },
      ],
      defaultMaxRows: 100,
      maxRows: 1000,
    }),
  ).toEqual(
    new Map([
      ['b', { rows: 130, source: 'budget' }],
      ['c', { rows: 130, source: 'budget' }],
    ]),
  )
})

test('reclaimFitRows: never raises a recipient past the global cap', () => {
  expect(
    reclaimFitRows({
      outcomes: [
        { key: 'a', usedRows: 0, truncated: false },
        { key: 'b', usedRows: 45, truncated: true },
      ],
      defaultMaxRows: 45,
      maxRows: 50,
    }),
    // Raised as far as the ceiling, and now labelled by it: a lane pinned there
    // has nothing left for an expand to give it.
  ).toEqual(new Map([['b', { rows: 50, source: 'ceiling' }]]))
})

test('reclaimFitRows: no second pass when nothing can move', () => {
  // No truncated recipient.
  expect(
    reclaimFitRows({
      outcomes: [
        { key: 'a', usedRows: 5, truncated: false },
        { key: 'b', usedRows: 10, truncated: false },
      ],
      defaultMaxRows: 45,
      maxRows: 1000,
    }),
  ).toBeUndefined()
  // No spare (every group truncated).
  expect(
    reclaimFitRows({
      outcomes: [
        { key: 'a', usedRows: 45, truncated: true },
        { key: 'b', usedRows: 45, truncated: true },
      ],
      defaultMaxRows: 45,
      maxRows: 1000,
    }),
  ).toBeUndefined()
})

test('groupRowCaps: px inside one row, or past the content, name one cap', () => {
  const caps = (px: number) =>
    groupRowCaps({
      sizes: new Map([['HP: 1', px]]),
      ceilingPx: 6000,
      rowHeight: 20,
    })
  // every px of a row, and every px of pad past what the reads fill, is one cap
  expect(caps(100)).toEqual(caps(119))
  expect(caps(100)).not.toEqual(caps(120))
  expect(caps(100).get('HP: 1')).toEqual({ rows: 5, source: 'override' })
  expect(
    groupRowCaps({
      sizes: new Map(),
      ceilingPx: 6000,
      rowHeight: 20,
    }).size,
  ).toBe(0)
})

test('groupRowCaps: a "show all" lane takes the ceiling cap, a px lane its own', () => {
  const caps = groupRowCaps({
    sizes: new Map<string, GroupSize>([
      ['HP: 1', 'all'],
      ['HP: 2', 100],
    ]),
    ceilingPx: 6000,
    rowHeight: 20,
  })
  expect(caps.get('HP: 1')).toEqual({ rows: 300, source: 'ceiling' })
  expect(caps.get('HP: 2')).toEqual({ rows: 5, source: 'override' })
})

describe('per-lane layout memo', () => {
  function twoLanes(): ReadContext {
    const lane = () =>
      new Map([
        [
          0,
          makePileupDataResult({
            readPositions: new Uint32Array([100, 200, 100, 200, 150, 300]),
          }),
        ],
      ])
    return {
      ...overlappingReadsContext(),
      order: [
        { key: 'a', label: 'a' },
        { key: 'b', label: 'b' },
      ],
      rawByGroup: new Map([
        ['a', lane()],
        ['b', lane()],
      ]),
    }
  }
  const fit = (overrideCaps: ReadonlyMap<string, RowCap>) => ({
    maxRows: 100,
    defaultCap: ceilingCap(100),
    collapsedKeys: new Set<string>(),
    overrideCaps,
  })

  test("a cap change on one lane keeps the other lane's layout", () => {
    const ctx = twoLanes()
    const before = layoutGroupsToViewport(
      ctx,
      fit(new Map([['b', { rows: 1, source: 'override' }]])),
    )
    const after = layoutGroupsToViewport(
      ctx,
      fit(new Map([['b', { rows: 2, source: 'override' }]])),
    )
    expect(after.get('a')).toBe(before.get('a'))
    expect(after.get('b')).not.toBe(before.get('b'))
  })

  test('a regroup that keeps the data keeps the layout', () => {
    const ctx = twoLanes()
    const before = buildLaidOutByGroup(ctx, ceilingCap(100))
    // `hiddenGroups` rebuilds the maps around the same data objects.
    const regrouped = {
      ...ctx,
      order: [{ key: 'b', label: 'b' }],
      rawByGroup: new Map([['b', new Map(ctx.rawByGroup.get('b'))]]),
    }
    expect(buildLaidOutByGroup(regrouped, ceilingCap(100)).get('b')).toBe(
      before.get('b'),
    )
  })

  test('an untruncated lane reuses its placement under any cap it fits', () => {
    const ctx = overlappingReadsContext()
    const at100 = buildLaidOutByGroup(ctx, ceilingCap(100)).get('g')!
    expect(buildLaidOutByGroup(ctx, ceilingCap(2)).get('g')).toBe(at100)
    const at1 = buildLaidOutByGroup(ctx, ceilingCap(1)).get('g')!
    expect(at1).not.toBe(at100)
    expect(at1.get(0)!.clippedBy).toBe('ceiling')
  })

  test('a changed setting relays', () => {
    const ctx = overlappingReadsContext()
    const before = buildLaidOutByGroup(ctx, ceilingCap(100)).get('g')
    expect(
      buildLaidOutByGroup({ ...ctx, showSoftClips: true }, ceilingCap(100)).get(
        'g',
      ),
    ).not.toBe(before)
    // Equal regions in a new map are the same layout.
    expect(
      buildLaidOutByGroup(
        { ...ctx, regions: new Map(ctx.regions) },
        ceilingCap(100),
      ).get('g'),
    ).toBe(before)
  })

  test("a refetch of one region frees that region's superseded data", async () => {
    const reads = () =>
      makePileupDataResult({
        readPositions: new Uint32Array([100, 200, 100, 200]),
      })
    const kept = reads()
    const ctxOver = (second: WorkerPileupData): GroupLayoutContext => ({
      ...overlappingReadsContext(),
      rawByGroup: new Map([
        [
          'g',
          new Map([
            [0, kept],
            [1, second],
          ]),
        ],
      ]),
      regions: new Map([
        [0, { refName: 'ctgA', start: 0, end: 1000 }],
        [1, { refName: 'ctgB', start: 0, end: 1000 }],
      ]),
    })
    let superseded: WorkerPileupData | undefined = reads()
    const ref = new WeakRef(superseded)
    buildLaidOutByGroup(ctxOver(superseded), ceilingCap(100))
    superseded = undefined
    buildLaidOutByGroup(ctxOver(reads()), ceilingCap(100))
    expect(await isFreed(ref)).toBe(true)
  })
})
