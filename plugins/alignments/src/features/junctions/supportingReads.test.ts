import { namesToBlock } from '@jbrowse/alignments-core'
import {
  SAM_FLAG_SECONDARY,
  SAM_FLAG_SUPPLEMENTARY,
} from '@jbrowse/cigar-utils'

import { makePileupDataResult } from '../../RenderAlignmentDataRPC/pileupData.fixture.ts'
import {
  GAP_DELETION,
  GAP_SKIP,
} from '../../shaders/slang/gap.consts.generated.ts'
import {
  joinSupportingReadSlots,
  junctionSupportingReadSlots,
} from './supportingReads.ts'

function region(
  gaps: [number, number, number, number][],
  readFlags?: number[],
) {
  return makePileupDataResult({
    gapPositions: new Uint32Array(gaps.flatMap(([s, e]) => [s, e])),
    gapTypes: new Uint8Array(gaps.map(([, , t]) => t)),
    gapReadIndices: new Uint32Array(gaps.map(([, , , r]) => r)),
    ...(readFlags ? { readFlags: new Uint16Array(readFlags) } : {}),
  })
}

const JUNCTION = {
  groupKey: 'g',
  refName: 'chr1',
  start: 100,
  end: 500,
  split: undefined,
}
const slot = (displayedRegionIndex: number, idx: number) => ({
  displayedRegionIndex,
  groupKey: 'g',
  idx,
})

test('finds the reads whose skip gap is exactly the junction', () => {
  const data = region([
    [100, 500, GAP_SKIP, 0],
    [100, 501, GAP_SKIP, 1],
    [100, 500, GAP_DELETION, 2],
    [100, 500, GAP_SKIP, 3],
  ])
  expect(
    junctionSupportingReadSlots(
      [{ displayedRegionIndex: 0, refName: 'chr1', data }],
      JUNCTION,
    ),
  ).toEqual([slot(0, 0), slot(0, 3)])
})

test('a gap deletion lights the primary and supplementary reads whose deletion gap is exactly it', () => {
  const data = region(
    [
      [100, 500, GAP_SKIP, 0],
      [100, 500, GAP_DELETION, 1],
      [100, 501, GAP_DELETION, 2],
      [100, 500, GAP_DELETION, 3],
      [100, 500, GAP_DELETION, 4],
    ],
    [0, 0, 0, SAM_FLAG_SUPPLEMENTARY, SAM_FLAG_SECONDARY],
  )
  expect(
    junctionSupportingReadSlots(
      [{ displayedRegionIndex: 0, refName: 'chr1', data }],
      { ...JUNCTION, kind: 'gapDeletion' },
    ),
  ).toEqual([slot(0, 1), slot(0, 3)])
})

test('finds a read in every region of its refName, and in no other', () => {
  const data = region([[100, 500, GAP_SKIP, 0]])
  expect(
    junctionSupportingReadSlots(
      [
        { displayedRegionIndex: 0, refName: 'chr1', data },
        { displayedRegionIndex: 1, refName: 'chr1', data },
        {
          displayedRegionIndex: 2,
          refName: 'chr2',
          data: region([[100, 500, GAP_SKIP, 1]]),
        },
        {
          displayedRegionIndex: 3,
          refName: undefined,
          data: region([[100, 500, GAP_SKIP, 2]]),
        },
      ],
      JUNCTION,
    ),
  ).toEqual([slot(0, 0), slot(1, 0)])
})

test('a split junction lights the reads whose segments join across it', () => {
  const data = makePileupDataResult({
    readPositions: new Uint32Array([
      33286412, 33286470, 33287468, 33287511, 1000, 1058, 33286412, 33286470,
    ]),
    readStrands: new Int8Array([1, 1, 1, 1]),
    readFlags: new Uint16Array([0, 0x800, 0, 0x100]),
    readClipAtStart: new Uint32Array([43, 0, 0, 43]),
    readSuppAlignments: [
      '11,33287469,+,43M58S,255,0;',
      '11,33286413,+,43S58M,255,0;',
      '11,5001,+,58S43M,255,0;',
      '11,33287469,+,43M58S,255,0;',
    ],
  })
  expect(
    junctionSupportingReadSlots(
      [{ displayedRegionIndex: 0, refName: 'chr11', data }],
      {
        groupKey: 'g',
        refName: 'chr11',
        start: 33286412,
        end: 33287511,
        split: 'splitBack',
      },
      refName => `chr${refName}`,
    ),
  ).toEqual([slot(0, 0), slot(0, 1)])
})

// Two reads of one molecule join chrA:20,100 to chrB:2,100, both feet running
// back: `a` leaves chrA forward and enters chrB reverse, and `b`, read from
// the other end, leaves chrB forward and enters chrA reverse. A strand facet
// puts `a`'s piece at the start, on chrA, in F and `b`'s in R.
describe('a join between references lights the reads its lane files', () => {
  const piece = (
    name: string,
    [start, end]: [number, number],
    strand: number,
    sa: string,
  ) =>
    makePileupDataResult({
      ...namesToBlock([name]),
      readPositions: new Uint32Array([start, end]),
      readStrands: new Int8Array([strand]),
      readFlags: new Uint16Array([0]),
      readClipAtStart: new Uint32Array([strand === 1 ? 0 : 100]),
      readAlignedBases: new Uint32Array([100]),
      readSuppAlignments: [sa],
    })
  const lanes = [
    {
      groupKey: 'F',
      displayedRegionIndex: 0,
      refName: 'chrA',
      data: piece('a', [20_000, 20_100], 1, 'chrB,2001,-,100M100S,60,0;'),
    },
    {
      groupKey: 'R',
      displayedRegionIndex: 0,
      refName: 'chrA',
      data: piece('b', [20_000, 20_100], -1, 'chrB,2001,+,100M100S,60,0;'),
    },
    {
      groupKey: 'R',
      displayedRegionIndex: 1,
      refName: 'chrB',
      data: piece('a', [2000, 2100], -1, 'chrA,20001,+,100M100S,60,0;'),
    },
    {
      groupKey: 'F',
      displayedRegionIndex: 1,
      refName: 'chrB',
      data: piece('b', [2000, 2100], 1, 'chrA,20001,-,100M100S,60,0;'),
    },
  ]
  const join = {
    refName: 'chrA',
    start: 20_100,
    endRefName: 'chrB',
    end: 2100,
    kind: 'splitInterchrom' as const,
    feet: [-1, -1] as const,
  }

  test("its pieces at the start in that lane, and the same reads' pieces at the end in any lane", () => {
    expect(joinSupportingReadSlots(lanes, { ...join, groupKey: 'F' })).toEqual([
      { displayedRegionIndex: 0, groupKey: 'F', idx: 0 },
      { displayedRegionIndex: 1, groupKey: 'R', idx: 0 },
    ])
    expect(joinSupportingReadSlots(lanes, { ...join, groupKey: 'R' })).toEqual([
      { displayedRegionIndex: 0, groupKey: 'R', idx: 0 },
      { displayedRegionIndex: 1, groupKey: 'F', idx: 0 },
    ])
  })

  test('its pieces at the end in that lane, where no piece at the start is loaded', () => {
    const ends = lanes.filter(l => l.refName === 'chrB')
    expect(joinSupportingReadSlots(ends, { ...join, groupKey: 'R' })).toEqual([
      { displayedRegionIndex: 1, groupKey: 'R', idx: 0 },
    ])
  })
})
