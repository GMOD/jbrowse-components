import { computeJunctions, gapDeletionJunctions } from './compute.ts'
import { GAP_DELETION_CODE, splitClassCode } from './junctionClass.ts'
import { mergeJunctions } from './junctions.ts'
import {
  DINUCLEOTIDE_UNKNOWN,
  SPLICE_MOTIF_NON_CANONICAL,
  SPLICE_MOTIF_UNKNOWN,
  spliceMotifLabel,
} from './motif.ts'

import type { CoverageGap } from '@jbrowse/alignments-core'

// a junction within one reference, which ships no partner and no feet
const WITHIN = {
  partnerRefName: '',
  startFoot: 0,
  endFoot: 0,
  mapq0: [0, 0] as [number, number],
}

// The strand and the motif are `mergeJunctions`' calls, not compute's — compute
// ships the raw votes and the two dinucleotides because a region holding one end
// of a junction can settle neither. One region through the merge is what these
// tests read them back through.
function merged(
  gaps: CoverageGap[],
  reference?: Parameters<typeof computeJunctions>[1],
) {
  return [
    ...mergeJunctions(
      [{ refName: 'chr1', data: computeJunctions(gaps, reference) }],
      { minReads: 0 },
    ).values(),
  ]
}

// `strand` here is getEffectiveStrand's output: +1/-1 for an XS/TS/ts-tagged
// read, 0 for an untagged one.
function skips(specs: { start: number; end: number; strand: number }[]) {
  return specs.map(s => ({
    ...s,
    type: 'skip',
    featureStrand: 1,
  })) as CoverageGap[]
}

function rep(n: number, start: number, end: number, strand: number) {
  return Array.from({ length: n }, () => ({ start, end, strand }))
}

test('emits one arc per junction, counting reads on every strand', () => {
  // A junction whose reads disagree used to become three arcs (fwd/rev/unknown)
  // with a byte-identical path — stacked on the same pixels with their count
  // labels piled on one point, the visible one advertising 20 of 25 reads.
  const { junctionX1, junctionX2, junctionCounts, junctionFwd, junctionRev } =
    computeJunctions(
      skips([
        ...rep(20, 100, 1100, 1),
        ...rep(3, 100, 1100, -1),
        ...rep(2, 100, 1100, 0),
      ]),
    )
  expect([...junctionX1]).toEqual([100])
  expect([...junctionX2]).toEqual([1100])
  expect([...junctionCounts]).toEqual([25])
  expect([...junctionFwd]).toEqual([20])
  expect([...junctionRev]).toEqual([3])
})

test('emits the split junctions after the N gaps, each with its class', () => {
  const back = splitClassCode('splitBack')
  const {
    junctionX1,
    junctionX2,
    junctionCounts,
    junctionSplitClass,
    junctionDonors,
  } = computeJunctions(skips(rep(4, 100, 1100, 1)), undefined, [
    { start: 100, end: 1100, splitClass: back, n: 3, ...WITHIN },
  ])
  expect([...junctionX1]).toEqual([100, 100])
  expect([...junctionX2]).toEqual([1100, 1100])
  expect([...junctionCounts]).toEqual([4, 3])
  expect([...junctionSplitClass]).toEqual([0, back])
  expect(junctionDonors[1]).toBe(DINUCLEOTIDE_UNKNOWN)
})

test('a split junction ships the deepest coverage at the feet inside its region', () => {
  const depths = new Float32Array(1000).fill(10)
  depths[199] = 40
  depths[200] = 30
  const { junctionDepths } = computeJunctions(
    skips(rep(4, 300, 400, 1)),
    undefined,
    [
      {
        start: 200,
        end: 5000,
        splitClass: splitClassCode('splitInvLL'),
        n: 3,
        ...WITHIN,
      },
      {
        start: 5000,
        end: 9000,
        splitClass: splitClassCode('splitBack'),
        n: 3,
        ...WITHIN,
      },
    ],
    { depths, start: 0, end: 1000 },
  )
  expect([...junctionDepths]).toEqual([0, 40, 0])
})

test('keeps distinct junctions apart', () => {
  const { junctionX1, junctionCounts } = computeJunctions(
    skips([...rep(4, 100, 300, 1), ...rep(7, 500, 900, 1)]),
  )
  expect([...junctionX1]).toEqual([100, 500])
  expect([...junctionCounts]).toEqual([4, 7])
})

test('a deletion gap is no splice junction', () => {
  const gaps = [
    { start: 100, end: 200, type: 'deletion', strand: 1, featureStrand: 1 },
    { start: 100, end: 200, type: 'skip', strand: 1, featureStrand: 1 },
  ] as CoverageGap[]
  expect([...computeJunctions(gaps).junctionCounts]).toEqual([1])
})

const PRIMARY = { flags: 0, mapq: 60 }
const SECONDARY = { flags: 256, mapq: 60 }

function deletion(readIndex: number, start: number, end: number) {
  return { readIndex, start, end, type: 'deletion' as const }
}

test('reads carrying one deletion to the base share a junction', () => {
  expect(
    gapDeletionJunctions(
      [deletion(0, 100, 400), deletion(1, 100, 400), deletion(2, 101, 400)],
      [PRIMARY, PRIMARY, PRIMARY],
    ),
  ).toEqual([
    { start: 100, end: 400, splitClass: GAP_DELETION_CODE, n: 2, ...WITHIN },
    { start: 101, end: 400, splitClass: GAP_DELETION_CODE, n: 1, ...WITHIN },
  ])
})

test('a deletion counts its reads at MAPQ 0, at both ends alike', () => {
  expect(
    gapDeletionJunctions(
      [deletion(0, 100, 400), deletion(1, 100, 400)],
      [PRIMARY, { flags: 0, mapq: 0 }],
    )[0],
  ).toMatchObject({ n: 2, mapq0: [1, 1] })
})

test('a split junction ships the read gap most of its reads carry', () => {
  const split = (readGaps: Map<number, number>) => ({
    start: 100,
    end: 400,
    splitClass: splitClassCode('splitInvLL'),
    n: 5,
    ...WITHIN,
    mapq0: [2, 0] as [number, number],
    readGaps,
  })
  const { junctionReadGaps, junctionReadGapReads, junctionMapq0 } =
    computeJunctions(skips(rep(1, 100, 1100, 1)), undefined, [
      split(
        new Map([
          [7, 1],
          [-3, 4],
        ]),
      ),
      // a tie goes to the gap nearest none
      split(
        new Map([
          [7, 2],
          [-3, 2],
          [9, 1],
        ]),
      ),
    ])
  expect([...junctionReadGaps]).toEqual([0, -3, -3])
  expect([...junctionReadGapReads]).toEqual([0, 4, 2])
  expect([...junctionMapq0]).toEqual([0, 0, 2, 0, 2, 0])
})

test('a deletion under 50 bp, a skip and a secondary read count nothing', () => {
  expect(
    gapDeletionJunctions(
      [
        deletion(0, 100, 149),
        deletion(0, 200, 250),
        { readIndex: 0, start: 300, end: 900, type: 'skip' },
        deletion(1, 200, 250),
      ],
      [PRIMARY, SECONDARY],
    ),
  ).toEqual([
    { start: 200, end: 250, splitClass: GAP_DELETION_CODE, n: 1, ...WITHIN },
  ])
})

test('a gapped and a split deletion on one span stay two junctions', () => {
  const data = computeJunctions([], undefined, [
    {
      start: 100,
      end: 400,
      splitClass: splitClassCode('splitForward'),
      n: 6,
      ...WITHIN,
    },
    { start: 100, end: 400, splitClass: GAP_DELETION_CODE, n: 32, ...WITHIN },
  ])
  const out = [
    ...mergeJunctions([{ refName: 'chr1', data }], { minReads: 0 }).values(),
  ]
  expect(
    out.map(j => ({ count: j.count, kind: j.kind, split: j.split })),
  ).toEqual([
    { count: 6, kind: 'splitForward', split: 'splitForward' },
    { count: 32, kind: 'gapDeletion', split: undefined },
  ])
  expect(new Set(out.map(j => j.key)).size).toBe(2)
})

test('an untagged junction is unknown, not reverse', () => {
  // No read carries a strand tag (e.g. default STAR output without
  // --outSAMstrandField), so there is no vote either way.
  expect(merged(skips(rep(5, 100, 1100, 0)))[0]!.strand).toBe(0)
})

test('untagged reads abstain rather than outvoting a tagged strand', () => {
  // 3 forward-tagged + 3 untagged is a forward junction: "no tag" is a missing
  // vote, not a third competing strand.
  const [j] = merged(skips([...rep(3, 100, 1100, 1), ...rep(3, 100, 1100, 0)]))
  expect(j!.strand).toBe(1)
  expect(j!.count).toBe(6)
})

test('contradictory strand tags tint the junction as ambiguous', () => {
  // Equal forward/reverse support (overlapping antisense genes) genuinely can't
  // be called, so it gets the neutral color rather than an arbitrary winner.
  expect(
    merged(skips([...rep(4, 100, 1100, 1), ...rep(4, 100, 1100, -1)]))[0]!
      .strand,
  ).toBe(0)
})

test('the dominant strand tints a junction whose reads mostly agree', () => {
  expect(
    merged(skips([...rep(2, 100, 1100, 1), ...rep(9, 100, 1100, -1)]))[0]!
      .strand,
  ).toBe(-1)
})

describe('splice motifs', () => {
  // A 20 bp reference starting at absolute bp 1000. The intron [1004, 1016)
  // starts with GT and ends with AG on the plus strand.
  const plus = { sequence: 'ACCAGTAAGTCCCTAGCCTT', start: 1000 }

  test('reads the donor and acceptor dinucleotides off the reference', () => {
    const [j] = merged(skips(rep(3, 1004, 1016, 0)), plus)
    expect(j!.motif).toBe(1)
    expect(spliceMotifLabel(j!.motif)).toBe('GT-AG (canonical)')
    // untagged reads take the strand the motif implies
    expect(j!.strand).toBe(1)
  })

  test('a reverse-strand motif is the same label on the other strand', () => {
    // CT...AC is GT-AG read on the minus strand
    const minus = { sequence: 'ACCACTAAGTCCCTACCCTT', start: 1000 }
    const [j] = merged(skips(rep(3, 1004, 1016, 0)), minus)
    expect(j!.motif).toBe(2)
    expect(spliceMotifLabel(j!.motif)).toBe('GT-AG (canonical)')
    expect(j!.strand).toBe(-1)
  })

  test('strand tags outvote the motif', () => {
    expect(merged(skips(rep(3, 1004, 1016, -1)), plus)[0]!.strand).toBe(-1)
  })

  test('anything else is non-canonical, and case does not matter', () => {
    const [j] = merged(skips(rep(1, 1004, 1016, 0)), {
      sequence: 'accaggaagtcccttgcctt',
      start: 1000,
    })
    expect(j!.motif).toBe(SPLICE_MOTIF_NON_CANONICAL)
    expect(spliceMotifLabel(j!.motif)).toBe('non-canonical')
  })

  test('an end outside the fetched sequence leaves that half unknown', () => {
    // Each half is reported on its own: the acceptor of the first junction and
    // the donor of the second fall outside the window, and the OTHER end of
    // each is still read, ready for a region that covers its partner.
    const { junctionDonors, junctionAcceptors } = computeJunctions(
      skips([...rep(1, 1004, 1030, 0), ...rep(1, 990, 1016, 0)]),
      plus,
    )
    expect(junctionDonors[0]).not.toBe(DINUCLEOTIDE_UNKNOWN)
    expect(junctionAcceptors[0]).toBe(DINUCLEOTIDE_UNKNOWN)
    expect(junctionDonors[1]).toBe(DINUCLEOTIDE_UNKNOWN)
    expect(junctionAcceptors[1]).not.toBe(DINUCLEOTIDE_UNKNOWN)
    expect(
      merged(
        skips([...rep(1, 1004, 1030, 0), ...rep(1, 990, 1016, 0)]),
        plus,
      ).map(j => [j.motif, j.strand]),
    ).toEqual([
      [SPLICE_MOTIF_UNKNOWN, 0],
      [SPLICE_MOTIF_UNKNOWN, 0],
    ])
  })

  test('an intron too short to hold two distinct dinucleotides is unknown', () => {
    const { junctionDonors, junctionAcceptors } = computeJunctions(
      skips(rep(1, 1004, 1007, 0)),
      plus,
    )
    expect([...junctionDonors]).toEqual([DINUCLEOTIDE_UNKNOWN])
    expect([...junctionAcceptors]).toEqual([DINUCLEOTIDE_UNKNOWN])
  })

  test('no reference means every motif is unknown', () => {
    expect(merged(skips(rep(1, 1004, 1016, 0)))[0]!.motif).toBe(
      SPLICE_MOTIF_UNKNOWN,
    )
    expect(spliceMotifLabel(SPLICE_MOTIF_UNKNOWN)).toBeUndefined()
  })
})
