import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import Plugin from '@jbrowse/core/Plugin'
import PluginManager from '@jbrowse/core/PluginManager'
import { SimpleFeature } from '@jbrowse/core/util'
import { registerComparativeAdapters } from '@jbrowse/plugin-comparative-adapters/tables'

import { multiwayTables } from '../tables.ts'
import * as getFeatures from './MultiWayGetFeatures.ts'
import { NO_OPS } from './alignmentOps.ts'
import { LANE_ROWS_FIELDS } from './copyLane.ts'
import { changeLabel } from './laneHeader.ts'
import {
  frameSpans,
  frameTickXs,
  groupFeatures,
  laneIndelsOf,
  openedBp,
} from './layoutMultiWay.ts'
import { laneProfiles } from './structureOrder.ts'
import { createDisplayWithSession } from './testEnv.ts'

import type { LaneRowsField } from './copyLane.ts'
import type { LaneOpening, RowFrame } from './layoutMultiWay.ts'

const WIDTH = 1000
const WINDOW = 200_000

/**
 * One lane, a list in contig order of the pieces it places, `[start, end,
 * strand]` on the anchor, and what lies between two of them: `own` bases that
 * align to nothing, and with `n` a gap in the assembly of that many N
 */
type Part =
  | { piece: readonly [number, number, number?] }
  | { own: number; n?: number }

function laneRecords(parts: readonly Part[], longerBy = 0, lane = 'L') {
  const features: SimpleFeature[] = []
  let at = 50_000
  let gap: { start: number; n: number; leave: number } | undefined
  let leave = 0
  parts.forEach((part, i) => {
    if ('piece' in part) {
      const [start, end, strand = 1] = part.piece
      if (gap) {
        const rejoin = strand < 0 ? end : start
        features.push(
          new SimpleFeature({
            uniqueId: `${lane}-gap${i}`,
            refName: 'chr1',
            start: Math.min(gap.leave, rejoin),
            end: Math.max(gap.leave, rejoin),
            spansWindow: true,
            assemblyGapBp: gap.n,
            mate: {
              assemblyName: lane,
              refName: 'ctg',
              start: gap.start,
              end: at,
            },
          }),
        )
      }
      features.push(
        new SimpleFeature({
          uniqueId: `${lane}-piece${i}`,
          syntenyId: `${lane}-piece${i}`,
          assemblyName: 'anchor',
          refName: 'chr1',
          start,
          end,
          strand,
          mate: {
            assemblyName: lane,
            refName: 'ctg',
            start: at,
            end: at + end - start,
          },
        }),
      )
      at += end - start
      leave = strand < 0 ? start : end
      gap = undefined
    } else {
      const { own, n } = part
      gap = n === undefined ? undefined : { start: at, n: n + longerBy, leave }
      at += own + (n === undefined ? 0 : n + longerBy)
    }
  })
  return features
}

const heldOf = (features: SimpleFeature[]) =>
  getFeatures.multiWayFeaturesOf(getFeatures.liftAlignmentOps(features))

function stated(features: SimpleFeature[], reversed = false) {
  const { features: placed, assemblyGaps } = heldOf(features)
  return laneIndelsOf(groupFeatures(placed), assemblyGaps)
    .changes('L', 'ctg', reversed)
    .map(change => `${changeLabel(change)} at ${change.anchor.start}`)
}

const pluginManager = new PluginManager([
  new (class extends Plugin {
    name = 'Adapters'
    install(pm: PluginManager) {
      registerComparativeAdapters(pm)
    }
  })(),
])
pluginManager.createPluggableElements()
pluginManager.configure()

// names the genomes alone: each test hands the display its own records
const genomes = path.join(mkdtempSync(path.join(tmpdir(), 'gaps-')), 'a.paf')
writeFileSync(
  genomes,
  [
    ['M#ctg', 'anchor#chr1'],
    ['L#ctg', 'anchor#chr1'],
    ['L#ctg', 'M#ctg'],
  ]
    .map(([query, target]) =>
      [query, 9, 0, 9, '+', target, 9, 0, 9, 9, 9, 60].join('\t'),
    )
    .join('\n'),
)

async function tablesOf(
  features: SimpleFeature[],
  links: SimpleFeature[] = [],
  field: LaneRowsField = 'assembly',
) {
  const spy = jest
    .spyOn(getFeatures, 'executeMultiWayFeatures')
    .mockImplementation(async ({ opts }) =>
      opts?.targetAssemblyName === undefined ? features : links,
    )
  try {
    return await multiwayTables(pluginManager, {
      adapterConfig: {
        type: 'PAFAdapter',
        assemblyNames: ['anchor', 'M', 'L'],
        pafLocation: {
          uri: pathToFileURL(genomes).href,
          locationType: 'UriLocation',
        },
      },
      anchor: {
        assemblyName: 'anchor',
        regions: [{ refName: 'chr1', start: 0, end: WINDOW }],
        width: WIDTH,
      },
      display: { rows: { field, order: 'listed' } },
    })
  } finally {
    spy.mockRestore()
  }
}

/** what the display draws of the lanes, as `multiwayTables` lays them out */
async function drawn(
  features: SimpleFeature[],
  links: SimpleFeature[] = [],
  field?: LaneRowsField,
) {
  const { lanes, segments, holes, blocks, ribbons, legend } = await tablesOf(
    features,
    links,
    field,
  )
  // to a tenth, and off its half, which whole bp land on
  const px = (xs: number[]) => xs.map(x => Math.round(x * 10 + 1e-3) / 10)
  // a lane's own coordinates are left out: a longer gap moves those past it
  return {
    lanes: [lanes.assembly, lanes.flipped, px(lanes.bpPerPx)],
    bars: { lane: segments.lane, x1: px(segments.x1), x2: px(segments.x2) },
    deletionBoxes: { x1: px(holes.x1), x2: px(holes.x2) },
    pieces: {
      group: blocks.group,
      lane: blocks.lane,
      x1: px(blocks.x1),
      x2: px(blocks.x2),
    },
    ribbons: {
      color: ribbons.color,
      upper: [px(ribbons.upperX1), px(ribbons.upperX2)],
      lower: [px(ribbons.lowerX1), px(ribbons.lowerX2)],
    },
    legend: legend.label,
  }
}

/** each piece's px on the lane, and on the anchor above it */
function pieceSpans({ pieces }: Awaited<ReturnType<typeof drawn>>) {
  const spans = (lane: number) =>
    pieces.group.flatMap((group, i) =>
      pieces.lane[i] === lane
        ? [[group, pieces.x1[i], pieces.x2[i]] as const]
        : [],
    )
  return { anchor: spans(0), lane: spans(1) }
}

const barsOf = ({ bars }: Awaited<ReturnType<typeof drawn>>) =>
  bars.lane.flatMap((lane, i) => (lane === 1 ? [[bars.x1[i], bars.x2[i]]] : []))

describe('a gap in the assembly between two pieces of a lane', () => {
  // BS1_A3 at dm6 chr3R:3,120,174-3,173,986, in its proportions
  const reference = (n?: number): Part[] => [
    { piece: [0, 60_000] },
    n === undefined ? { own: 100 } : { own: 0, n },
    { piece: [114_000, 200_000] },
  ]

  test('states no deletion of the reference across it and draws no deletion box, where the same break with no gap does both', async () => {
    const unmarked = laneRecords(reference())
    expect(stated(unmarked)).toEqual(['54 kb replaced by 100 bp at 60000'])
    const before = await drawn(unmarked)
    expect(before.deletionBoxes.x1).toHaveLength(1)
    expect(before.legend).toContain('Not in lane')

    const marked = laneRecords(reference(100))
    expect(stated(marked)).toEqual([])
    const after = await drawn(marked)
    expect(after.deletionBoxes.x1).toEqual([])
    expect(after.legend).not.toContain('Not in lane')
  })

  test('each side stays under its own reference, with nothing drawn between', async () => {
    const result = await drawn(laneRecords(reference(100)))
    const { anchor, lane } = pieceSpans(result)
    expect(lane).toEqual(anchor)
    expect(barsOf(result)).toEqual([
      [0, 300],
      [570, 1000],
    ])
  })

  test('the bases beside it are no insertion and take no room, and the lane’s bar breaks where its two sides meet', async () => {
    // BDSC_1349 at dm6 chr3R:3,170,069
    const insertion = (n?: number): Part[] => [
      { piece: [0, 100_000] },
      n === undefined ? { own: 17_238 } : { own: 17_138, n },
      { piece: [100_000, 200_000] },
    ]
    expect(stated(laneRecords(insertion()))).toEqual([
      '17 kb insertion at 100000',
    ])
    expect(stated(laneRecords(insertion(100)))).toEqual([])
    const result = await drawn(laneRecords(insertion(100)))
    const { anchor, lane } = pieceSpans(result)
    expect(lane).toEqual(anchor)
    expect(barsOf(result)).toEqual([
      [0, 498],
      [502, 1000],
    ])
  })

  test('holds on a lane that runs against the reference', async () => {
    const parts: Part[] = [
      { piece: [114_000, 200_000, -1] },
      { own: 0, n: 100 },
      { piece: [0, 60_000, -1] },
    ]
    expect(stated(laneRecords(parts), true)).toEqual([])
    const result = await drawn(laneRecords(parts))
    expect(result.lanes[1]).toEqual([false, true])
    expect(result.deletionBoxes.x1).toEqual([])
    expect(barsOf(result)).toEqual([
      [1000, 570],
      [300, 0],
    ])
    const { anchor, lane } = pieceSpans(result)
    expect(lane).toEqual(anchor)
  })

  test('a side the fetch holds no piece of starts where the gap says it does, not beside the other', () => {
    const [near, gap] = laneRecords(reference(100))
    const { features, assemblyGaps } = heldOf([near!, gap!])
    const { openings } = laneIndelsOf(groupFeatures(features), assemblyGaps)
    expect(openings('L', 'ctg')).toEqual([
      { at: 110_000, to: 110_100, bp: 54_000 },
    ])
  })

  test('a piece of the contig on another chromosome of the reference is not closed up with it', () => {
    const [near, gap, far] = laneRecords([
      { piece: [0, 60_000] },
      { own: 40_000, n: 100 },
      { piece: [114_000, 200_000] },
    ])
    const between = new SimpleFeature({
      uniqueId: 'elsewhere',
      refName: 'chr2',
      start: 0,
      end: 30_000,
      strand: 1,
      mate: {
        assemblyName: 'L',
        refName: 'ctg',
        start: 115_000,
        end: 145_000,
      },
    })
    const { features, assemblyGaps } = heldOf([near!, gap!, far!, between])
    const { openings, changes } = laneIndelsOf(
      groupFeatures(features),
      assemblyGaps,
    )
    expect(openings('L', 'ctg')).toEqual([])
    expect(changes('L', 'ctg')).toEqual([])
  })

  test('a deletion elsewhere on the lane is stated and boxed as before', async () => {
    const parts: Part[] = [
      { piece: [0, 40_000] },
      { own: 0, n: 100 },
      { piece: [60_000, 100_000] },
      { own: 0 },
      { piece: [130_000, 200_000] },
    ]
    expect(stated(laneRecords(parts))).toEqual(['30 kb deletion at 100000'])
    const result = await drawn(laneRecords(parts))
    expect(result.deletionBoxes).toEqual({ x1: [500], x2: [650] })
    const { anchor, lane } = pieceSpans(result)
    expect(lane).toEqual(anchor)
  })

  test('a lane is no more like its neighbour for the bases beside one', () => {
    const profileOf = (parts: Part[]) => {
      const { features, assemblyGaps } = heldOf(laneRecords(parts))
      return laneProfiles(
        features,
        groupFeatures(features),
        NO_OPS,
        assemblyGaps,
      ).get('L')
    }
    const beside = (own: number): Part[] => [
      { piece: [0, 100_000] },
      { own, n: 100 },
      { piece: [120_000, 200_000] },
    ]
    expect(profileOf(beside(40_000))).toEqual(profileOf(beside(0)))
  })
})

describe('a piece turned round beside a gap in the assembly', () => {
  const turned = (left?: number, right?: number): Part[] => [
    { piece: [0, 60_000] },
    { own: 0, n: left },
    { piece: [60_000, 120_000, -1] },
    { own: 0, n: right },
    { piece: [120_000, 200_000] },
  ]

  test('is no inversion with a gap on either side of it', () => {
    expect(stated(laneRecords(turned()))).toEqual(['60 kb inversion at 60000'])
    expect(stated(laneRecords(turned(100)))).toEqual([])
    expect(stated(laneRecords(turned(undefined, 100)))).toEqual([])
    expect(stated(laneRecords(turned(100, 100)))).toEqual([])
  })

  test('nor with one inside it', () => {
    const inside = (n?: number): Part[] => [
      { piece: [0, 60_000] },
      { own: 0 },
      { piece: [90_000, 120_000, -1] },
      { own: 0, n },
      { piece: [60_000, 90_000, -1] },
      { own: 0 },
      { piece: [120_000, 200_000] },
    ]
    expect(stated(laneRecords(inside()))).toEqual(['60 kb inversion at 60000'])
    expect(stated(laneRecords(inside(100)))).toEqual([])
  })

  test('is one still with the gap elsewhere on the lane', () => {
    expect(
      stated(
        laneRecords([
          { piece: [0, 20_000] },
          { own: 0, n: 100 },
          { piece: [20_000, 60_000] },
          { own: 0 },
          { piece: [60_000, 120_000, -1] },
          { own: 0 },
          { piece: [120_000, 200_000] },
        ]),
      ),
    ).toEqual(['60 kb inversion at 60000'])
  })
})

/** the pieces drawn under their own reference, by px */
async function aligned(features: SimpleFeature[]) {
  const { anchor, lane } = pieceSpans(await drawn(features))
  const at = new Map(anchor.map(([group, x1, x2]) => [group, [x1!, x2!]]))
  return lane.flatMap(([group, x1, x2]) => {
    const own = [x1!, x2!].toSorted((a, b) => a - b)
    const on = at.get(group)!.toSorted((a, b) => a - b)
    return own.every((x, i) => Math.abs(x - on[i]!) <= 1) ? [group] : []
  })
}

const unmarked = (features: SimpleFeature[]) =>
  features.filter(f => !f.get('spansWindow'))

/** the lane read from its contig's other end */
const turnedRound = (parts: readonly Part[]): Part[] =>
  parts.toReversed().map(part => {
    if ('piece' in part) {
      const [start, end, strand = 1] = part.piece
      return { piece: [start, end, -strand] }
    }
    return part
  })

const gap = { own: 0, n: 100 }
const joined = { own: 0 }

describe.each([
  {
    name: 'an inversion in two pieces after it',
    parts: [
      { piece: [0, 50_000] },
      gap,
      { piece: [80_000, 100_000, -1] },
      joined,
      { piece: [50_000, 80_000, -1] },
      joined,
      { piece: [100_000, 200_000] },
    ],
  },
  {
    name: 'an inversion in two pieces before it',
    parts: [
      { piece: [0, 50_000] },
      joined,
      { piece: [80_000, 100_000, -1] },
      joined,
      { piece: [50_000, 80_000, -1] },
      gap,
      { piece: [100_000, 200_000] },
    ],
  },
  {
    name: 'a small hit from far back before it',
    parts: [
      { piece: [100_000, 150_000] },
      joined,
      { piece: [20_000, 20_200] },
      gap,
      { piece: [150_200, 200_000] },
    ],
  },
] satisfies { name: string; parts: Part[] }[])(
  'a gap in the assembly with $name',
  ({ parts }) => {
    test.each([
      ['along', parts],
      ['against', turnedRound(parts)],
    ])(
      'draws every piece where the lane without it does, running %s the reference',
      async (_way, lane) => {
        const features = laneRecords(lane)
        const without = await aligned(unmarked(features))
        expect(without.length).toBeGreaterThanOrEqual(2)
        expect(await aligned(features)).toEqual(expect.arrayContaining(without))
      },
    )
  },
)

test('a gap in the assembly with an inversion before it, 25 kb of the reference deleted ahead of that, keeps the pieces either side under their own', async () => {
  const parts: Part[] = [
    { piece: [0, 50_000] },
    joined,
    { piece: [75_000, 100_000, -1] },
    gap,
    { piece: [100_000, 200_000] },
  ]
  expect(await aligned(laneRecords(parts))).toEqual(
    expect.arrayContaining(['L-piece0', 'L-piece4']),
  )
  expect(await aligned(laneRecords(turnedRound(parts)))).toEqual(
    expect.arrayContaining(['L-piece0', 'L-piece4']),
  )
})

test('a small hit elsewhere in the lane leaves both sides of a gap under their own reference', async () => {
  const parts: Part[] = [
    { piece: [0, 60_000] },
    gap,
    { piece: [114_000, 180_000] },
    joined,
    { piece: [80_000, 80_500] },
  ]
  for (const lane of [parts, turnedRound(parts)]) {
    expect(await aligned(laneRecords(lane))).toHaveLength(2)
  }
})

/**
 * A lane of up to eight pieces with gaps, deletions, insertions, turned pieces
 * and steps back, running on past the window
 */
function randomLane(seed: number) {
  let state = seed
  const random = () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    return state / 2_147_483_648
  }
  const upTo = (n: number) => Math.floor(random() * n)
  const parts: Part[] = []
  let at = upTo(20_000)
  while (at < 1.5 * WINDOW && parts.length < 16) {
    const end = at + 3000 + upTo(60_000)
    parts.push({ piece: [at, end, random() < 0.2 ? -1 : 1] })
    const own = random() < 0.5 ? upTo(40_000) : 0
    parts.push(random() < 0.5 ? { own, n: 100 + upTo(300) } : { own })
    at = Math.max(0, end + (random() < 0.15 ? -upTo(50_000) : upTo(40_000)))
  }
  return parts.slice(0, -1)
}

// a walk file's read reaches 1 kb past the window
const isRead = (f: SimpleFeature) => f.get('start') <= WINDOW + 1000

/**
 * What a fetch of the window answers: the pieces in the window, and out to
 * where the read reaches, the gaps and the links to a lane above that runs
 * along the whole reference
 */
function fetchOf(features: SimpleFeature[]) {
  const [reference] = laneRecords([{ piece: [0, 2 * WINDOW] }], 0, 'M')
  const read = features.filter(isRead)
  const links = read
    .filter(f => !f.get('spansWindow'))
    .map(f => {
      const { start, end, strand, mate } = f.toJSON()
      return new SimpleFeature({
        uniqueId: `link-${f.id()}`,
        assemblyName: 'M',
        refName: 'ctg',
        start: 50_000 + start,
        end: 50_000 + end,
        strand,
        mate: mate!,
      })
    })
  return {
    features: [
      reference!,
      ...read.filter(f => f.get('spansWindow') || f.get('start') <= WINDOW),
    ],
    links,
  }
}

/**
 * Whether the read lists every gap between two pieces it holds. It misses one
 * where the contig leaves the reference and rejoins it past the window
 */
function seesEveryGap(features: SimpleFeature[]) {
  const held = features.map(isRead)
  const [first, last] = [held.indexOf(true), held.lastIndexOf(true)]
  return features.every(
    (f, i) => held[i] || !f.get('spansWindow') || i < first || i > last,
  )
}

test('a piece lane holds both sides of a gap however many N it has', async () => {
  const lanesOf = async (n: number) => {
    const { lanes } = await tablesOf(
      laneRecords([
        { piece: [0, 60_000] },
        { own: 0, n },
        { piece: [114_000, 200_000] },
      ]),
      [],
      'piece',
    )
    return lanes.assembly
  }
  expect(await lanesOf(100)).toEqual(['anchor', '{L}ctg[50000]'])
  expect(await lanesOf(3_000_000)).toEqual(['anchor', '{L}ctg[50000]'])
})

test('a piece on another chromosome inside the stretch of a gap leaves its N as distance', async () => {
  const [near, marked, far] = laneRecords([
    { piece: [0, 60_000] },
    { own: 40_000, n: 3_000_000 },
    { piece: [114_000, 200_000] },
  ])
  const between = new SimpleFeature({
    uniqueId: 'elsewhere',
    refName: 'chr2',
    start: 0,
    end: 20_000,
    strand: 1,
    mate: {
      assemblyName: 'L',
      refName: 'ctg',
      start: 3_120_000,
      end: 3_140_000,
    },
  })
  const { lanes } = await tablesOf([near!, marked!, between, far!], [], 'piece')
  expect(lanes.assembly).toHaveLength(3)
  expect(Math.max(...lanes.bpPerPx)).toBe(200)
})

test('pieces of a contig further than a window apart stay two lanes, a gap between them or not', async () => {
  for (const n of [undefined, 100, 3_000_000]) {
    const { lanes } = await tablesOf(
      laneRecords([
        { piece: [0, 60_000] },
        { own: 300_000, n },
        { piece: [114_000, 200_000] },
      ]),
      [],
      'piece',
    )
    expect(lanes.assembly).toHaveLength(3)
  }
})

/** how far right of its own reference base each piece of the lane read on `strand` opens */
function shiftsOn(features: SimpleFeature[], strand: 1 | -1) {
  const { features: placed, assemblyGaps } = heldOf(features)
  const openings = laneIndelsOf(groupFeatures(placed), assemblyGaps).openings(
    'L',
    'ctg',
    strand < 0,
  )
  return placed.flatMap(f => {
    const { refName, start } = f.get('mate') as {
      refName: string
      start: number
    }
    const opened = openedBp(openings, start, true)
    return refName === 'ctg' && f.get('strand') === strand
      ? [opened + (strand < 0 ? f.get('end') : -f.get('start'))]
      : []
  })
}

/** a stretch of the reference on a contig of the haplotype that nothing joins to the lane's */
const unplaced = (start: number, end: number, i = 0) =>
  new SimpleFeature({
    uniqueId: `unplaced${i}`,
    syntenyId: `unplaced${i}`,
    refName: 'chr1',
    start,
    end,
    strand: 1,
    mate: {
      assemblyName: 'L',
      refName: `unplaced${i}`,
      start: 0,
      end: end - start,
    },
  })

test('a short piece between two gaps keeps its neighbours apart as the reference does, though another contig places some of what it skips', () => {
  const parts: Part[] = [
    { piece: [0, 60_000] },
    gap,
    { piece: [90_000, 95_000] },
    gap,
    { piece: [95_000, 200_000] },
  ]
  for (const [strand, lane] of [
    [1, parts],
    [-1, turnedRound(parts)],
  ] as const) {
    for (const end of [70_200, 90_000]) {
      const features = [...laneRecords(lane), unplaced(70_000, end)]
      expect(new Set(shiftsOn(features, strand)).size).toBe(1)
    }
  }
})

/**
 * A scaffold: contigs in the order of the reference with some of it lost at
 * each gap between them, which other contigs or a repeat elsewhere may place.
 * Some hold an inversion, or a deletion and then one
 */
function randomScaffold(seed: number) {
  let state = seed * 7919 + 1
  const random = () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    return state / 2_147_483_648
  }
  const parts: Part[] = []
  const elsewhere: SimpleFeature[] = []
  let at = 0
  while (at < 2 * WINDOW) {
    const end = at + 1000 + Math.floor(random() ** 3 * 80_000)
    const third = Math.floor((end - at) / 3)
    const [a, b] = [at + third, at + 2 * third]
    const kind = random()
    parts.push(
      ...(kind < 0.1
        ? [
            { piece: [at, a] as const },
            joined,
            { piece: [b, end, -1] as const },
            joined,
            { piece: [a, b, -1] as const },
          ]
        : kind < 0.2
          ? [
              { piece: [at, a] as const },
              joined,
              { piece: [b, end, -1] as const },
            ]
          : [{ piece: [at, end] as const }]),
      { own: Math.floor(random() * 2000), n: 100 },
    )
    at = end + (random() < 0.7 ? Math.floor(random() * 20_000) : 0)
    if (at - end > 500 && random() < 0.5) {
      const upTo = random() < 0.5 ? at : end + 200
      elsewhere.push(unplaced(end, upTo, elsewhere.length))
    }
  }
  return { parts: parts.slice(0, -1), elsewhere }
}

test('forward contigs in the order of the reference stay under it across every gap, whatever else the haplotype places in the stretches they skip', () => {
  let elsewhereAll = 0
  for (let seed = 1; seed <= 100; seed++) {
    const { parts, elsewhere } = randomScaffold(seed)
    elsewhereAll += elsewhere.length
    for (const strand of [1, -1] as const) {
      const features = laneRecords(strand < 0 ? turnedRound(parts) : parts)
      const shifts = shiftsOn([...features, ...elsewhere], strand)
      expect([seed, strand, ...new Set(shifts)]).toHaveLength(3)
    }
  }
  expect(elsewhereAll).toBeGreaterThan(100)
})

test.each([
  { name: 'draws over 60 kb', next: 160_000 },
  { name: 'takes no room', next: 100_000 },
])(
  'the tables give each ribbon the lane bp of its own piece, where a gap $name',
  async ({ next }) => {
    const parts: Part[] = [
      { piece: [7, 100_000] },
      { own: 40_000, n: 3_000_000 },
      { piece: [next, next + 13_337, -1] },
      { own: 9000, n: 100 },
      { piece: [next + 13_337, 200_000] },
    ]
    for (const lane of [parts, turnedRound(parts)]) {
      const features = laneRecords(lane)
      const { ribbons } = await tablesOf(features)
      const bp = new Map(
        ribbons.group.map((group, i) => {
          const ends = [ribbons.lowerStart[i]!, ribbons.lowerEnd[i]!]
          return [group, ends.toSorted((a, b) => a - b)]
        }),
      )
      expect(bp).toEqual(
        new Map(
          unmarked(features).map(f => {
            const { start, end } = f.get('mate') as {
              start: number
              end: number
            }
            return [f.id(), [start, end]]
          }),
        ),
      )
    }
  },
)

// By pairs, since the lane slides as a whole where a gap brings more of it
// under the reference and its median moves
test('marking the gaps parts no two pieces of one strand that line up without', () => {
  let pairs = 0
  for (let seed = 1; seed <= 150; seed++) {
    const features = laneRecords(randomLane(seed))
    for (const strand of [1, -1] as const) {
      const without = shiftsOn(unmarked(features), strand)
      const marked = shiftsOn(features, strand)
      without.forEach((shift, i) => {
        without.slice(0, i).forEach((other, j) => {
          if (shift === other) {
            pairs++
            expect({ seed, strand, i, j, bp: marked[i]! - marked[j]! }).toEqual(
              { seed, strand, i, j, bp: 0 },
            )
          }
        })
      })
    }
  }
  expect(pairs).toBeGreaterThan(250)
})

// The length of a gap is a placeholder, so nothing may depend on it
test('making every gap longer changes nothing drawn or stated', async () => {
  let gaps = 0
  let ribbons = 0
  const lanes = Array.from({ length: 150 }, (_, seed) =>
    randomLane(seed + 1),
  ).filter(parts => seesEveryGap(laneRecords(parts)))
  for (const [seed, parts] of lanes.entries()) {
    gaps += parts.filter(part => 'n' in part).length
    const read = async (longerBy: number) => {
      const { features, links } = fetchOf(laneRecords(parts, longerBy))
      return {
        seed,
        stated: [stated(features), stated(features, true)],
        drawn: await drawn(features, links),
      }
    }
    const short = await read(0)
    expect(await read(20_000)).toEqual(short)
    expect(await read(3_000_000)).toEqual(short)
    ribbons += short.drawn.ribbons.color.length
  }
  expect(gaps).toBeGreaterThan(150)
  expect(ribbons).toBeGreaterThan(500)
})

describe('a lane’s own bp around a gap that draws over 5 kb', () => {
  const openings: LaneOpening[] = [{ at: 10_000, to: 910_000, bp: 5000 }]
  const frame = {
    refName: 'ctg',
    min: 0,
    max: 25_000,
    flipped: false,
    openings,
  } as unknown as RowFrame

  test('are ticked on either side of it and not inside it', () => {
    const xs = frameTickXs(frame, 5000, 25_000)
    expect(xs.filter(x => x >= 0 && x <= 25_000)).toEqual([
      0, 5000, 10_000, 15_000, 20_000, 25_000,
    ])
  })

  test('hold a gene that runs across it on either side, and none of one in the bases beside it', () => {
    expect(frameSpans(frame, 8000, 912_000, 25_000)).toEqual([
      [8000, 10_000],
      [15_000, 17_000],
    ])
    expect(frameSpans(frame, 12_000, 20_000, 25_000)).toEqual([])
  })
})

describe('what a fetch says of gaps in the assembly', () => {
  test('a record of one is no deletion and no placement, and the same one read in two windows is one', () => {
    const [left, gap, right] = laneRecords([
      { piece: [0, 60_000] },
      { own: 20, n: 100 },
      { piece: [114_000, 200_000] },
    ])
    const { features, deletions, assemblyGaps } = heldOf([
      left!,
      gap!,
      gap!,
      right!,
    ])
    expect(features.map(f => f.id())).toEqual(['L-piece0', 'L-piece2'])
    expect(deletions).toEqual([])
    expect(assemblyGaps).toEqual([
      {
        assemblyName: 'L',
        refName: 'ctg',
        start: 110_000,
        end: 110_120,
        n: 100,
        anchor: { refName: 'chr1', start: 60_000, end: 114_000 },
      },
    ])
  })
})

describe('a view inside a gap in a lane’s assembly', () => {
  const gapOf = (start: number, end: number, n = 100) => ({
    assemblyName: 'volvox_random',
    refName: 'ctgB',
    start: 5000,
    end: 5000 + n,
    n,
    anchor: { refName: 'ctgA', start, end },
  })
  const headerOf = (
    placed: SimpleFeature[],
    gap: ReturnType<typeof gapOf>,
    laneField: LaneRowsField = 'assembly',
  ) => {
    const { display } = createDisplayWithSession({ laneField })
    display.setFeatures(placed, undefined, undefined, NO_OPS, [], [gap])
    return display.laneHeaderRows.find(
      row => row.assemblyName === 'volvox_random',
    )
  }

  test('says so, with how many N, in place of there being no step on the reference', () => {
    expect(headerOf([], gapOf(-1, 5000))?.changes?.text).toBe(
      'gap in the assembly (100 N)',
    )
    expect(headerOf([], gapOf(-1, 5000, 1_234_567))?.changes?.text).toBe(
      'gap in the assembly (1,234,567 N)',
    )
  })

  test.each(LANE_ROWS_FIELDS)(
    'says so where the fetch, wider than the view, places the lane past the gap, with a lane per %s',
    laneField => {
      const past = new SimpleFeature({
        uniqueId: 'past',
        refName: 'ctgA',
        start: 1500,
        end: 2500,
        strand: 1,
        mate: {
          assemblyName: 'volvox_random',
          refName: 'ctgB',
          start: 5100,
          end: 6100,
        },
      })
      expect(headerOf([past], gapOf(-1, 1500), laneField)?.changes?.text).toBe(
        'gap in the assembly (100 N)',
      )
    },
  )

  test('says nothing of a gap the view is not wholly inside', () => {
    expect(headerOf([], gapOf(500, 5000))).toBeUndefined()
  })
})
