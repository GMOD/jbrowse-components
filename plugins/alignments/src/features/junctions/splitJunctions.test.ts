import { namesToBlock } from '@jbrowse/alignments-core'
import {
  SAM_FLAG_FIRST_IN_PAIR,
  SAM_FLAG_PAIRED,
  SAM_FLAG_SECOND_IN_PAIR,
  SAM_FLAG_SUPPLEMENTARY,
} from '@jbrowse/cigar-utils'

import { basePileupDataResult } from '../../RenderAlignmentDataRPC/pileupData.fixture.ts'
import { nextRefsToTable } from '../../shared/readNextRefs.ts'
import { computeArcsFromPileupData } from '../arcs/arcs.fixture.ts'
import { SPLIT_INTERCHROM_CODE, splitClassCode } from './junctionClass.ts'
import {
  computeSplitJunctions,
  fetchedSplitSegments,
} from './splitJunctions.ts'

import type { FeatureData } from '../../shared/webglRpcTypes.ts'
import type { JunctionSplitClass } from './junctionClass.ts'

interface Rec {
  name: string
  start: number
  end: number
  strand: number
  clip: number
  sa: string
  flags?: number
  // the read bases the record aligns, its span unless given
  alignedBases?: number
  mapq?: number
}

function records(recs: Rec[]) {
  return {
    features: recs.map(
      (r, i) =>
        ({
          id: i,
          start: r.start,
          end: r.end,
          flags: r.flags ?? 0,
          mapq: r.mapq ?? 60,
          insertSize: 0,
          pairOrientation: 0,
          strand: r.strand,
        }) satisfies FeatureData,
    ),
    suppAlignments: recs.map(r => r.sa),
    clipAtStart: recs.map(r => r.clip),
    alignedBases: recs.map(r => r.alignedBases ?? r.end - r.start),
    readNames: namesToBlock(recs.map(r => r.name)),
  }
}

// One group's junctions in a region whose whole fetch is `fetch`, less what
// their reads say of them, which `evidence` reads.
function count(refName: string, recs: Rec[], fetch = recs) {
  return counted(refName, recs, fetch).map(
    ({ mapq0: _mapq0, readGaps: _readGaps, ...rest }) => rest,
  )
}

function evidence(refName: string, recs: Rec[]) {
  return counted(refName, recs).map(({ n, mapq0, readGaps }) => ({
    n,
    mapq0,
    readGaps: [...(readGaps ?? [])],
  }))
}

function counted(refName: string, recs: Rec[], fetch = recs) {
  return computeSplitJunctions({
    refName,
    ...records(recs),
    fetched: fetchedSplitSegments([records(fetch)]),
  })
}

const junction = (
  start: number,
  end: number,
  split: JunctionSplitClass,
  n = 1,
) => ({
  start,
  end,
  splitClass: splitClassCode(split),
  n,
  partnerRefName: '',
  startFoot: 0,
  endFoot: 0,
})

// A join to a piece on another reference, from this region's breakend.
const join = (
  start: number,
  partnerRefName: string,
  end: number,
  [startFoot, endFoot]: [number, number],
  n = 1,
) => ({
  start,
  end,
  splitClass: SPLIT_INTERCHROM_CODE,
  n,
  partnerRefName,
  startFoot,
  endFoot,
})

// SRR1636985.796622 at circHIPK3: the read starts on the exon's last 43 bases
// (the SA segment) and carries on into its first 58 (the primary record).
const HIPK3_PRIMARY: Rec = {
  name: 'SRR1636985.796622',
  start: 33286412,
  end: 33286470,
  strand: 1,
  clip: 43,
  sa: 'chr11,33287469,+,43M58S,255,0;',
}
const HIPK3_SUPPLEMENTARY: Rec = {
  name: 'SRR1636985.796622',
  start: 33287468,
  end: 33287511,
  strand: 1,
  clip: 0,
  sa: 'chr11,33286413,+,43S58M,255,0;',
  flags: SAM_FLAG_SUPPLEMENTARY,
}

test('a read crossing the circle joint counts one duplication-type junction', () => {
  expect(count('chr11', [HIPK3_PRIMARY])).toEqual([
    junction(33286412, 33287511, 'splitBack'),
  ])
})

test('a minus-strand read crosses its joint from the other side', () => {
  expect(
    count('chr11', [
      {
        name: 'r',
        start: 5000,
        end: 5043,
        strand: -1,
        clip: 58,
        sa: 'chr11,1001,-,43S58M,255,0;',
      },
    ]),
  ).toEqual([junction(1000, 5043, 'splitBack')])
})

test('segments running forward make a deletion-type junction', () => {
  expect(
    count('chr11', [
      {
        name: 'r',
        start: 1000,
        end: 1058,
        strand: 1,
        clip: 0,
        sa: 'chr11,5001,+,58S43M,255,0;',
      },
    ]),
  ).toEqual([junction(1058, 5000, 'splitForward')])
})

test('a strand flip whose lower foot extends left is an LL inversion', () => {
  expect(
    count('chr1', [
      {
        name: 'r',
        start: 1000,
        end: 1100,
        strand: 1,
        clip: 0,
        sa: 'chr1,2001,-,100M100S,60,0;',
      },
    ]),
  ).toEqual([junction(1100, 2100, 'splitInvLL')])
})

test('a strand flip whose lower foot extends right is an RR inversion', () => {
  expect(
    count('chr1', [
      {
        name: 'r',
        start: 1000,
        end: 1100,
        strand: 1,
        clip: 100,
        sa: 'chr1,2001,-,100S100M,60,0;',
      },
    ]),
  ).toEqual([junction(1000, 2000, 'splitInvRR')])
})

test('a rolling-circle read counts every crossing of its joint, as the arcs do', () => {
  const middle: Rec = {
    name: 'circle',
    start: 1000,
    end: 1500,
    strand: 1,
    clip: 500,
    sa: 'chr1,1001,+,500M1000S,60,0;chr1,1001,+,1000S500M,60,0;',
  }
  const first: Rec = {
    ...middle,
    clip: 0,
    sa: 'chr1,1001,+,500S500M500S,60,0;chr1,1001,+,1000S500M,60,0;',
  }
  const last: Rec = {
    ...middle,
    clip: 1000,
    sa: 'chr1,1001,+,500M1000S,60,0;chr1,1001,+,500S500M500S,60,0;',
  }
  const twice = [junction(1000, 1500, 'splitBack', 2)]
  expect(count('chr1', [middle])).toEqual(twice)
  expect(count('chr1', [first, middle])).toEqual(twice)
  expect(count('chr1', [first, middle, last])).toEqual(twice)
})

test('a piece on another chromosome joins there, and breaks the adjacency it sits between', () => {
  expect(
    count('chr1', [
      {
        name: 'r',
        start: 5000,
        end: 5050,
        strand: 1,
        clip: 0,
        sa: 'chr5,101,+,50S50M50S,60,0;chr1,1001,+,100S50M,60,0;',
      },
    ]),
  ).toEqual([join(5050, 'chr5', 100, [-1, 1])])
})

// The first piece of a read on chr1:1000-1100, the second on chr2:5000-5100,
// on each pair of strands, and the feet each region's copy of the join
// carries: a foot lies over the arm the read keeps, behind the first piece's
// read-trailing edge and ahead of the second's read-leading edge.
describe.each([
  { strands: '++', first: 1, second: 1, chr1: [1100, -1], chr2: [5000, 1] },
  { strands: '+-', first: 1, second: -1, chr1: [1100, -1], chr2: [5100, -1] },
  { strands: '-+', first: -1, second: 1, chr1: [1000, 1], chr2: [5000, 1] },
  { strands: '--', first: -1, second: -1, chr1: [1000, 1], chr2: [5100, -1] },
] as const)(
  'a join between chromosomes on strands $strands',
  ({ first, second, chr1, chr2 }) => {
    const sign = (strand: number) => (strand === 1 ? '+' : '-')
    const firstPiece: Rec = {
      name: 'r',
      start: 1000,
      end: 1100,
      strand: first,
      clip: 0,
      sa: `chr2,5001,${sign(second)},${second === 1 ? '100S100M' : '100M100S'},60,0;`,
    }
    const secondPiece: Rec = {
      name: 'r',
      start: 5000,
      end: 5100,
      strand: second,
      clip: 100,
      sa: `chr1,1001,${sign(first)},${first === 1 ? '100M100S' : '100S100M'},60,0;`,
      flags: SAM_FLAG_SUPPLEMENTARY,
    }
    test('the first piece’s region joins it to the second’s breakend', () => {
      expect(count('chr1', [firstPiece])).toEqual([
        join(chr1[0], 'chr2', chr2[0], [chr1[1], chr2[1]]),
      ])
    })
    test('the second piece’s region joins it back, feet swapped', () => {
      expect(count('chr2', [secondPiece])).toEqual([
        join(chr2[0], 'chr1', chr1[0], [chr2[1], chr1[1]]),
      ])
    })
  },
)

test('a join between chromosomes draws only between pieces placed above MAPQ 0', () => {
  const rec: Rec = {
    name: 'r',
    start: 1000,
    end: 1100,
    strand: 1,
    clip: 0,
    sa: 'chr2,5001,+,100S100M,0,0;',
  }
  const placedPartner = { ...rec, sa: 'chr2,5001,+,100S100M,60,0;' }
  expect(count('chr1', [rec])).toEqual([])
  expect(count('chr1', [{ ...placedPartner, mapq: 0 }])).toEqual([])
  expect(count('chr1', [placedPartner])).toEqual([
    join(1100, 'chr2', 5000, [-1, 1]),
  ])
})

describe('what the reads of a junction say of it', () => {
  // 100 bases on 1000-1100, then 100 on 5000-5100: a deletion-type join.
  const first = (name: string, sa: string, mapq = 60): Rec => ({
    name,
    start: 1000,
    end: 1100,
    strand: 1,
    clip: 0,
    sa,
    mapq,
  })

  test('a piece at MAPQ 0 is counted at its own end, the read still counting', () => {
    expect(
      evidence('chr1', [
        first('a', 'chr1,5001,+,100S100M,0,0;'),
        first('b', 'chr1,5001,+,100S100M,60,0;', 0),
        first('c', 'chr1,5001,+,100S100M,60,0;'),
      ]),
    ).toEqual([{ n: 3, mapq0: [1, 1], readGaps: [[0, 3]] }])
  })

  // The same read off the other strand meets the high piece first.
  test('the ends are the genome’s, not the read’s', () => {
    expect(
      evidence('chr1', [
        {
          name: 'r',
          start: 5000,
          end: 5100,
          strand: -1,
          clip: 0,
          sa: 'chr1,1001,-,100M100S,0,0;',
        },
      ]),
    ).toEqual([{ n: 1, mapq0: [1, 0], readGaps: [[0, 1]] }])
  })

  test('bases between the pieces are a gap, bases both align a negative one', () => {
    expect(
      evidence('chr1', [
        first('inserted', 'chr1,5001,+,104S96M,60,0;'),
        first('shared', 'chr1,5001,+,97S103M,60,0;'),
        first('sharedToo', 'chr1,5001,+,97S103M,60,0;'),
      ]),
    ).toEqual([
      {
        n: 3,
        mapq0: [0, 0],
        readGaps: [
          [4, 1],
          [-3, 2],
        ],
      },
    ])
  })
})

test('a primary and its supplementary count the read once, together or apart', () => {
  const expected = [junction(33286412, 33287511, 'splitBack')]
  expect(count('chr11', [HIPK3_PRIMARY, HIPK3_SUPPLEMENTARY])).toEqual(expected)
  expect(count('chr11', [HIPK3_SUPPLEMENTARY])).toEqual(expected)
  expect(count('chr11', [HIPK3_PRIMARY])).toEqual(expected)
})

// A read folding back on chr1, its forward record fetched cut to its last 50
// bases as a clip trimmed to a window leaves it, while the reverse record's SA
// tag still names it whole. Matched by clip alone, the reverse record found no
// fetched predecessor and counted the junction a second time.
test('a record trimmed after alignment still counts its read once', () => {
  const foldBack = (trimmed: boolean): Rec[] => [
    {
      name: 'r',
      start: trimmed ? 1050 : 1000,
      end: 1100,
      strand: 1,
      clip: trimmed ? 50 : 0,
      sa: 'chr1,1151,-,100M100S,60,0;',
    },
    {
      name: 'r',
      start: 1150,
      end: 1250,
      strand: -1,
      clip: 100,
      flags: SAM_FLAG_SUPPLEMENTARY,
      sa: 'chr1,1001,+,100M100S,60,0;',
    },
  ]
  const expected = [junction(1100, 1250, 'splitInvLL')]
  expect(count('chr1', foldBack(false))).toEqual(expected)
  expect(count('chr1', foldBack(true))).toEqual(expected)
})

// The later piece's SA tag names the earlier one whole, so it states the
// breakend the cut record lost, once for the read.
test.each([
  ['both ends', 1500, 4500, 500],
  ['its junction side', 1000, 4500, 0],
  ['its far side', 1500, 5000, 500],
])(
  'a record trimmed at %s counts one junction, at the breakend',
  (_, start, end, clip) => {
    for (const later of [true, false]) {
      const cut = {
        name: 'r',
        start,
        end,
        strand: 1,
        clip,
        sa: 'chr1,9001,+,4000S4000M,60,0;',
      }
      const whole = {
        name: 'r',
        start: 9000,
        end: 13_000,
        strand: 1,
        clip: 4000,
        flags: SAM_FLAG_SUPPLEMENTARY,
        sa: 'chr1,1001,+,4000M4000S,60,0;',
      }
      expect(count('chr1', later ? [cut, whole] : [whole, cut])).toEqual([
        junction(5000, 9000, 'splitForward'),
      ])
    }
  },
)

test('a junction lands in the group holding its earlier segment', () => {
  const fetch = [HIPK3_PRIMARY, HIPK3_SUPPLEMENTARY]
  expect(count('chr11', [HIPK3_SUPPLEMENTARY], fetch)).toEqual([
    junction(33286412, 33287511, 'splitBack'),
  ])
  expect(count('chr11', [HIPK3_PRIMARY], fetch)).toEqual([])
})

// A deletion-type junction whose two feet sit in two displayed regions: a
// plus-strand read's earlier segment holds the lower foot, a minus-strand
// read's the upper one, so each region fetches the earlier segment of one read
// and the later segment of the other.
test('every region holding a junction foot counts all its reads', () => {
  const seg =
    (name: string, strand: number) =>
    (start: number, clip: number, sa: string): Rec => ({
      name,
      start,
      end: start + 100,
      strand,
      clip,
      sa,
    })
  const plus = seg('plus', 1)
  const minus = seg('minus', -1)
  const lower = [
    plus(900, 0, 'chr1,5001,+,100S100M,60,0;'),
    minus(900, 100, 'chr1,5001,-,100S100M,60,0;'),
  ]
  const upper = [
    plus(5000, 100, 'chr1,901,+,100M100S,60,0;'),
    minus(5000, 0, 'chr1,901,-,100M100S,60,0;'),
  ]
  const expected = [junction(1000, 5000, 'splitForward', 2)]
  expect(count('chr1', lower)).toEqual(expected)
  expect(count('chr1', upper)).toEqual(expected)
})

test('each mate crossing a junction counts, as N gaps do', () => {
  const mate = (flags: number, strand: number) => ({
    name: 'pair',
    strand,
    flags: SAM_FLAG_PAIRED | flags,
  })
  expect(
    count('chr1', [
      {
        ...mate(SAM_FLAG_FIRST_IN_PAIR, 1),
        start: 1000,
        end: 1060,
        clip: 50,
        sa: 'chr1,1951,+,50M60S,60,0;',
      },
      {
        ...mate(SAM_FLAG_FIRST_IN_PAIR | SAM_FLAG_SUPPLEMENTARY, 1),
        start: 1950,
        end: 2000,
        clip: 0,
        sa: 'chr1,1001,+,50H60M,60,0;',
      },
      {
        ...mate(SAM_FLAG_SECOND_IN_PAIR, -1),
        start: 1000,
        end: 1070,
        clip: 0,
        sa: 'chr1,1941,-,60M70S,60,0;',
      },
      {
        ...mate(SAM_FLAG_SECOND_IN_PAIR | SAM_FLAG_SUPPLEMENTARY, -1),
        start: 1940,
        end: 2000,
        clip: 70,
        sa: 'chr1,1001,-,60S70M,60,0;',
      },
    ]),
  ).toEqual([junction(1000, 2000, 'splitBack', 2)])
})

test('two reads over one joint count two', () => {
  expect(
    count('chr11', [HIPK3_PRIMARY, { ...HIPK3_PRIMARY, name: 'other' }]),
  ).toEqual([junction(33286412, 33287511, 'splitBack', 2)])
})

test('a nameless read counts nothing, as it draws no read arc', () => {
  expect(
    count('chr11', [
      { ...HIPK3_PRIMARY, name: '' },
      { ...HIPK3_SUPPLEMENTARY, name: '' },
    ]),
  ).toEqual([])
})

test('a secondary alignment counts nothing', () => {
  expect(count('chr11', [{ ...HIPK3_PRIMARY, flags: 0x100 }])).toEqual([])
})

test('a junction spanning megabases counts like any other', () => {
  expect(
    count('chr11', [
      { ...HIPK3_PRIMARY, sa: 'chr11,43287469,+,43M58S,255,0;' },
    ]),
  ).toEqual([junction(33286412, 43287511, 'splitBack')])
})

test('an SA entry without a CIGAR, span or position joins nothing', () => {
  const seg = { name: 'r', start: 1000, end: 1100, strand: 1, clip: 50 }
  expect(count('chr1', [{ ...seg, sa: 'chr1,501,+,*,60,0;' }])).toEqual([])
  expect(count('chr1', [{ ...seg, sa: 'chr1,x,+,10M,60,0;' }])).toEqual([])
  expect(count('chr1', [{ ...seg, sa: 'chr1,501,+,40S,60,0;' }])).toEqual([])
  expect(
    count('chr1', [{ ...seg, sa: 'chr1,501,+;chr1,2001,+,60S40M,60,0;' }]),
  ).toEqual([junction(1100, 2000, 'splitForward')])
})

// The read arcs chain the same records (`collectPendingArcs`) and coalesce a
// junction's connections into `support`; the junction count must be that number.
test('the junction count is the read arcs support for the same junction', () => {
  const recs: Rec[] = [
    HIPK3_PRIMARY,
    HIPK3_SUPPLEMENTARY,
    { ...HIPK3_PRIMARY, name: 'primaryOnly' },
    { ...HIPK3_SUPPLEMENTARY, name: 'supplementaryOnly' },
    {
      name: 'circle',
      start: 33286412,
      end: 33287511,
      strand: 1,
      clip: 1099,
      sa: 'chr11,33286413,+,1099M1099S,60,0;',
    },
    {
      name: 'circle',
      start: 33286412,
      end: 33287511,
      strand: 1,
      clip: 0,
      sa: 'chr11,33286413,+,1099S1099M,60,0;',
    },
  ]
  const [junctions, ...rest] = count('chr11', recs)
  const { arcs } = computeArcsFromPileupData(
    new Map([
      [
        0,
        {
          ...basePileupDataResult(recs.length),
          readPositions: new Uint32Array(recs.flatMap(r => [r.start, r.end])),
          readFlags: new Uint16Array(recs.map(r => r.flags ?? 0)),
          readStrands: new Int8Array(recs.map(r => r.strand)),
          readClipAtStart: new Uint32Array(recs.map(r => r.clip)),
          readSuppAlignments: recs.map(r => r.sa),
          ...namesToBlock(recs.map(r => r.name)),
          ...nextRefsToTable(recs.map(() => '')),
        },
      ],
    ]),
    [
      {
        refName: 'chr11',
        start: 33280000,
        end: 33290000,
        displayedRegionIndex: 0,
      },
    ],
    {},
  )
  expect(rest).toEqual([])
  expect(junctions).toEqual(junction(33286412, 33287511, 'splitBack', 4))
  expect(
    arcs.map(a => [
      Math.min(a.p1.bp, a.p2.bp),
      Math.max(a.p1.bp, a.p2.bp),
      a.support,
    ]),
  ).toEqual([[junctions!.start, junctions!.end, junctions!.n]])
})
