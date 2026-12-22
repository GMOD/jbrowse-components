import { junctionEnds } from '@jbrowse/core/util/svAlt'
import { junctionFlipsPanel } from '@jbrowse/sv-core'

import {
  JUNCTION_KINDS,
  kindFootDirections,
  splitClassOf,
} from '../features/junctions/junctionClass.ts'
import { junctionLaunch, splitReadLaunch } from './splitReadLaunch.ts'

import type { JunctionKind } from '../features/junctions/junctionClass.ts'

test("a launch frames the first junction and stops on each junction's ends", () => {
  const { feature, stops } = splitReadLaunch('read1', 'long', [
    { refName: 'chr22', start: 10_000, end: 10_500, strand: 1, clip: 0 },
    { refName: 'chr9', start: 20_000, end: 20_300, strand: -1, clip: 500 },
  ])
  expect(feature.toJSON()).toMatchObject({
    name: 'long',
    refName: 'chr22',
    start: 10_000,
    end: 10_500,
    strand: 1,
    mate: { refName: 'chr9', start: 20_000, end: 20_300, strand: -1 },
  })
  // the edge the read leaves chr22 by, and the edge it enters the reverse
  // chr9 segment by, which is that segment's high end
  expect(stops).toEqual([
    { refName: 'chr22', pos: 10_500, keeps: -1 },
    { refName: 'chr9', pos: 20_300, flip: true },
  ])
})

test.each([
  [1, 50_000],
  [-1, 59_999],
])(
  "a launch's feature puts the second end at the edge the read enters a %i segment by",
  (strand, matePos) => {
    const { feature } = splitReadLaunch('r1', 'read1', [
      { refName: 'chr1', start: 1000, end: 2000, strand: 1, clip: 0 },
      { refName: 'chr1', start: 50_000, end: 60_000, strand, clip: 1000 },
    ])
    expect(junctionEnds(feature)).toEqual({
      own: { refName: 'chr1', pos: 1999, keeps: -1 },
      mate: { refName: 'chr1', pos: matePos, keeps: strand },
    })
  },
)

// A stop's turn is the junction's: the second stop carries what the feature's
// own two ends say, and a segment on the other strand turns its panel.
test.each([
  [1, 1, false],
  [1, -1, true],
  [-1, 1, true],
  [-1, -1, false],
])(
  'read strands %i then %i: the second panel is flipped %s',
  (s1, s2, flipped) => {
    const { feature, stops } = splitReadLaunch('r', 'read', [
      { refName: 'chr1', start: 1000, end: 2000, strand: s1, clip: 0 },
      { refName: 'chr1', start: 50_000, end: 60_000, strand: s2, clip: 1000 },
    ])
    const ends = junctionEnds(feature)!
    expect(stops[1]!.flip).toBe(flipped)
    expect(junctionFlipsPanel(ends.own.keeps, ends.mate.keeps)).toBe(flipped)
  },
)

describe('a junction arc as a launch', () => {
  const junction = (kind: JunctionKind, feet = kindFootDirections(kind)) => ({
    refName: 'chr1',
    start: 2000,
    endRefName: kind === 'splitInterchrom' ? 'chr9' : 'chr1',
    end: 50_000,
    feet,
    count: 5,
    fwd: 0,
    rev: 0,
    strand: 0,
    motif: 0,
    kind,
    split: splitClassOf(kind),
    splitFraction: undefined,
    mapq0: [0, 0] as const,
    readGap: undefined,
  })

  // The launch frames the ends the arc's own feet draw: the base each arm
  // keeps, and the side it lies on.
  test.each([
    ['splitForward', -1, 1, false],
    ['gapDeletion', -1, 1, false],
    ['splitBack', 1, -1, false],
    ['splitInvLL', -1, -1, true],
    ['splitInvRR', 1, 1, true],
  ] as const)('%s', (kind, startKeeps, endKeeps, flip) => {
    const { feature, stops } = junctionLaunch(junction(kind))
    expect(junctionEnds(feature)).toEqual({
      own: {
        refName: 'chr1',
        pos: startKeeps === -1 ? 1999 : 2000,
        keeps: startKeeps,
      },
      mate: {
        refName: 'chr1',
        pos: endKeeps === -1 ? 49_999 : 50_000,
        keeps: endKeeps,
      },
    })
    expect(stops).toEqual([
      { refName: 'chr1', pos: 2000, keeps: startKeeps },
      { refName: 'chr1', pos: 50_000, flip },
    ])
  })

  test('a join between references takes its reads’ feet', () => {
    const { feature, stops } = junctionLaunch(
      junction('splitInterchrom', [1, 1]),
    )
    expect(junctionEnds(feature)).toEqual({
      own: { refName: 'chr1', pos: 2000, keeps: 1 },
      mate: { refName: 'chr9', pos: 50_000, keeps: 1 },
    })
    expect(stops[1]).toEqual({ refName: 'chr9', pos: 50_000, flip: true })
  })

  test('every kind but a splice launches a named feature', () => {
    for (const kind of JUNCTION_KINDS.filter(k => k !== 'splice')) {
      expect(junctionLaunch(junction(kind)).feature.get('name')).toBeTruthy()
    }
  })
})
