import { SimpleFeature } from '@jbrowse/core/util'

import { getAlignmentOps } from '../syntenyMate.ts'
import {
  computeRowFrame,
  decideLaneFrames,
  frameFromDecision,
  nudgeDecision,
  pickRung,
} from './laneDecision.ts'
import {
  clipGroupToAnchor,
  groupFeatures,
  laneIndelsOf,
  rowFrameX,
} from './layoutMultiWay.ts'

import type { LaneDecision } from './laneDecision.ts'
import type { LanePin } from './lanePins.ts'

const WIDTH = 800
const SPAN_BP = 1000

function pair(
  uniqueId: string,
  name: string,
  start: number,
  mate: { refName?: string; start: number; end?: number },
) {
  return new SimpleFeature({
    uniqueId,
    refName: 'chr1',
    start,
    end: start + 60,
    strand: 1,
    name,
    assemblyName: 'anchor',
    mate: {
      assemblyName: 'peach',
      refName: mate.refName ?? 'Pp1',
      start: mate.start,
      end: mate.end ?? mate.start + 60,
      name: `p-${name}`,
    },
  })
}

const px = (bp: number) => (bp / SPAN_BP) * WIDTH

function decide(
  groups: ReturnType<typeof groupFeatures>,
  {
    assemblyNames = ['peach'],
    previous = new Map<string, LaneDecision | undefined>(),
    pins,
    anchorReversed = false,
    panBp = 0,
    frozen,
    vsAnchor,
  }: {
    assemblyNames?: string[]
    previous?: Map<string, LaneDecision | undefined>
    pins?: LanePin[]
    anchorReversed?: boolean
    panBp?: number
    frozen?: Map<string, LaneDecision>
    vsAnchor?: boolean
  } = {},
) {
  const pxOf = (bp: number) =>
    anchorReversed ? WIDTH - px(bp - panBp) : px(bp - panBp)
  return decideLaneFrames({
    groups,
    openingsOf: laneIndelsOf(groups).openings,
    assemblyNames,
    anchorX: new Map(
      groups.map(g => [g.key, pxOf((g.anchor.start + g.anchor.end) / 2)]),
    ),
    anchorCoordOf: g => ({
      refName: g.anchor.refName,
      coord: (g.anchor.start + g.anchor.end) / 2,
    }),
    pxOfAnchor: c => pxOf(c.coord),
    unitBp: SPAN_BP,
    width: WIDTH,
    anchorReversedAt: () => anchorReversed,
    anchorTurned: () => anchorReversed,
    previous,
    pins,
    frozen,
    vsAnchor,
  })
}

function settle(
  groups: ReturnType<typeof groupFeatures>,
  previous = new Map<string, LaneDecision | undefined>(),
) {
  return decide(groups, { previous }).get('peach')!
}

// four orthologs spaced alike on anchor and lane, so the lane sits at rung 1
const collinear = groupFeatures(
  [100, 300, 500, 700].map((start, i) =>
    pair(`${i}`, `g${i}`, start, { start: 500_000 + start }),
  ),
)

describe('a settled lane under the view transform', () => {
  const decision = settle(collinear)
  const pivotPx = px(decision.pivotAnchor.coord)
  const at = frameFromDecision(decision, pivotPx, SPAN_BP, WIDTH)

  test('a pan moves the lane by exactly the anchor movement', () => {
    const panned = frameFromDecision(decision, pivotPx - 120, SPAN_BP, WIDTH)
    const bp = decision.pivotLaneBp + 200
    expect(rowFrameX(panned, bp, WIDTH)).toBeCloseTo(
      rowFrameX(at, bp, WIDTH) - 120,
    )
  })

  test('a pan moves a flipped lane the same way', () => {
    const flipped = { ...decision, flipped: true }
    const before = frameFromDecision(flipped, pivotPx, SPAN_BP, WIDTH)
    const after = frameFromDecision(flipped, pivotPx - 120, SPAN_BP, WIDTH)
    const bp = decision.pivotLaneBp + 200
    expect(rowFrameX(after, bp, WIDTH)).toBeCloseTo(
      rowFrameX(before, bp, WIDTH) - 120,
    )
  })

  test('a zoom scales the lane about its pivot', () => {
    const zoomed = frameFromDecision(decision, pivotPx, SPAN_BP * 2, WIDTH)
    expect(rowFrameX(zoomed, decision.pivotLaneBp, WIDTH)).toBeCloseTo(pivotPx)
    const bp = decision.pivotLaneBp + 200
    expect(rowFrameX(zoomed, bp, WIDTH) - pivotPx).toBeCloseTo(
      (rowFrameX(at, bp, WIDTH) - pivotPx) / 2,
    )
  })

  test('the pivot is the ortholog nearest the middle of the window', () => {
    expect(decision.pivotAnchor).toEqual({ refName: 'chr1', coord: 530 })
  })

  test('a horizontally flipped view mirrors the lane about its pivot', () => {
    const mirrored = frameFromDecision(decision, pivotPx, SPAN_BP, WIDTH, true)
    expect(mirrored.flipped).toBe(true)
    expect(rowFrameX(mirrored, decision.pivotLaneBp, WIDTH)).toBeCloseTo(
      pivotPx,
    )
    const bp = decision.pivotLaneBp + 200
    expect(rowFrameX(mirrored, bp, WIDTH) - pivotPx).toBeCloseTo(
      pivotPx - rowFrameX(at, bp, WIDTH),
    )
  })

  test('a decision made under a flipped view still reads against the anchor', () => {
    const under = decide(collinear, { anchorReversed: true }).get('peach')!
    expect(under.flipped).toBe(false)
  })
})

describe('the ladder rung', () => {
  test('rounds a fresh fit up', () => {
    expect(pickRung(1.2)).toBe(1.5)
    expect(pickRung(1.7)).toBe(2)
    expect(pickRung(100)).toBe(100)
  })
  test('grows when the fit no longer fits', () => {
    expect(pickRung(1.7, 1.5)).toBe(2)
  })
  test('holds a rung until the one below has clear room', () => {
    expect(pickRung(1.05, 1.5)).toBe(1.5)
    expect(pickRung(1.4, 2)).toBe(2)
  })
  test('drops only once a lower rung has clear room', () => {
    expect(pickRung(1, 2)).toBe(1)
    expect(pickRung(1.3, 3)).toBe(1.5)
  })
  test('past the ladder a held rung comes down as a zoom-out needs less', () => {
    expect(pickRung(251, 501)).toBe(251)
    expect(pickRung(84, 501)).toBe(80)
    expect(pickRung(490, 501)).toBe(501)
  })

  test('drops to 1x once the fit fits the window', () => {
    expect(pickRung(1, 1.5)).toBe(1)
  })

  test('a fit up to a tenth over a rung still sits on that rung', () => {
    expect(pickRung(260_607 / 260_066)).toBe(1)
    expect(pickRung(1.04)).toBe(1)
    expect(pickRung(1.075)).toBe(1)
    expect(pickRung(1.278)).toBe(1.5)
    expect(pickRung(2.19)).toBe(2)
    expect(pickRung(2.25)).toBe(3)
  })

  test('a whole piece overhangs any rung by up to 1% of the window each end', () => {
    expect(pickRung(1.019, undefined, true)).toBe(1)
    expect(pickRung(1.021, undefined, true)).toBe(1.5)
    expect(pickRung(1.519, undefined, true)).toBe(1.5)
    expect(pickRung(1.521, undefined, true)).toBe(2)
    expect(pickRung(3.017, undefined, true)).toBe(3)
    expect(pickRung(3.021, undefined, true)).toBe(5)
  })

  test('the overrun a tolerated rung leaves out falls outside the frame', () => {
    const window = 260_066
    const longer = groupFeatures([
      new SimpleFeature({
        uniqueId: 'hg00133',
        refName: 'chr1',
        start: 196_640_000,
        end: 196_640_000 + window,
        strand: 1,
        assemblyName: 'anchor',
        mate: {
          assemblyName: 'peach',
          refName: 'Pp1',
          start: 1_000_000,
          end: 1_000_000 + 260_607,
        },
      }),
    ])
    const frame = computeRowFrame(longer, 'peach', window)!
    expect(frame.max - frame.min).toBe(window)
    expect(frame.fitMax - frame.fitMin).toBe(260_607)
    expect(frame.min - frame.fitMin).toBeCloseTo(270.5)
  })

  test('a lane covering exactly the anchor window sits at 1x', () => {
    const exact = groupFeatures([
      new SimpleFeature({
        uniqueId: 'whole-window',
        refName: 'chr1',
        start: 0,
        end: SPAN_BP,
        strand: 1,
        assemblyName: 'anchor',
        mate: {
          assemblyName: 'peach',
          refName: 'Pp1',
          start: 500_000,
          end: 500_000 + SPAN_BP,
        },
      }),
    ])
    const frame = computeRowFrame(exact, 'peach', SPAN_BP)!
    expect(frame.max - frame.min).toBe(SPAN_BP)
  })

  test('a lane 4% longer than the window sits at 1x', () => {
    const longer = groupFeatures([
      new SimpleFeature({
        uniqueId: 'whole-window',
        refName: 'chr1',
        start: 0,
        end: SPAN_BP,
        strand: 1,
        assemblyName: 'anchor',
        mate: {
          assemblyName: 'peach',
          refName: 'Pp1',
          start: 500_000,
          end: 500_000 + 1.04 * SPAN_BP,
        },
      }),
    ])
    expect(settle(longer).rung).toBe(1)
  })
})

describe('a stray piece', () => {
  // nameless records, whose evidence is their anchor bp
  const alignment = (
    uniqueId: string,
    start: number,
    end: number,
    mateStart: number,
    mateEnd = mateStart + end - start,
  ) =>
    new SimpleFeature({
      uniqueId,
      refName: 'chr1',
      start,
      end,
      strand: 1,
      assemblyName: 'anchor',
      mate: {
        assemblyName: 'peach',
        refName: 'Pp1',
        start: mateStart,
        end: mateEnd,
      },
    })

  test('an isolated piece off one end does not widen the rung', () => {
    const groups = groupFeatures([
      alignment('block', 0, 950, 500_000),
      alignment('stray', 960, 1000, 501_900),
    ])
    const frame = computeRowFrame(groups, 'peach', SPAN_BP)!
    expect(frame.max - frame.min).toBe(SPAN_BP)
    expect(frame.fitMax - frame.fitMin).toBe(950)
    expect(settle(groups).rung).toBe(1)
  })

  test('two halves under a window apart keep the rung that shows both', () => {
    const groups = groupFeatures([
      alignment('left', 0, 500, 500_000),
      alignment('right', 500, 1000, 501_400),
    ])
    expect(settle(groups).rung).toBe(2)
  })

  test('pieces under a window apart are one block, drawn whole', () => {
    const groups = groupFeatures([
      alignment('a0', 0, 100, 501_400, 501_500),
      alignment('a1', 100, 200, 501_550, 501_650),
      alignment('a2', 200, 400, 501_700, 502_000),
      alignment('b', 400, 1000, 503_000, 503_700),
    ])
    expect(settle(groups).rung).toBe(3)
  })

  test('a stray under a twentieth of the lane falls off however many there are', () => {
    const groups = groupFeatures([
      alignment('block', 0, 900, 500_000),
      alignment('s1', 900, 933, 501_200),
      alignment('s2', 933, 966, 501_500),
      alignment('s3', 966, 999, 501_800),
    ])
    const decision = settle(groups)
    expect(decision.rung).toBe(1)
    expect(decision.alsoAt).toEqual([])
  })

  // two halves of the window 1.5 windows apart in the lane
  const split = (leftEnd: number) =>
    groupFeatures([
      alignment('left', 0, leftEnd, 500_000),
      alignment('right', leftEnd, 1000, 500_000 + leftEnd + 1500),
    ])

  test('two blocks over a window apart draw the heavier and name the other', () => {
    const decision = settle(split(400))
    expect(decision.rung).toBe(1)
    expect([decision.fitMin, decision.fitMax]).toEqual([501_900, 502_500])
    expect(decision.alsoAt).toEqual([{ start: 500_000, end: 500_400 }])
  })

  test('two blocks a window apart that fit 1.5x together stay one', () => {
    const decision = settle(
      groupFeatures([
        alignment('a', 0, 300, 500_000),
        alignment('b', 300, 600, 501_350, 501_600),
      ]),
    )
    expect(decision.rung).toBe(1.5)
    expect(decision.alsoAt).toEqual([])
  })

  test('a pin draws the block it names', () => {
    const decision = decide(split(400), {
      pins: [{ lane: 'peach', refName: 'Pp1', at: 500_200 }],
    }).get('peach')!
    expect([decision.fitMin, decision.fitMax]).toEqual([500_000, 500_400])
    expect(decision.pinned).toBe(true)
    expect(decision.alsoAt).toEqual([{ start: 501_900, end: 502_500 }])
  })

  test('releasing a block pin decides as if the lane had never been pinned', () => {
    const groups = split(450)
    const pinned = decide(groups, {
      pins: [{ lane: 'peach', refName: 'Pp1', at: 500_200 }],
    })
    expect(pinned.get('peach')!.fitMin).toBe(500_000)
    expect(decide(groups, { previous: pinned }).get('peach')).toEqual(
      decide(groups).get('peach'),
    )
  })

  test('a small cluster the lane already draws stays in its block', () => {
    const lane = (smallBp: number) =>
      groupFeatures([
        alignment('block', 0, 900, 500_000),
        alignment('small', 1000 - smallBp, 1000, 501_300),
      ])
    expect(settle(lane(40)).fitMax).toBe(500_900)
    const held = settle(lane(80))
    expect(held.fitMax).toBe(501_380)
    const step = decide(lane(40), {
      previous: new Map([['peach', held]]),
    }).get('peach')!
    expect(step.fitMax).toBe(501_340)
  })

  test('a held block stays until the other clearly outweighs it', () => {
    const held = settle(split(550))
    expect(held.fitMin).toBe(500_000)
    const panned = decide(split(450), {
      previous: new Map([['peach', held]]),
    }).get('peach')!
    expect(panned.fitMin).toBe(500_000)
    const outweighed = decide(split(200), {
      previous: new Map([['peach', held]]),
    }).get('peach')!
    expect(outweighed.fitMin).toBe(501_700)
  })

  test('a collinear lane wider than a rung keeps the next one', () => {
    const groups = groupFeatures(
      [0, 250, 500, 750].map((start, i) =>
        alignment(`${i}`, start, start + 250, 500_000 + i * 295),
      ),
    )
    expect(settle(groups).rung).toBe(1.5)
  })

  test('a gene table weighs each gene once, so a lone short ortholog is no stray', () => {
    const groups = groupFeatures([
      pair('long', 'long', 0, { start: 500_000, end: 500_900 }),
      pair('a', 'a', 300, { start: 500_100 }),
      pair('b', 'b', 600, { start: 500_500 }),
      pair('far', 'far', 900, { start: 501_300, end: 501_340 }),
    ])
    expect(settle(groups).rung).toBe(1.5)
  })
})

describe('the contig', () => {
  // an alignment source: nameless records, whose evidence is their anchor bp
  const twoContigs = (pp1Bp: number, pp2Bp: number) =>
    groupFeatures([
      new SimpleFeature({
        uniqueId: 'a',
        refName: 'chr1',
        start: 100,
        end: 100 + pp1Bp,
        strand: 1,
        syntenyId: 1,
        mate: { assemblyName: 'peach', refName: 'Pp1', start: 1000, end: 1500 },
      }),
      new SimpleFeature({
        uniqueId: 'b',
        refName: 'chr1',
        start: 400,
        end: 400 + pp2Bp,
        strand: 1,
        syntenyId: 2,
        mate: { assemblyName: 'peach', refName: 'Pp2', start: 1000, end: 1500 },
      }),
    ])

  // a gene table: named rows, one vote each whatever the gene's length
  const genesOn = (pp1: number, pp2: number, pp2GeneBp = 60) =>
    groupFeatures([
      ...Array.from({ length: pp1 }, (_, i) =>
        pair(`a${i}`, `a${i}`, 100 + 80 * i, { start: 1000 + 80 * i }),
      ),
      ...Array.from({ length: pp2 }, (_, i) =>
        pair(`b${i}`, `b${i}`, 100 + 80 * (pp1 + i), {
          refName: 'Pp2',
          start: 1000 + 80 * i,
          end: 1000 + 80 * i + pp2GeneBp,
        }),
      ),
    ])

  test('is the one explaining the most anchor bp of an alignment', () => {
    expect(settle(twoContigs(100, 130)).refName).toBe('Pp2')
  })

  test('is the one holding the most genes of a gene table', () => {
    expect(settle(genesOn(3, 2)).refName).toBe('Pp1')
    expect(settle(genesOn(2, 3)).refName).toBe('Pp2')
  })

  test('one long gene does not outvote many short ones', () => {
    const groups = groupFeatures([
      ...Array.from({ length: 6 }, (_, i) =>
        pair(`a${i}`, `a${i}`, 100 + 80 * i, { start: 1000 + 80 * i }),
      ),
      new SimpleFeature({
        uniqueId: 'giant',
        refName: 'chr1',
        start: 600,
        end: 600 + 50_000,
        strand: 1,
        name: 'giant',
        mate: {
          assemblyName: 'peach',
          refName: 'Pp2',
          start: 1000,
          end: 51_000,
        },
      }),
    ])
    expect(settle(groups).refName).toBe('Pp1')
    expect(settle(groups).alsoOn).toEqual([])
  })

  test('holds against a challenger inside the switch margin', () => {
    const previous = new Map([['peach', settle(twoContigs(130, 100))]])
    expect(settle(twoContigs(100, 250), previous).refName).toBe('Pp1')
  })

  test('switches once the challenger clears it', () => {
    const previous = new Map([['peach', settle(twoContigs(130, 100))]])
    expect(settle(twoContigs(100, 310), previous).refName).toBe('Pp2')
  })

  test('names a contig explaining a comparable share, and not a repeat hit', () => {
    expect(settle(twoContigs(200, 130)).alsoOn).toEqual(['Pp2'])
    expect(settle(twoContigs(200, 30)).alsoOn).toEqual([])
    expect(settle(genesOn(8, 2)).alsoOn).toEqual(['Pp2'])
    expect(settle(genesOn(12, 1)).alsoOn).toEqual([])
  })

  test('names only the strongest few of a window scattered over many scaffolds', () => {
    let n = 0
    const scattered = groupFeatures(
      Array.from({ length: 10 }, (_, s) =>
        Array.from({ length: 10 - s }, (_, i) =>
          pair(`s${s}-${i}`, `s${s}-${i}`, 100 + 80 * n++, {
            refName: `scaffold_${s}`,
            start: 1000 + 80 * i,
          }),
        ),
      ).flat(),
    )
    const decision = settle(scattered)
    expect(decision.refName).toBe('scaffold_0')
    expect(decision.alsoOn).toEqual(['scaffold_1', 'scaffold_2', 'scaffold_3'])
    expect(decision.alsoOnMore).toBe(5)
  })

  test('a pin outranks the vote while the window still places on it', () => {
    const pins = [{ lane: 'peach', refName: 'Pp2' }]
    const decision = decide(twoContigs(200, 30), { pins }).get('peach')!
    expect(decision.refName).toBe('Pp2')
    expect(decision.pinned).toBe(true)
    expect(decision.alsoOn).toEqual(['Pp1'])
  })

  test('releasing a pin lets the lane vote fresh rather than hold the pinned contig', () => {
    const groups = twoContigs(180, 130)
    const pinned = decide(groups, {
      pins: [{ lane: 'peach', refName: 'Pp2' }],
    })
    expect(pinned.get('peach')!.refName).toBe('Pp2')

    const released = decide(groups, { previous: pinned }).get('peach')!
    expect(released.refName).toBe('Pp1')
    expect(released.pinned).toBe(false)

    const held = decide(groups, {
      previous: new Map([['peach', released]]),
    }).get('peach')!
    expect(held).toBe(released)
  })

  test('a contig the vote chose is held by the margin, pin or no pin', () => {
    const groups = twoContigs(180, 130)
    const voted = decide(twoContigs(100, 130))
    expect(voted.get('peach')!.refName).toBe('Pp2')
    expect(decide(groups, { previous: voted }).get('peach')!.refName).toBe(
      'Pp2',
    )
  })
})

describe('the orientation', () => {
  const anchors = [100, 250, 400, 550, 700, 850]
  const laneOrder = (mateStarts: number[]) =>
    groupFeatures(
      anchors.map((start, i) =>
        pair(`${i}`, `g${i}`, start, { start: 500_000 + mateStarts[i]! }),
      ),
    )
  const forwards = laneOrder(anchors)
  const mostlyBackwards = laneOrder([700, 550, 400, 250, 100, 850])
  const backwards = laneOrder([...anchors].reverse())
  const fewBackwards = groupFeatures(
    [100, 300, 500].map((start, i) =>
      pair(`${i}`, `g${i}`, start, { start: 500_000 + 600 - start }),
    ),
  )

  test('follows the majority on a fresh lane', () => {
    expect(settle(forwards).flipped).toBe(false)
    expect(settle(mostlyBackwards).flipped).toBe(true)
  })

  test('holds against a mixed window', () => {
    const previous = new Map([['peach', settle(forwards)]])
    expect(settle(mostlyBackwards, previous).flipped).toBe(false)
  })

  test('mirrors once nearly everything reads the other way', () => {
    const previous = new Map([['peach', settle(forwards)]])
    expect(settle(backwards, previous).flipped).toBe(true)
  })

  test('does not mirror a lane on three reversed genes', () => {
    expect(settle(fewBackwards).flipped).toBe(true)
    const previous = new Map([['peach', settle(forwards)]])
    expect(settle(fewBackwards, previous).flipped).toBe(false)
  })

  test('heavy forward runs are not outvoted by the small reversed hits between them', () => {
    const chainRun = (i: number, start: number) =>
      new SimpleFeature({
        uniqueId: `chain/${i}`,
        syntenyId: `chain/${i}`,
        refName: 'chr1',
        start,
        end: start + 100,
        strand: 1,
        assemblyName: 'anchor',
        mate: {
          assemblyName: 'peach',
          refName: 'Pp1',
          start: 500_000 + start,
          end: 500_000 + start + 100,
        },
      })
    const hit = (i: number, start: number, mateStart: number) =>
      new SimpleFeature({
        uniqueId: `hit/${i}`,
        syntenyId: `hit/${i}`,
        refName: 'chr1',
        start,
        end: start + 2,
        strand: -1,
        assemblyName: 'anchor',
        mate: {
          assemblyName: 'peach',
          refName: 'Pp1',
          start: mateStart,
          end: mateStart + 2,
        },
      })
    const interleaved = groupFeatures([
      chainRun(0, 100),
      hit(0, 210, 500_900),
      chainRun(1, 300),
      hit(1, 410, 500_050),
      chainRun(2, 500),
      hit(2, 610, 500_950),
      chainRun(3, 700),
      hit(3, 810, 500_020),
    ])
    expect(settle(interleaved).flipped).toBe(false)
  })

  test('a fresh lane sharing three groups is not set backwards by one reversed scrap', () => {
    const record = (
      id: string,
      start: number,
      end: number,
      mateStart: number,
      strand: 1 | -1,
    ) =>
      new SimpleFeature({
        uniqueId: id,
        syntenyId: id,
        refName: 'chr1',
        start,
        end,
        strand,
        assemblyName: 'anchor',
        mate: {
          assemblyName: 'peach',
          refName: 'Pp1',
          start: mateStart,
          end: mateStart + end - start,
        },
      })
    const oneChainTwoScraps = groupFeatures([
      record('scrap', 110, 112, 500_200, 1),
      record('chain', 100, 900, 500_100, 1),
      record('reversed', 850, 854, 500_300, -1),
    ])
    expect(settle(oneChainTwoScraps).flipped).toBe(false)
  })

  test('a lane one reversed record places runs backwards', () => {
    const oneRecord = (strand: 1 | -1) =>
      groupFeatures([
        new SimpleFeature({
          uniqueId: 'chain',
          refName: 'chr1',
          start: 100,
          end: 900,
          strand,
          assemblyName: 'anchor',
          mate: {
            assemblyName: 'peach',
            refName: 'Pp1',
            start: 500_100,
            end: 500_900,
          },
        }),
      ])
    expect(settle(oneRecord(-1)).flipped).toBe(true)
    expect(settle(oneRecord(1)).flipped).toBe(false)
  })

  const aligned = (
    id: string,
    start: number,
    length: number,
    mateStart: number,
    strand: 1 | -1,
    refName = 'chr1',
  ) =>
    new SimpleFeature({
      uniqueId: id,
      syntenyId: id,
      refName,
      start,
      end: start + length,
      strand,
      assemblyName: 'anchor',
      mate: {
        assemblyName: 'peach',
        refName: 'Pp1',
        start: mateStart,
        end: mateStart + length,
      },
    })

  test.each([
    { strand: 1, strayAt: 500_050, flipped: false },
    { strand: 1, strayAt: 501_050, flipped: false },
    { strand: -1, strayAt: 500_050, flipped: true },
    { strand: -1, strayAt: 501_050, flipped: true },
  ] as const)(
    'one long alignment on strand $strand outweighs a small hit at $strayAt',
    ({ strand, strayAt, flipped }) => {
      const groups = groupFeatures([
        aligned('chain', 50, 850, 500_100, strand),
        aligned('stray', 920, 5, strayAt, 1),
      ])
      expect(settle(groups).flipped).toBe(flipped)
      expect(
        decide(groups, { anchorReversed: true }).get('peach')!.flipped,
      ).toBe(flipped)
    },
  )

  test('alignments under two displayed contigs read their strand, however the contigs sort', () => {
    const groups = groupFeatures([
      aligned('a', 100, 300, 500_100, 1, 'chr2'),
      aligned('b', 500, 300, 500_500, 1, 'chr10'),
    ])
    expect(settle(groups).flipped).toBe(false)
  })

  test('a held lane turns for one alignment that fills the window, and matches a fresh load', () => {
    const forward = groupFeatures([aligned('fwd', 0, 1000, 500_000, 1)])
    const inversion = groupFeatures([aligned('inv', 0, 1000, 501_000, -1)])
    const held = new Map([['peach', settle(forward)]])
    expect(settle(inversion).flipped).toBe(true)
    expect(settle(inversion, held).flipped).toBe(true)
  })

  test('a held lane keeps its way while an inversion covers only part of the window', () => {
    const forward = groupFeatures([aligned('fwd', 0, 1000, 500_000, 1)])
    const entering = groupFeatures([
      aligned('fwd', 0, 300, 500_000, 1),
      aligned('inv', 300, 700, 500_300, -1),
    ])
    const held = new Map([['peach', settle(forward)]])
    expect(settle(entering, held).flipped).toBe(false)
  })

  const array = (start: number, length: number, mateStart: number) =>
    new SimpleFeature({
      ...aligned('array', start, length, mateStart, -1).toJSON(),
      type: 'array',
    })

  test('an array record on the reverse strand turns no lane an alignment places', () => {
    const between = groupFeatures([
      aligned('left', 0, 100, 500_000, 1),
      array(100, 800, 500_100),
      aligned('right', 900, 100, 500_900, 1),
    ])
    expect(settle(between).flipped).toBe(false)
  })

  test('a lane an array record alone places runs the way the array does, on a fresh load as walked into', () => {
    const inside = groupFeatures([array(0, 1000, 500_000)])
    const before = groupFeatures([
      aligned('left', 0, 500, 501_000, -1),
      array(500, 500, 500_500),
    ])
    expect(settle(before).flipped).toBe(true)
    expect(settle(inside, new Map([['peach', settle(before)]])).flipped).toBe(
      true,
    )
    expect(settle(inside).flipped).toBe(true)
  })

  test('a held lane keeps its way where a pan leaves only an array running against it', () => {
    const forward = groupFeatures([aligned('fwd', 0, 1000, 500_000, 1)])
    const inside = groupFeatures([array(0, 1000, 501_000)])
    const held = new Map([['peach', settle(forward)]])
    expect(settle(inside).flipped).toBe(true)
    expect(settle(inside, held).flipped).toBe(false)
  })

  // copies of one array all match the one lane gene, so they order nothing
  const tandemArray = (order: 1 | -1) =>
    groupFeatures([
      ...[300, 370, 440, 510, 580, 650].map((start, i) =>
        pair(`array${i}`, `array${i}`, start, { start: 500_500 }),
      ),
      pair('left', 'left', 100, { start: 500_500 - order * 350 }),
      pair('right', 'right', 850, { start: 500_500 + order * 350 }),
    ])

  test('a tandem array does not turn its lane against the genes beside it', () => {
    for (const anchorReversed of [false, true]) {
      const flippedOf = (order: 1 | -1) =>
        decide(tandemArray(order), { anchorReversed }).get('peach')!.flipped
      expect(flippedOf(-1)).toBe(true)
      expect(flippedOf(1)).toBe(false)
    }
  })

  test('a held lane turns past a tandem array once five genes read backwards, not for one displaced gene', () => {
    const held = new Map([['peach', settle(forwards)]])
    const array = [300, 340, 380, 420, 460].map((start, i) =>
      pair(`array${i}`, `array${i}`, start, { start: 500_500 }),
    )
    const gene = (start: number, mateStart: number) =>
      pair(`g${start}`, `g${start}`, start, { start: mateStart })
    expect(
      settle(groupFeatures([...array, gene(850, 500_150)]), held).flipped,
    ).toBe(false)
    expect(
      settle(
        groupFeatures([
          gene(50, 500_900),
          gene(150, 500_800),
          ...array,
          gene(750, 500_250),
          gene(850, 500_150),
        ]),
        held,
      ).flipped,
    ).toBe(true)
  })

  test('a lane under a flipped one still faces the way its own alignments run', () => {
    const block = (
      id: string,
      start: number,
      length: number,
      peach: number,
      cacao: number,
    ) =>
      new SimpleFeature({
        uniqueId: id,
        syntenyId: id,
        refName: 'chr1',
        start,
        end: start + length,
        strand: 1,
        assemblyName: 'anchor',
        mates: [
          {
            assemblyName: 'peach',
            refName: 'Pp1',
            start: peach,
            end: peach + length,
            orientation: -1,
          },
          {
            assemblyName: 'cacao',
            refName: 'Tc1',
            start: cacao,
            end: cacao + length,
            orientation: 1,
          },
        ],
      })
    const groups = groupFeatures([
      block('a', 50, 700, 500_250, 900_050),
      block('b', 760, 50, 500_190, 900_760),
      block('c', 820, 50, 500_130, 900_820),
    ])
    const lanes = decide(groups, { assemblyNames: ['peach', 'cacao'] })
    expect(lanes.get('peach')?.flipped).toBe(true)
    expect(lanes.get('cacao')?.flipped).toBe(false)
  })

  test('carries across a contig change rather than re-guessing', () => {
    const previous = new Map([['peach', settle(backwards)]])
    const mixed = [250, 100, 400, 550, 850, 700]
    const elsewhere = groupFeatures(
      anchors.map((start, i) =>
        pair(`${i}`, `g${i}`, start, {
          refName: 'Pp2',
          start: 900_000 + mixed[i]!,
        }),
      ),
    )
    const moved = settle(elsewhere, previous)
    expect(moved.refName).toBe('Pp2')
    expect(moved.flipped).toBe(true)
  })

  const flipOnPp1 = (flipped: boolean) => [
    { lane: 'peach', refName: 'Pp1', flipped },
  ]

  test('a flip pin outranks the vote and the deadband on its contig', () => {
    const fresh = decide(forwards, { pins: flipOnPp1(true) })
    expect(fresh.get('peach')!.flipped).toBe(true)
    expect(fresh.get('peach')!.orientationPinned).toBe(true)

    const previous = new Map([['peach', settle(forwards)]])
    const flipped = (groups: typeof forwards, pin: boolean) =>
      decide(groups, { previous, pins: flipOnPp1(pin) }).get('peach')!.flipped
    expect(flipped(backwards, false)).toBe(false)
    expect(flipped(mostlyBackwards, true)).toBe(true)
  })

  test('a flip pin survives a pan on its contig', () => {
    const pins = flipOnPp1(true)
    const pinned = decide(forwards, { pins })
    const panned = groupFeatures(
      [250, 400, 550, 700, 850, 1000].map((start, i) =>
        pair(`p${i}`, `g${i + 1}`, start, { start: 500_000 + start }),
      ),
    )
    const after = decide(panned, { previous: pinned, pins }).get('peach')!
    expect(after.flipped).toBe(true)
    expect(after.orientationPinned).toBe(true)
  })

  test('a flip pin lapses once the lane draws another contig', () => {
    const pins = flipOnPp1(true)
    const pinned = decide(forwards, { pins })
    const elsewhere = groupFeatures(
      anchors.map((start, i) =>
        pair(`${i}`, `g${i}`, start, {
          refName: 'Pp2',
          start: 900_000 + start,
        }),
      ),
    )
    const moved = decide(elsewhere, { previous: pinned, pins }).get('peach')!
    expect(moved.refName).toBe('Pp2')
    expect(moved.flipped).toBe(false)
    expect(moved.orientationPinned).toBe(false)
  })

  test('releasing a flip pin lets the lane vote fresh rather than hold it', () => {
    const pinned = decide(mostlyBackwards, { pins: flipOnPp1(false) })
    expect(pinned.get('peach')!.flipped).toBe(false)
    expect(settle(mostlyBackwards, pinned).flipped).toBe(true)
  })
})

test('a lane whose span is taken away decides as if it never had one', () => {
  const spanned = new Map([
    ['peach', { ...settle(collinear), span: { start: 500_100, end: 500_200 } }],
  ])
  const after = settle(collinear, spanned)
  expect(after.span).toBeUndefined()
  expect(after).toEqual(settle(collinear))
})

describe('the placement', () => {
  const shifted = (bp: number) =>
    groupFeatures(
      [100, 300, 500, 700].map((start, i) =>
        pair(`${i}`, `g${i}`, start, { start: 500_000 + start + bp }),
      ),
    )
  const first = settle(collinear)
  const previous = new Map([['peach', first]])

  test('holds while its frame still shows what it placed, near the anchor', () => {
    for (const bp of [12, 50]) {
      const held = settle(shifted(bp), previous)
      expect(held.pivotLaneBp).toBe(first.pivotLaneBp)
      expect(held.pivotAnchor).toEqual(first.pivotAnchor)
    }
  })

  test('re-aligns once what it should show has left the frame', () => {
    const slid = settle(shifted(700), previous)
    expect(slid.pivotLaneBp).not.toBe(first.pivotLaneBp)
    const frame = frameFromDecision(
      slid,
      px(slid.pivotAnchor.coord),
      SPAN_BP,
      WIDTH,
    )
    expect(rowFrameX(frame, 500_000 + 530 + 700, WIDTH)).toBeCloseTo(px(530))
  })

  test('re-aligns once its median sits a sixteenth of the width from the anchor, all still on screen', () => {
    const drifted = settle(shifted(125), previous)
    expect(drifted.pivotLaneBp).not.toBe(first.pivotLaneBp)
    expect(rowFrameX(frameOf(drifted), 500_000 + 530 + 125, WIDTH)).toBeCloseTo(
      px(530),
    )
  })

  describe('a held lane nudged off its alignment', () => {
    const nudged = (dxPx: number) =>
      nudgeDecision(first, dxPx, SPAN_BP / WIDTH, () => false)
    const mateMids = [130, 330, 530, 730].map(start => 500_000 + start)

    test('is kept as the same decision inside the bound', () => {
      const near = nudged(-40)
      expect(settle(collinear, new Map([['peach', near]]))).toBe(near)
    })

    test('re-aligns past the bound though everything it places is on screen', () => {
      const far = nudged(-100)
      const heldFrame = frameOf(far)
      for (const bp of mateMids) {
        const x = rowFrameX(heldFrame, bp, WIDTH)
        expect(x).toBeGreaterThan(0)
        expect(x).toBeLessThan(WIDTH)
      }
      const realigned = settle(collinear, new Map([['peach', far]]))
      expect(realigned).not.toBe(far)
      for (const bp of mateMids) {
        expect(rowFrameX(frameOf(realigned), bp, WIDTH)).toBeCloseTo(
          px(bp - 500_000),
        )
      }
    })
  })

  test('a zoom that changes the rung keeps the pivot while the frame still shows the content', () => {
    // at an 850 bp window these ten genes need rung 1.5
    const dense = groupFeatures(
      Array.from({ length: 10 }, (_, i) =>
        pair(`${i}`, `g${i}`, 50 + 100 * i, { start: 500_050 + 100 * i }),
      ),
    )
    const wide = settle(dense)
    const zoomedPx = (bp: number) => (bp / 850) * WIDTH
    const zoomed = decideLaneFrames({
      groups: dense,
      openingsOf: laneIndelsOf(dense).openings,
      assemblyNames: ['peach'],
      anchorX: new Map(
        dense.map(g => [g.key, zoomedPx((g.anchor.start + g.anchor.end) / 2)]),
      ),
      anchorCoordOf: g => ({
        refName: g.anchor.refName,
        coord: (g.anchor.start + g.anchor.end) / 2,
      }),
      pxOfAnchor: c => zoomedPx(c.coord),
      unitBp: 850,
      width: WIDTH,
      previous: new Map([['peach', wide]]),
    }).get('peach')!
    expect(wide.rung).toBe(1)
    expect(zoomed.rung).toBe(1.5)
    expect(zoomed.pivotAnchor).toEqual(wide.pivotAnchor)
    expect(zoomed.pivotLaneBp).toBe(wide.pivotLaneBp)
  })

  test('a settle that changes nothing returns the same decision', () => {
    expect(settle(collinear, previous)).toBe(first)
  })
})

function frameOf(decision: LaneDecision, anchorReversed = false) {
  const coord = decision.pivotAnchor.coord
  return frameFromDecision(
    decision,
    anchorReversed ? WIDTH - px(coord) : px(coord),
    SPAN_BP,
    WIDTH,
    anchorReversed,
  )
}

describe('a lane aligned past its fit', () => {
  const anchors = [100, 200, 300, 400, 500, 600, 700, 800, 900]
  // a 150 bp insertion on the lane after its third gene
  const inserted = groupFeatures(
    anchors.map((start, i) =>
      pair(`${i}`, `g${i}`, start, {
        start: 500_000 + start + (start > 300 ? 150 : 0),
      }),
    ),
  )
  const mateMid = (start: number) => 500_030 + start + (start > 300 ? 150 : 0)

  test('puts its median at zero offset, the minority off by the insertion', () => {
    const decision = settle(inserted)
    expect(decision.rung).toBe(1)
    const frame = frameOf(decision)
    for (const start of anchors) {
      expect(rowFrameX(frame, mateMid(start), WIDTH)).toBeCloseTo(
        start > 300 ? px(start + 30) : px(start + 30 - 150),
      )
    }
    expect(frame.min).toBeGreaterThan(decision.fitMin)
  })

  // the fresh alignment leaves the lane's first gene outside the frame
  test('holds its decision across a pan', () => {
    const first = decide(inserted)
    const panned = decide(inserted, { previous: first, panBp: 90 })
    expect(panned.get('peach')).toBe(first.get('peach'))
  })

  test('starts below zero where its contig starts inside the window', () => {
    const startsMidWindow = groupFeatures(
      anchors
        .filter(start => start >= 500)
        .map((start, i) =>
          pair(`${i}`, `g${i}`, start, { start: start - 480 }),
        ),
    )
    const frame = frameOf(settle(startsMidWindow))
    expect(frame.min).toBeCloseTo(-480)
    for (const start of anchors.filter(start => start >= 500)) {
      expect(rowFrameX(frame, start - 450, WIDTH)).toBeCloseTo(px(start + 30))
    }
  })
})

describe('the alignment weighs evidence as the contig vote does', () => {
  const shortStarts = [100, 200, 300, 400, 500, 600]
  // six short orthologs in place, and one long one whose mate sits 100 bp off
  const withLongGene = (longBp: number) =>
    groupFeatures([
      ...shortStarts.map((start, i) =>
        pair(`${i}`, `g${i}`, start, { start: 500_000 + start }),
      ),
      pair('long', 'long', 800, {
        start: 500_930 - longBp / 2,
        end: 500_930 + longBp / 2,
      }),
    ])

  test('a gene table aligns on its many short orthologs, not one long one', () => {
    const frame = frameOf(settle(withLongGene(400)))
    for (const start of shortStarts) {
      expect(rowFrameX(frame, 500_030 + start, WIDTH)).toBeCloseTo(
        px(start + 30),
      )
    }
  })

  test("a gene's span does not move the lane, only where it sits", () => {
    const short = frameOf(settle(withLongGene(200)))
    const long = frameOf(settle(withLongGene(400)))
    expect(long.min).toBeCloseTo(short.min)
  })

  // nameless records: one long block in place, three short hits 100 bp off
  test('an alignment aligns on its long block, not its short hits', () => {
    const record = (id: number, start: number, end: number, shift: number) =>
      new SimpleFeature({
        uniqueId: `r${id}`,
        refName: 'chr1',
        start,
        end,
        strand: 1,
        syntenyId: id,
        mate: {
          assemblyName: 'peach',
          refName: 'Pp1',
          start: 500_000 + start + shift,
          end: 500_000 + end + shift,
        },
      })
    const groups = groupFeatures([
      record(1, 100, 700, 0),
      record(2, 750, 780, 100),
      record(3, 800, 830, 100),
      record(4, 850, 880, 100),
    ])
    const frame = frameOf(settle(groups))
    expect(rowFrameX(frame, 500_400, WIDTH)).toBeCloseTo(px(400))
  })
})

describe('a group placed twice on a lane', () => {
  const twoCopies = groupFeatures([
    ...[100, 300, 500, 700].map((start, i) =>
      pair(`${i}`, `g${i}`, start, { start: 500_000 + start }),
    ),
    pair('dup-a', 'dup', 530, { start: 500_530 }),
    pair('dup-b', 'dup', 530, { start: 500_830 }),
  ])

  test('is two placements, so the collinear genes still sit under the anchor', () => {
    const frame = frameOf(settle(twoCopies))
    for (const start of [100, 300, 500, 700]) {
      expect(rowFrameX(frame, 500_030 + start, WIDTH)).toBeCloseTo(
        px(start + 30),
      )
    }
  })

  test('keeps the same decision as the lane without the second copy', () => {
    const one = frameOf(settle(collinear))
    const two = frameOf(settle(twoCopies))
    expect(two.min).toBeCloseTo(one.min)
    expect(two.flipped).toBe(one.flipped)
  })
})

function pairOn(
  assemblyName: string,
  name: string,
  start: number,
  mateStart: number,
  { refName = 'X1', strand = 1 } = {},
) {
  return new SimpleFeature({
    uniqueId: `${name}-${assemblyName}`,
    refName: 'chr1',
    start,
    end: start + 60,
    strand,
    name,
    assemblyName: 'anchor',
    mate: {
      assemblyName,
      refName,
      start: mateStart,
      end: mateStart + 60,
    },
  })
}

describe('a stack of two mate lanes', () => {
  const anchors = [100, 250, 400, 550, 700, 850]
  const lanes = ['peach', 'cacao']
  const stacked = (
    peachStarts: number[],
    cacaoStarts: number[],
    cacaoStrand = 1,
  ) =>
    groupFeatures([
      ...anchors.map((start, i) =>
        pairOn('peach', `g${i}`, start, 500_000 + peachStarts[i]!),
      ),
      ...anchors.map((start, i) =>
        pairOn('cacao', `g${i}`, start, 900_000 + cacaoStarts[i]!, {
          strand: cacaoStrand,
        }),
      ),
    ])
  const reversed = [...anchors].reverse()
  const bothCollinear = stacked(anchors, anchors)

  test('the lower lane lines up under the lane above, not under the anchor', () => {
    const first = decide(bothCollinear, { assemblyNames: lanes })
    // after a 60 bp drift peach's hold draws it 48 px right of the anchor
    const drifted = stacked(
      anchors.map(start => start + 60),
      anchors,
    )
    const second = decide(drifted, {
      assemblyNames: lanes,
      previous: new Map([['peach', first.get('peach')]]),
    })
    const peach = frameOf(second.get('peach')!)
    const cacao = frameOf(second.get('cacao')!)
    for (const [i, start] of anchors.entries()) {
      const peachX = rowFrameX(peach, 500_030 + start + 60, WIDTH)
      const cacaoX = rowFrameX(cacao, 900_030 + anchors[i]!, WIDTH)
      expect(peachX).toBeCloseTo(px(start + 30) + 48)
      expect(cacaoX).toBeCloseTo(peachX)
    }
  })

  test('lanes read against the anchor line up under it, not the lane above', () => {
    const first = decide(bothCollinear, {
      assemblyNames: lanes,
      vsAnchor: true,
    })
    const drifted = stacked(
      anchors.map(start => start + 60),
      anchors,
    )
    const second = decide(drifted, {
      assemblyNames: lanes,
      previous: new Map([['peach', first.get('peach')]]),
      vsAnchor: true,
    })
    const cacao = frameOf(second.get('cacao')!)
    for (const start of anchors) {
      expect(rowFrameX(cacao, 900_030 + start, WIDTH)).toBeCloseTo(
        px(start + 30),
      )
    }
  })

  test('orientation composes across a flipped middle lane', () => {
    // cacao collinear with peach reads backwards against the anchor
    const withPeach = decide(stacked(reversed, reversed, -1), {
      assemblyNames: lanes,
    })
    expect(withPeach.get('peach')!.flipped).toBe(true)
    expect(withPeach.get('cacao')!.flipped).toBe(true)

    const withAnchor = decide(stacked(reversed, anchors), {
      assemblyNames: lanes,
    })
    expect(withAnchor.get('peach')!.flipped).toBe(true)
    expect(withAnchor.get('cacao')!.flipped).toBe(false)
  })

  test('under a reversed anchor both lanes mirror with it and decide nothing', () => {
    const decisions = decide(bothCollinear, {
      assemblyNames: lanes,
      anchorReversed: true,
    })
    const peach = decisions.get('peach')!
    const cacao = decisions.get('cacao')!
    expect(peach.flipped).toBe(false)
    expect(cacao.flipped).toBe(false)
    const peachFrame = frameOf(peach, true)
    const cacaoFrame = frameOf(cacao, true)
    expect(peachFrame.flipped).toBe(true)
    expect(cacaoFrame.flipped).toBe(true)
    for (const start of anchors) {
      const x = WIDTH - px(start + 30)
      expect(rowFrameX(peachFrame, 500_030 + start, WIDTH)).toBeCloseTo(x)
      expect(rowFrameX(cacaoFrame, 900_030 + start, WIDTH)).toBeCloseTo(x)
    }
  })
})

// each record names one mate, so a lane shares no group with the lane above
describe('a star of pairwise records', () => {
  const record = (
    id: string,
    mateAssembly: string,
    [start, end]: [number, number],
    [mateStart, mateEnd]: [number, number],
  ) =>
    new SimpleFeature({
      uniqueId: id,
      refName: 'chr1',
      start,
      end,
      strand: 1,
      assemblyName: 'anchor',
      mate: {
        assemblyName: mateAssembly,
        refName: 'Pp1',
        start: mateStart,
        end: mateEnd,
      },
    })
  // a sign sum reads forward, yet nearly all the paired anchor bp reads backwards
  const peach = [
    record('heavy1', 'peach', [50, 400], [10_000, 10_350]),
    ...[0, 1, 2, 3].map(i =>
      record(
        `hit${i}`,
        'peach',
        [410 + 10 * i, 418 + 10 * i],
        [9500 + 10 * i, 9508 + 10 * i],
      ),
    ),
    record('heavy2', 'peach', [450, 800], [9000, 9350]),
  ]
  const cacao = [100, 300, 500, 700].map(start =>
    record(
      `c${start}`,
      'cacao',
      [start, start + 60],
      [900_000 + start, 900_060 + start],
    ),
  )

  test('a lane sharing nothing with the lane above votes against the anchor', () => {
    const groups = groupFeatures([...cacao, ...peach])
    expect(computeRowFrame(groups, 'peach', SPAN_BP)!.flipped).toBe(false)
    const decisions = decide(groups, { assemblyNames: ['cacao', 'peach'] })
    expect(decisions.get('peach')!.flipped).toBe(true)
    expect(decide(groups).get('peach')!.flipped).toBe(true)
  })
})

describe('a frozen lane', () => {
  const decision = settle(collinear)
  const frameOf = (d: LaneDecision, anchorReversed = false) =>
    frameFromDecision(
      d,
      anchorReversed
        ? WIDTH - px(d.pivotAnchor.coord)
        : px(d.pivotAnchor.coord),
      SPAN_BP,
      WIDTH,
      anchorReversed,
    )

  test('keeps its decision whatever the window now places', () => {
    const moved = groupFeatures(
      [100, 300, 500, 700].map((start, i) =>
        pair(`m${i}`, `g${i}`, start, { start: 700_000 + start }),
      ),
    )
    expect(decide(moved).get('peach')!.pivotLaneBp).not.toBeCloseTo(
      decision.pivotLaneBp,
    )
    expect(
      decide(moved, { frozen: new Map([['peach', decision]]) }).get('peach'),
    ).toBe(decision)
  })

  test('is what the lane below lines up on', () => {
    const cacao = [100, 300, 500, 700].map(
      (start, i) =>
        new SimpleFeature({
          uniqueId: `c${i}`,
          refName: 'chr1',
          start,
          end: start + 60,
          strand: 1,
          name: `g${i}`,
          assemblyName: 'anchor',
          mate: {
            assemblyName: 'cacao',
            refName: 'Tc1',
            start: 900_000 + start,
            end: 900_060 + start,
          },
        }),
    )
    const groups = groupFeatures([
      ...[100, 300, 500, 700].map((start, i) =>
        pair(`${i}`, `g${i}`, start, { start: 500_000 + start }),
      ),
      ...cacao,
    ])
    const assemblyNames = ['peach', 'cacao']
    const first = decide(groups, { assemblyNames })
    const slid = nudgeDecision(
      first.get('peach')!,
      100,
      SPAN_BP / WIDTH,
      () => false,
    )
    const next = decide(groups, {
      assemblyNames,
      frozen: new Map([['peach', slid]]),
    })
    expect(next.get('peach')).toBe(slid)
    const bp = 900_330
    expect(
      rowFrameX(frameOf(next.get('cacao')!), bp, WIDTH) -
        rowFrameX(frameOf(first.get('cacao')!), bp, WIDTH),
    ).toBeCloseTo(100, 0)
  })

  test('a nudge moves the content the way the drag went, mirrored or not', () => {
    for (const anchorReversed of [false, true]) {
      for (const flipped of [false, true]) {
        const d = { ...decision, flipped }
        const nudged = nudgeDecision(
          d,
          40,
          SPAN_BP / WIDTH,
          () => anchorReversed,
        )
        const bp = d.pivotLaneBp + 100
        expect(
          rowFrameX(frameOf(nudged, anchorReversed), bp, WIDTH) -
            rowFrameX(frameOf(d, anchorReversed), bp, WIDTH),
        ).toBeCloseTo(40)
      }
    }
  })
})

// anchor 20 kb, lane 12 kb: 6 kb aligned, 8 kb the lane lacks, 6 kb aligned
test('a lane aligns on a record cut along its alignment, not in proportion to it', () => {
  const record = new SimpleFeature({
    uniqueId: 'indel',
    refName: 'chr1',
    start: 100_000,
    end: 120_000,
    strand: 1,
    assemblyName: 'anchor',
    CIGAR: '6000M8000D6000M',
    mate: {
      assemblyName: 'peach',
      refName: 'Pp1',
      start: 500_000,
      end: 512_000,
    },
  })
  const ops = new Map([[record.id(), getAlignmentOps(record)!]])
  const panBp = 116_000
  const groups = groupFeatures([record]).map(group =>
    clipGroupToAnchor(group, panBp, panBp + SPAN_BP, ops),
  )
  const decision = decide(groups, { panBp }).get('peach')!
  const frame = frameFromDecision(
    decision,
    px(decision.pivotAnchor.coord - panBp),
    SPAN_BP,
    WIDTH,
  )
  // the walk maps anchor 116,500 to lane 508,500
  expect(rowFrameX(frame, 508_500, WIDTH)).toBeCloseTo(px(500), 0)
})

test('the pivot skips the nearest group when its centre has no px and takes the next', () => {
  const groups = groupFeatures([
    ...[100, 300, 500, 700].map((start, i) =>
      pair(`${i}`, `g${i}`, start, { start: 500_000 + start }),
    ),
    pair('seam', 'seam', 470, { start: 500_470 }),
  ])
  const decisions = decideLaneFrames({
    groups,
    openingsOf: laneIndelsOf(groups).openings,
    assemblyNames: ['peach'],
    anchorX: new Map(
      groups.map(g => [g.key, px((g.anchor.start + g.anchor.end) / 2)]),
    ),
    anchorCoordOf: g => ({
      refName: g.anchor.refName,
      coord: (g.anchor.start + g.anchor.end) / 2,
    }),
    pxOfAnchor: c => (c.coord === 500 ? undefined : px(c.coord)),
    unitBp: SPAN_BP,
    width: WIDTH,
    previous: new Map(),
  })
  expect(decisions.get('peach')?.pivotAnchor.coord).toBe(530)
})
