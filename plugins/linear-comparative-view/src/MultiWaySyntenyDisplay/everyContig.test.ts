import { SimpleFeature } from '@jbrowse/core/util'

import { NO_OPS } from './alignmentOps.ts'
import { decideLaneFrames, nudgeDecision } from './laneDecision.ts'
import { laneHeaderRows } from './laneHeader.ts'
import { readSpansOf, withinRead } from './laneRead.ts'
import { laneGeometry } from './laneStack.ts'
import {
  decideLanesOn,
  laneFrameOn,
  laneStackOn,
  windowGroupsOn,
} from './laneStage.ts'
import {
  groupFeatures,
  laneIndelsOf,
  rowFrameX,
  rowFramesOf,
} from './layoutMultiWay.ts'

import type { LaneDecision } from './laneDecision.ts'
import type { LanePin } from './lanePins.ts'
import type { AnchorStage } from './laneStage.ts'

// a haplotype source's lane draws each of a haplotype's contigs its row has room for
const WIDTH = 800
const SPAN = 80_000

type Piece = [
  contig: string,
  anchor: [number, number],
  at: number,
  strand?: 1 | -1,
  record?: string,
]

const alignments = (lane: string, pieces: Piece[]) =>
  pieces.map(
    ([refName, [start, end], at, strand = 1, record], i) =>
      new SimpleFeature({
        uniqueId: `${lane}-${i}`,
        refName: 'chr1',
        start,
        end,
        strand,
        type: 'match',
        assemblyName: 'anchor',
        recordId: record ?? `${lane}-${i}`,
        mate: {
          assemblyName: lane,
          refName,
          start: at,
          end: at + end - start,
        },
      }),
  )

const stageAt = (start: number, reversed = false): AnchorStage => ({
  layout: {
    displayedRegions: [
      {
        refName: 'chr1',
        assemblyName: 'anchor',
        start: 0,
        end: 1_000_000,
        ...(reversed ? { reversed } : {}),
      },
    ],
    bpPerPx: SPAN / WIDTH,
    offsetPx: 0,
  },
  originPx: ((reversed ? 1_000_000 - start - SPAN : start) * WIDTH) / SPAN,
  width: WIDTH,
  anchorReversed: reversed,
  canon: name => name,
})

function lay(
  features: SimpleFeature[],
  {
    start = 0,
    lanes = ['hap'],
    previous = new Map<string, LaneDecision | undefined>(),
    everyContig = true,
    pins,
    reversed = false,
  }: {
    start?: number
    lanes?: string[]
    previous?: ReadonlyMap<string, LaneDecision | undefined>
    everyContig?: boolean
    pins?: LanePin[]
    reversed?: boolean
  } = {},
) {
  const groups = groupFeatures(features)
  const { openings } = laneIndelsOf(groups)
  const stage = stageAt(start, reversed)
  const decisions = decideLanesOn(stage, {
    groups: windowGroupsOn(
      stage,
      groups,
      [{ refName: 'chr1', start, end: start + SPAN }],
      NO_OPS,
    ).fit,
    assemblyNames: lanes,
    previous,
    openingsOf: openings,
    everyContig,
    pins,
  })
  const frameOf = (lane: string) => {
    const d = decisions.get(lane)
    return (
      d &&
      laneFrameOn(stage, d, part => openings(lane, part.refName, part.flipped))
    )
  }
  const stack = laneStackOn(stage, {
    assemblyNames: ['anchor', ...lanes],
    groups,
    rowFrames: new Map(lanes.map(lane => [lane, frameOf(lane)])),
    contigOf: () => undefined,
    refNameAliasOf: () => undefined,
    geometry: laneGeometry(300, lanes.length + 1),
  })
  // where each contig on a lane's row draws a place, in anchor bp off the window
  const at = (refName: string, bp: number, lane = 'hap') => {
    const frame = rowFramesOf(frameOf(lane)).find(f => f.refName === refName)
    return (
      frame &&
      Math.round((rowFrameX(frame, bp, WIDTH) * SPAN) / WIDTH) +
        (reversed ? 0 : start)
    )
  }
  const onRow = (lane = 'hap') => {
    const d = decisions.get(lane)
    return d && [d.refName, ...(d.beside ?? []).map(b => b.refName)]
  }
  return { decisions, stack, at, onRow, frameOf }
}

const ARMS: Piece[] = [
  ['p', [0, 40_000], 5000],
  ['q', [50_000, 80_000], 1000],
]

test('a contig past the end of the first lies on its row, each under its own anchor', () => {
  const { onRow, at, decisions } = lay(alignments('hap', ARMS))
  expect(onRow()).toEqual(['p', 'q'])
  expect(at('p', 5000)).toBe(0)
  expect(at('q', 1000)).toBe(50_000)
  expect(decisions.get('hap')!.alsoOn).toEqual([])
})

test('a source that does not ask draws one contig and names the other', () => {
  const { onRow, decisions } = lay(alignments('hap', ARMS), {
    everyContig: false,
  })
  expect(onRow()).toEqual(['p'])
  expect(decisions.get('hap')).not.toHaveProperty('beside')
  expect(decisions.get('hap')!.alsoOn).toEqual(['q'])
})

test('a contig that holds what the first skips lies in the hole of it', () => {
  const { onRow, at, stack } = lay(
    alignments('hap', [
      ['main', [0, 30_000], 0, 1, 'one'],
      ['main', [50_000, 80_000], 30_000, 1, 'one'],
      ['scrap', [32_000, 48_000], 700],
    ]),
  )
  expect(onRow()).toEqual(['main', 'scrap'])
  expect(at('scrap', 700)).toBe(32_000)
  expect(at('main', 31_000)).toBe(51_000)
  // the line breaks at the hole and runs again over what lies in it
  expect(stack.lanes[1]!.baseline).toEqual([
    [0, 300],
    [500, 800],
    [320, 480],
  ])
})

test.each([
  ['the way the anchor runs', false, false],
  ['turned round', true, false],
  ['the way the anchor runs, in a view right to left', false, true],
  ['turned round, in a view right to left', true, true],
])(
  'a contig with holes, drawn %s, reaches its far end with another past it',
  (_, turned, reversed) => {
    const on = (start: number, end: number): [number, number] =>
      turned ? [SPAN - end, SPAN - start] : [start, end]
    const strand = turned ? -1 : 1
    const { onRow, stack } = lay(
      alignments('hap', [
        ['p', on(0, 20_000), 0, strand, 'one'],
        ['p', on(32_000, 44_000), 20_000, strand, 'one'],
        ['p', on(56_000, 64_000), 32_000, strand, 'one'],
        ['q', on(70_000, 80_000), 1000],
      ]),
      { reversed },
    )
    expect(onRow()).toEqual(['p', 'q'])
    const lane = stack.lanes[1]!
    // from the end of the screen that p starts at
    const drawn = (spans: readonly (readonly [number, number])[]) =>
      spans
        .map(span =>
          span
            .map(x => Math.round(turned === reversed ? x : WIDTH - x))
            .sort((a, b) => a - b),
        )
        .sort((a, b) => a[0]! - b[0]!)
    const pieces = [
      [0, 200],
      [320, 440],
      [560, 640],
      [700, 800],
    ]
    expect(
      drawn([...lane.placements.values()].flatMap(({ spans }) => spans)),
    ).toEqual(pieces)
    expect(drawn(lane.baseline)).toEqual(pieces)
    // and p still does not draw on under q
    expect(lane.spanOf('p', 41_000, 45_000)).toBeUndefined()
  },
)

test('a contig that repeats what is drawn is named and not drawn over it', () => {
  const { onRow, decisions } = lay(
    alignments('hap', [
      ['main', [0, 80_000], 0],
      ['copy', [20_000, 45_000], 0],
    ]),
  )
  expect(onRow()).toEqual(['main'])
  expect(decisions.get('hap')!.alsoOn).toEqual(['copy'])
})

// JAHEPA020000055.1 at chr1:146.3 Mb: 1.8 Mb of it turned round, and more of it past
// that the way the reference runs. Drawn the way the longer piece runs, its far end lay
// under the contig before it
test('a contig that meets one drawn already lies the other way round where that clears it', () => {
  const pieces: Piece[] = [
    ['first', [0, 44_000], 0],
    ['turns', [44_000, 71_000], 0, -1],
    ['turns', [71_000, 80_000], 27_000],
  ]
  const { onRow, decisions, at } = lay(alignments('hap', pieces))
  expect(onRow()).toEqual(['first', 'turns'])
  expect(decisions.get('hap')!.beside![0]!.flipped).toBe(false)
  expect(at('turns', 0)).toBe(44_000)
  const alone = lay(alignments('hap', pieces.slice(1)))
  expect(alone.decisions.get('hap')!.flipped).toBe(true)
})

test('a view drawn right to left has the contigs in its own order', () => {
  const { onRow, at } = lay(alignments('hap', ARMS), { reversed: true })
  expect(onRow()).toEqual(['p', 'q'])
  expect(at('p', 5000)).toBe(80_000)
  expect(at('q', 1000)).toBe(30_000)
})

test('neither of two contigs draws on under the other, and each is free past its outer end', () => {
  const { stack } = lay(alignments('hap', ARMS))
  const lane = stack.lanes[1]!
  // genes of p past what it aligns, where q lies
  expect(lane.spanOf('p', 60_000, 65_000)).toBeUndefined()
  expect(lane.spanOf('p', 40_000, 65_000)).toEqual([350, 400])
  // and of q before it
  expect(lane.spanOf('q', 0, 500)).toBeUndefined()
  expect(lane.spanOf('q', 32_000, 33_000)!.map(Math.round)).toEqual([810, 820])
  expect(lane.spanOf('p', 1000, 2000)).toEqual([-40, -30])
  expect(lane.baseline).toEqual([
    [0, 400],
    [500, 800],
  ])
})

test('a lane reads what was read of each contig on its own', () => {
  const read = alignments('hap', ARMS).map(
    (f, i) =>
      new SimpleFeature({
        ...f.toJSON(),
        ...(i === 0
          ? { readStart: 5000, readEnd: 45_000 }
          : { readStart: 1000, readEnd: 21_000 }),
      }),
  )
  const lane = lay(read).stack.lanes[1]!
  expect(withinRead(lane, 'q', 0, 90_000)).toEqual({ start: 1000, end: 21_000 })
  expect(withinRead(lane, 'p', 0, 90_000)).toEqual({ start: 5000, end: 45_000 })
  expect(readSpansOf(lane, 'q', 11_000, 90_000)).toEqual([[600, 700]])
})

test('the lane below lines its contigs up with each of those above', () => {
  const { at, onRow } = lay(
    [
      ...alignments('upper', ARMS),
      ...alignments('hap', [
        ['whole', [0, 40_000], 0],
        ['whole', [50_000, 80_000], 50_000],
      ]),
    ],
    { lanes: ['upper', 'hap'] },
  )
  expect(onRow('upper')).toEqual(['p', 'q'])
  expect(onRow('hap')).toEqual(['whole'])
  expect(at('whole', 0)).toBe(0)
  expect(at('whole', 60_000)).toBe(60_000)
})

describe('over a pan', () => {
  const features = alignments('hap', [
    ['p', [0, 100_000], 0],
    ['q', [110_000, 200_000], 0],
  ])

  test('a lane that decides as it did keeps its object', () => {
    const first = lay(features, { start: 60_000 }).decisions
    const again = lay(features, { start: 60_000, previous: first }).decisions
    expect(again.get('hap')).toBe(first.get('hap'))
  })

  test('the contigs keep their places where the other comes to hold more of the window', () => {
    const before = lay(features, { start: 50_000 })
    expect(before.onRow()).toEqual(['p', 'q'])
    const after = lay(features, {
      start: 90_000,
      previous: before.decisions,
    })
    expect(after.onRow()).toEqual(['q', 'p'])
    for (const [contig, bp] of [
      ['p', 95_000],
      ['q', 5000],
    ] as const) {
      expect(after.at(contig, bp)).toBe(before.at(contig, bp))
    }
  })
})

test('a dragged lane takes all its contigs along', () => {
  const { decisions } = lay(alignments('hap', ARMS))
  const d = decisions.get('hap')!
  const dragged = nudgeDecision(d, 50, SPAN / WIDTH, false)
  expect(dragged.pivotLaneBp).toBe(d.pivotLaneBp - 5000)
  expect(dragged.beside![0]!.pivotLaneBp).toBe(d.beside![0]!.pivotLaneBp - 5000)
})

test('a pin to a contig draws it first, and the other beside it', () => {
  const { onRow } = lay(alignments('hap', ARMS), {
    pins: [{ lane: 'hap', refName: 'q', anchor: 'anchor' }],
  })
  expect(onRow()).toEqual(['q', 'p'])
})

test('a lane of one contig, by its name, draws no other', () => {
  const groups = groupFeatures(alignments('hap', ARMS))
  const lane = '{hap}p'
  const own = groups.map(g => ({
    ...g,
    mates: new Map([[lane, g.mates.get('hap')!]]),
  }))
  const d = decideLaneFrames({
    groups: own,
    openingsOf: () => [],
    assemblyNames: [lane],
    anchorX: new Map(groups.map(g => [g.key, (g.anchor.start * WIDTH) / SPAN])),
    anchorCoordOf: g => ({ refName: 'chr1', coord: g.anchor.start }),
    pxOfAnchor: c => (c.coord * WIDTH) / SPAN,
    unitBp: SPAN,
    width: WIDTH,
    previous: new Map(),
    everyContig: true,
  }).get(lane)!
  expect(d.beside).toBeUndefined()
})

test('the header names the contigs of the row, two after the first and then how many', () => {
  const labelOf = (pieces: Piece[]) => {
    const { stack } = lay(alignments('hap', pieces))
    const row = laneHeaderRows({
      lanes: stack.lanes,
      shown: { bp: SPAN, px: WIDTH },
      anchorWhere: 'chr1:1..80,000',
      matchedOf: () => ({ start: 5000, end: 45_000 }),
    })[1]!
    return [row.label, row.where]
  }
  expect(labelOf(ARMS)).toEqual([
    'hap  p:5,001..45,000, q:1,001..31,000',
    'p:5,001..45,000, q:1,001..31,000',
  ])
  const [label] = labelOf([
    ['a', [0, 30_000], 5000],
    ['b', [30_000, 50_000], 0],
    ['c', [50_000, 65_000], 0],
    ['d', [65_000, 75_000], 0],
    ['e', [75_000, 80_000], 0],
  ])
  expect(label).toBe(
    'hap  a:5,001..45,000, b:1..20,000, c:1..15,000, 2 more contigs',
  )
})
