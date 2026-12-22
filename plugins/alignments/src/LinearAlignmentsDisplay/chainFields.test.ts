import { namesToBlock } from '@jbrowse/alignments-core'
import {
  SAM_FLAG_FIRST_IN_PAIR,
  SAM_FLAG_PAIRED,
  SAM_FLAG_REVERSE,
  SAM_FLAG_SECOND_IN_PAIR,
  SAM_FLAG_SECONDARY,
  SAM_FLAG_SUPPLEMENTARY,
} from '@jbrowse/cigar-utils'
import { adapterRefNameText } from '@jbrowse/core/util'

import { baseWorkerPileupData } from '../RenderAlignmentDataRPC/pileupData.fixture.ts'
import {
  CHAIN_SPLIT_INTERCHROM,
  CHAIN_SPLIT_SAME_STRAND,
  CHAIN_SPLIT_INVERTED,
  CHAIN_SPLIT_INV_LL,
  CHAIN_SPLIT_INV_RR,
  CHAIN_SUPP_NONE,
  CHAIN_SUPP_PRESENT,
} from '../shared/types.ts'
import { attachChainFields, buildReadIdsByChainName } from './chainFields.ts'
import { readColorCategory } from './colorUtils.ts'

import type {
  ChainPileupData,
  WorkerPileupData,
} from '../RenderAlignmentDataRPC/types.ts'

interface Read {
  id: string
  name: string
  start?: number
  end?: number
  flags?: number
  strand?: number
  pairOrientation?: number
  insertSize?: number
  sa?: string
  clip?: number
  alignedBases?: number
}

// One region's worth of the per-read arrays the pass reads, as the worker
// ships them: the QNAMEs as a block, ids as string keys.
function region(reads: Read[]): WorkerPileupData {
  return {
    ...baseWorkerPileupData(reads.length),
    readKeys: reads.map(r => r.id),
    ...namesToBlock(reads.map(r => r.name)),
    readPositions: Uint32Array.from(
      reads.flatMap(r => [r.start ?? 0, r.end ?? 100]),
    ),
    readFlags: Uint16Array.from(reads.map(r => r.flags ?? 0)),
    readStrands: Int8Array.from(reads.map(r => r.strand ?? 1)),
    readPairOrientations: Uint8Array.from(
      reads.map(r => r.pairOrientation ?? 0),
    ),
    readInsertSizes: Float32Array.from(reads.map(r => r.insertSize ?? 0)),
    readSuppAlignments: reads.some(r => r.sa !== undefined)
      ? reads.map(r => r.sa ?? '')
      : undefined,
    readClipAtStart: Uint32Array.from(reads.map(r => r.clip ?? 0)),
    readAlignedBases: Uint32Array.from(reads.map(r => r.alignedBases ?? 0)),
  }
}

// Ungrouped: the one lane, its regions indexed in order.
function ungrouped(...regions: WorkerPileupData[]) {
  return new Map([['', new Map(regions.map((r, i) => [i, r]))]])
}

function attached(...regions: WorkerPileupData[]) {
  const lane = attachChainFields(ungrouped(...regions)).get('')!
  return regions.map((_, i) => lane.get(i)!)
}

function fills(data: ChainPileupData) {
  return [...data.readChainHasSupp]
}

function colored(data: ChainPileupData) {
  const bake = {
    ...data,
    readFillColors: new Uint32Array(data.readStrands.length),
  }
  return [...data.readStrands].map((_, i) =>
    readColorCategory(i, bake, 'insertSizeAndOrientation', { unit: 'chain' }),
  )
}

const PRIMARY_FWD = { flags: 0, strand: 1 }
const PRIMARY_REV = { flags: SAM_FLAG_REVERSE, strand: -1 }
const SUPP_FWD = { flags: SAM_FLAG_SUPPLEMENTARY, strand: 1 }
const SUPP_REV = {
  flags: SAM_FLAG_SUPPLEMENTARY | SAM_FLAG_REVERSE,
  strand: -1,
}
const READ1 = SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR
const READ2 = SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR

describe('one region', () => {
  test('mates sharing a QNAME form one chain, bounded by both', () => {
    const [r] = attached(
      region([
        { id: 'r1.2', name: 'r1', start: 400, end: 500 },
        { id: 'r1.1', name: 'r1', start: 0, end: 100 },
        { id: 'r2.1', name: 'r2', start: 900, end: 950 },
      ]),
    )
    expect(r!.chainNames).toEqual(['r1', 'r2'])
    expect([...r!.readChainIndices]).toEqual([0, 0, 1])
    expect([...r!.chainAbsMinStarts]).toEqual([0, 900])
    expect([...r!.chainAbsMaxEnds]).toEqual([500, 950])
    expect([...r!.chainFirstReadIndices]).toEqual([0, 2])
    expect(fills(r!)).toEqual([
      CHAIN_SUPP_NONE,
      CHAIN_SUPP_NONE,
      CHAIN_SUPP_NONE,
    ])
  })

  test('a supplementary alignment chains with its primary', () => {
    const [r] = attached(
      region([
        { id: 'p', name: 'r1', ...PRIMARY_FWD },
        { id: 's', name: 'r1', start: 900, end: 950, ...SUPP_FWD },
      ]),
    )
    expect(r!.chainNames).toEqual(['r1'])
    expect(fills(r!)).toEqual([CHAIN_SUPP_PRESENT, CHAIN_SUPP_PRESENT])
  })

  test('a supplementary takes its primary’s pair orientation, copy-on-write', () => {
    // The primary pair is LL (abnormal); the split segment's own record
    // computes a divergent LR, which under the pair-orientation field would
    // paint it the normal grey.
    const raw = region([
      { id: 'p', name: 'r1', flags: READ1, pairOrientation: 4 },
      {
        id: 's',
        name: 'r1',
        flags: READ1 | SAM_FLAG_SUPPLEMENTARY,
        pairOrientation: 1,
      },
    ])
    const [r] = attached(raw)
    expect([...r!.readPairOrientations]).toEqual([4, 4])
    expect([...raw.readPairOrientations]).toEqual([4, 1])
  })

  test('a region with nothing to correct keeps the worker’s orientation array', () => {
    const raw = region([
      { id: 'p', name: 'r1', flags: READ1, pairOrientation: 1 },
      { id: 'm', name: 'r1', flags: READ2, pairOrientation: 1 },
    ])
    const [r] = attached(raw)
    expect(r!.readPairOrientations).toBe(raw.readPairOrientations)
  })

  test('read1’s inverted supplementary marks both read1 segments, not read2', () => {
    const [r] = attached(
      region([
        { id: 'p1', name: 'r1', flags: READ1, strand: 1 },
        {
          id: 's1',
          name: 'r1',
          start: 900,
          end: 950,
          flags: READ1 | SAM_FLAG_SUPPLEMENTARY | SAM_FLAG_REVERSE,
          strand: -1,
        },
        { id: 'p2', name: 'r1', flags: READ2 | SAM_FLAG_REVERSE, strand: -1 },
      ]),
    )
    const split = CHAIN_SUPP_PRESENT | CHAIN_SPLIT_INVERTED
    expect(fills(r!)).toEqual([split, split, CHAIN_SUPP_PRESENT])
  })

  test('a co-linear supplementary splits at a deletion', () => {
    const [r] = attached(
      region([
        { id: 'p1', name: 'r1', flags: READ1, strand: 1 },
        {
          id: 's1',
          name: 'r1',
          start: 900,
          end: 950,
          flags: READ1 | SAM_FLAG_SUPPLEMENTARY,
          strand: 1,
        },
      ]),
    )
    const split = CHAIN_SUPP_PRESENT | CHAIN_SPLIT_SAME_STRAND
    expect(fills(r!)).toEqual([split, split])
  })

  test('a second-in-pair inverted supplementary marks the read2 mate', () => {
    const [r] = attached(
      region([
        { id: 'p1', name: 'r1', flags: READ1, strand: 1 },
        { id: 'p2', name: 'r1', flags: READ2, strand: 1 },
        {
          id: 's2',
          name: 'r1',
          start: 900,
          end: 950,
          flags: READ2 | SAM_FLAG_SUPPLEMENTARY | SAM_FLAG_REVERSE,
          strand: -1,
        },
      ]),
    )
    const split = CHAIN_SUPP_PRESENT | CHAIN_SPLIT_INVERTED
    expect(fills(r!)).toEqual([CHAIN_SUPP_PRESENT, split, split])
  })

  test('an unpaired inverted split sets no mate kind', () => {
    const [r] = attached(
      region([
        { id: 'p', name: 'r1', ...PRIMARY_FWD },
        { id: 's', name: 'r1', start: 900, end: 950, ...SUPP_REV },
      ]),
    )
    expect(fills(r!)).toEqual([CHAIN_SUPP_PRESENT, CHAIN_SUPP_PRESENT])
  })

  test('a secondary alignment does not chain with its primary', () => {
    // A competing mapping of the same read to another locus renders standalone
    const [r] = attached(
      region([
        { id: 'p', name: 'r1' },
        {
          id: 'sec',
          name: 'r1',
          start: 5000,
          end: 5100,
          flags: SAM_FLAG_SECONDARY,
        },
      ]),
    )
    expect(r!.chainNames).toHaveLength(2)
    expect(r!.chainNames.filter(n => n === 'r1')).toHaveLength(1)
  })

  test('nameless features (PAF/synteny blocks) each stand alone', () => {
    const [r] = attached(
      region([
        { id: 'a', name: '', start: 0, end: 100 },
        { id: 'b', name: '', start: 5000, end: 5100 },
        { id: 'c', name: '', start: 900_000, end: 900_100 },
      ]),
    )
    expect(r!.chainNames).toHaveLength(3)
    expect([...r!.chainAbsMinStarts]).toEqual([0, 5000, 900_000])
    expect([...r!.chainAbsMaxEnds]).toEqual([100, 5100, 900_100])
  })

  test('a lone read packs by its |TLEN|, a multi-read chain by its span', () => {
    const [r] = attached(
      region([
        { id: 'lone', name: 'r1', start: 0, end: 100, insertSize: 350 },
        { id: 'a', name: 'r2', start: 200, end: 300, insertSize: 9000 },
        { id: 'b', name: 'r2', start: 600, end: 700, insertSize: 9000 },
        { id: 'unset', name: 'r3', start: 0, end: 100 },
      ]),
    )
    expect([...r!.chainDistances]).toEqual([350, 500, 100])
  })
})

// STK11's molecule: forward flanks around a reverse middle that the aligner
// flagged primary. Each piece paints its own mapping strand, whatever the
// primary's.
describe('a split read whose primary maps reverse, attached and colored', () => {
  test('in one region', () => {
    const [r] = attached(
      region([
        { id: 'left', name: 'mol', start: 0, end: 100, ...SUPP_FWD },
        { id: 'mid', name: 'mol', start: 400, end: 500, ...PRIMARY_REV },
        { id: 'right', name: 'mol', start: 900, end: 950, ...SUPP_FWD },
      ]),
    )
    expect(colored(r!)).toEqual(['fwdStrand', 'revStrand', 'fwdStrand'])
  })

  test('with the primary in another region', () => {
    const [a, b] = attached(
      region([{ id: 'mid', name: 'mol', ...PRIMARY_REV }]),
      region([{ id: 'right', name: 'mol', ...SUPP_FWD }]),
    )
    expect([...colored(a!), ...colored(b!)]).toEqual(['revStrand', 'fwdStrand'])
  })
})

// The interchromosomal fusion the mode exists for: one window holds each
// molecule's primary, the other its supplementary, and no worker call saw both.
describe('a chain split across two displayed regions', () => {
  const chr9 = region([
    { id: 's', name: 'mol', start: 100, end: 200, ...SUPP_REV },
  ])

  test('the primary side learns it is part of a split chain', () => {
    const chr22 = region([{ id: 'p', name: 'mol', ...PRIMARY_FWD }])
    const [a, b] = attached(chr22, chr9)
    expect(fills(a!)).toEqual([CHAIN_SUPP_PRESENT])
    expect(fills(b!)).toEqual([CHAIN_SUPP_PRESENT])
  })

  test('a mate’s split kind is classified against its primary in the other region', () => {
    const suppSide = region([
      {
        id: 's',
        name: 'pair',
        flags: READ1 | SAM_FLAG_SUPPLEMENTARY,
        strand: 1,
      },
    ])
    const primarySide = region([
      { id: 'p', name: 'pair', flags: READ1 | SAM_FLAG_REVERSE, strand: -1 },
    ])
    const [a, b] = attached(suppSide, primarySide)
    const split = CHAIN_SUPP_PRESENT | CHAIN_SPLIT_INVERTED
    expect(fills(a!)).toEqual([split])
    expect(fills(b!)).toEqual([split])
  })

  // "View split alignment regions" opens one window per segment, and with the
  // supplementary coloring off the pair-orientation field reads this array.
  test('a supplementary takes the orientation of a primary in another region', () => {
    const primarySide = region([
      { id: 'p', name: 'pair', flags: READ1, pairOrientation: 4 },
      { id: 'm', name: 'pair', flags: READ2, pairOrientation: 4 },
    ])
    const suppSide = region([
      {
        id: 's',
        name: 'pair',
        flags: READ1 | SAM_FLAG_SUPPLEMENTARY,
        pairOrientation: 1,
      },
    ])
    const [, b] = attached(primarySide, suppSide)
    expect([...b!.readPairOrientations]).toEqual([4])
  })

  test('a chain living in one region keeps that region’s answer', () => {
    const local = region([
      { id: 'p', name: 'local', ...PRIMARY_FWD },
      { id: 's', name: 'local', start: 900, end: 950, ...SUPP_REV },
      { id: 'o', name: 'other', ...PRIMARY_FWD },
    ])
    const far = region([{ id: 'f', name: 'far', ...PRIMARY_FWD }])
    const [a, b] = attached(local, far)
    expect(fills(a!)).toEqual([
      CHAIN_SUPP_PRESENT,
      CHAIN_SUPP_PRESENT,
      CHAIN_SUPP_NONE,
    ])
    expect(fills(b!)).toEqual([CHAIN_SUPP_NONE])
  })
})

describe('the SA tag marks a chain split whichever pieces are loaded', () => {
  const toRevOnB = 'ctgB,5001,-,60S40M,60,0;'
  const toFwdOnA = 'ctgA,1,+,60M40S,60,0;'
  const split = CHAIN_SUPP_PRESENT | CHAIN_SPLIT_INVERTED

  test('an unpaired primary with no supplementary loaded paints its own strand', () => {
    const [r] = attached(
      region([
        { id: 'f', name: 'fwd', ...PRIMARY_FWD, sa: toRevOnB },
        { id: 'r', name: 'rev', ...PRIMARY_REV, sa: toFwdOnA },
      ]),
    )
    expect(colored(r!)).toEqual(['fwdStrand', 'revStrand'])
  })

  test('an unpaired primary answers the same with its supplementary loaded, in one region or two', () => {
    const primary = { id: 'p', name: 'mol', ...PRIMARY_FWD, sa: toRevOnB }
    const supp = {
      id: 's',
      name: 'mol',
      start: 5000,
      end: 5040,
      ...SUPP_REV,
      sa: toFwdOnA,
    }
    const [alone] = attached(region([primary]))
    const [together] = attached(region([primary, supp]))
    const [a, b] = attached(region([primary]), region([supp]))
    const [suppAlone] = attached(region([supp]))
    expect(fills(alone!)).toEqual([CHAIN_SUPP_PRESENT])
    expect(fills(together!)).toEqual([CHAIN_SUPP_PRESENT, CHAIN_SUPP_PRESENT])
    expect([...fills(a!), ...fills(b!)]).toEqual(fills(together!))
    expect(fills(suppAlone!)).toEqual([CHAIN_SUPP_PRESENT])
    expect(colored(alone!)).toEqual(['fwdStrand'])
    expect(colored(together!)).toEqual(['fwdStrand', 'revStrand'])
  })

  // read1 maps forward and its supplementary reverse, an inversion junction;
  // read2 is a plain mate
  const p1 = { id: 'p1', name: 'pair', flags: READ1, strand: 1, sa: toRevOnB }
  const s1 = {
    id: 's1',
    name: 'pair',
    start: 5000,
    end: 5040,
    flags: READ1 | SAM_FLAG_SUPPLEMENTARY | SAM_FLAG_REVERSE,
    strand: -1,
    sa: toFwdOnA,
  }
  const p2 = {
    id: 'p2',
    name: 'pair',
    start: 300,
    end: 400,
    flags: READ2 | SAM_FLAG_REVERSE,
    strand: -1,
  }

  test('a mate primary whose supplementary is off screen takes its split kind from its SA', () => {
    const [all] = attached(region([p1, s1, p2]))
    const [noSupp] = attached(region([p1, p2]))
    expect(fills(all!)).toEqual([split, split, CHAIN_SUPP_PRESENT])
    expect(fills(noSupp!)).toEqual([split, CHAIN_SUPP_PRESENT])
  })

  test('a mate supplementary whose primary is off screen takes the primary’s strand from its SA', () => {
    const [noPrimary] = attached(region([s1, p2]))
    const [a, b] = attached(region([s1]), region([p2]))
    expect(fills(noPrimary!)).toEqual([split, CHAIN_SUPP_PRESENT])
    expect([...fills(a!), ...fills(b!)]).toEqual([split, CHAIN_SUPP_PRESENT])
  })

  test('each piece of a three-piece mate alone knows every junction', () => {
    const both =
      CHAIN_SUPP_PRESENT |
      CHAIN_SPLIT_INVERTED |
      CHAIN_SPLIT_SAME_STRAND |
      CHAIN_SPLIT_INTERCHROM
    const primary = {
      id: 'q',
      name: 'three',
      flags: READ1,
      strand: 1,
      sa: 'ctgB,5001,+,40S30M30S,60,0;ctgC,9001,-,30M70S,60,0;',
    }
    const coLinear = {
      id: 'qa',
      name: 'three',
      clip: 40,
      flags: READ1 | SAM_FLAG_SUPPLEMENTARY,
      strand: 1,
      sa: 'ctgA,1,+,40M60S,60,0;ctgC,9001,-,30M70S,60,0;',
    }
    const inverted = {
      id: 'qb',
      name: 'three',
      clip: 70,
      flags: READ1 | SAM_FLAG_SUPPLEMENTARY | SAM_FLAG_REVERSE,
      strand: -1,
      sa: 'ctgA,1,+,40M60S,60,0;ctgB,5001,+,40S30M30S,60,0;',
    }
    const [all] = attached(region([primary, coLinear, inverted]))
    expect(fills(all!)).toEqual([both, both, both])
    for (const piece of [primary, coLinear, inverted]) {
      const [r] = attached(region([piece]))
      expect(fills(r!)).toEqual([both])
    }
  })

  test('a read with an empty SA stays unsplit beside one that has a tag', () => {
    const [r] = attached(
      region([
        { id: 'p', name: 'plain', ...PRIMARY_FWD, sa: '' },
        { id: 'q', name: 'mol', ...PRIMARY_REV, sa: toFwdOnA },
      ]),
    )
    expect(fills(r!)).toEqual([CHAIN_SUPP_NONE, CHAIN_SUPP_PRESENT])
    expect(colored(r!)[0]).not.toBe('fwdStrand')
  })

  test('a region with no SA tag at all answers from the loaded records alone', () => {
    const raw = region([{ id: 'p', name: 'mol', ...PRIMARY_FWD }])
    expect(raw.readSuppAlignments).toBeUndefined()
    expect(fills(attached(raw)[0]!)).toEqual([CHAIN_SUPP_NONE])
  })
})

// A facet on a fragment-level dimension files a region holding only a
// supplementary under the supplementary's OWN value (`chainRepresentative` falls
// back to it), so its primary sits in another lane. The union is by name
// across lanes, or the two halves of one molecule never meet.
test('the union reaches a primary filed in another lane', () => {
  const byGroup = new Map([
    [
      '4',
      new Map([
        [
          0,
          region([{ id: 'p', name: 'mol', flags: READ1, pairOrientation: 4 }]),
        ],
      ]),
    ],
    [
      '1',
      new Map([
        [
          1,
          region([
            {
              id: 's',
              name: 'mol',
              flags: READ1 | SAM_FLAG_SUPPLEMENTARY,
              pairOrientation: 1,
            },
          ]),
        ],
      ]),
    ],
  ])
  const out = attachChainFields(byGroup)
  const primary = out.get('4')!.get(0)!
  const supp = out.get('1')!.get(1)!
  expect(fills(primary)).toEqual([CHAIN_SUPP_PRESENT | CHAIN_SPLIT_SAME_STRAND])
  expect(fills(supp)).toEqual([CHAIN_SUPP_PRESENT | CHAIN_SPLIT_SAME_STRAND])
  expect([...supp.readPairOrientations]).toEqual([4])
})

test('the per-region pass is reused for a re-spread region', () => {
  // `withInsertSizeBand` re-spreads a region when a band is pinned, so the
  // memo keys on the fetched `readKeys` rather than the wrapping object.
  const raw = region([
    { id: 'p', name: 'r1', ...PRIMARY_FWD },
    { id: 's', name: 'r1', start: 900, end: 950, ...SUPP_FWD },
  ])
  const [first] = attached(raw)
  const [again] = attached({ ...raw })
  expect(again!.readChainIndices).toBe(first!.readChainIndices)
  expect(again!.chainAbsMinStarts).toBe(first!.chainAbsMinStarts)

  const [other] = attached(region([{ id: 'p', name: 'r1', ...PRIMARY_FWD }]))
  expect(other!.readChainIndices).not.toBe(first!.readChainIndices)
})

describe('readIdsByChainName', () => {
  test('unions a chain by name across regions', () => {
    const out = attachChainFields(
      ungrouped(
        region([
          { id: 'a', name: 'c0' },
          { id: 'b', name: 'c1' },
        ]),
        region([{ id: 'c', name: 'c0' }]),
      ),
    )
    const m = buildReadIdsByChainName(out)
    expect(m.get('c0')).toEqual(['a', 'c'])
    expect(m.get('c1')).toEqual(['b'])
  })

  test('never collides across lanes numbering their chains from 0', () => {
    const out = attachChainFields(
      new Map([
        [
          '1',
          new Map([
            [
              0,
              region([
                { id: 'a', name: 'hp1' },
                { id: 'b', name: 'hp1' },
              ]),
            ],
          ]),
        ],
        [
          '2',
          new Map([
            [
              0,
              region([
                { id: 'c', name: 'hp2' },
                { id: 'd', name: 'hp2' },
              ]),
            ],
          ]),
        ],
      ]),
    )
    const m = buildReadIdsByChainName(out)
    expect(m.get('hp1')).toEqual(['a', 'b'])
    expect(m.get('hp2')).toEqual(['c', 'd'])
  })
})

// An inversion split mate takes the class its junction arc and connector
// paint, from the record's own span and its SA tag, on the region's chr1.
describe('the inversion class of a split mate', () => {
  function onChr1(...regions: WorkerPileupData[]) {
    const lane = attachChainFields(
      ungrouped(...regions),
      () => name => adapterRefNameText(name) === 'chr1',
    ).get('')!
    return regions.map((_, i) => lane.get(i)!)
  }
  const mate = {
    id: 'p2',
    name: 'inv',
    start: 300,
    end: 400,
    flags: READ2 | SAM_FLAG_REVERSE,
    strand: -1,
  }
  const forwardIntoReverse = {
    id: 'p1',
    name: 'inv',
    start: 1000,
    end: 1060,
    flags: READ1,
    strand: 1,
    alignedBases: 60,
    sa: 'chr1,5001,-,40M60S,60,0;',
  }
  const reverseIntoForward = {
    ...forwardIntoReverse,
    flags: READ1 | SAM_FLAG_REVERSE,
    strand: -1,
    sa: 'chr1,5001,+,60S40M,60,0;',
  }

  test('a forward piece joining a reverse one to its right is LL-type', () => {
    const [r] = onChr1(region([forwardIntoReverse, mate]))
    expect(fills(r!)).toEqual([
      CHAIN_SUPP_PRESENT | CHAIN_SPLIT_INVERTED | CHAIN_SPLIT_INV_LL,
      CHAIN_SUPP_PRESENT,
    ])
    expect(colored(r!)[0]).toBe('splitInversionLL')
  })

  test('a reverse piece joining a forward one to its right is RR-type', () => {
    const [r] = onChr1(region([reverseIntoForward, mate]))
    expect(colored(r!)[0]).toBe('splitInversionRR')
  })

  test('the supplementary record answers as its primary does', () => {
    const supp = {
      id: 's1',
      name: 'inv',
      start: 5000,
      end: 5040,
      flags: READ1 | SAM_FLAG_SUPPLEMENTARY | SAM_FLAG_REVERSE,
      strand: -1,
      clip: 60,
      alignedBases: 40,
      sa: 'chr1,1001,+,60M40S,60,0;',
    }
    const [alone] = onChr1(region([supp]))
    const [both] = onChr1(region([forwardIntoReverse]), region([supp]))
    expect(colored(alone!)).toEqual(['splitInversionLL'])
    expect(colored(both!)).toEqual(['splitInversionLL'])
  })

  test('a split onto another chromosome is inter-chromosomal on either strand', () => {
    for (const sa of ['chr7,5001,-,40M60S,60,0;', 'chr7,5001,+,60S40M,60,0;']) {
      const [r] = onChr1(region([{ ...forwardIntoReverse, sa }]))
      expect(colored(r!)).toEqual(['splitInterchrom'])
    }
  })

  test('a split onto another chromosome at MAPQ 0 draws no connector and keeps its strand color', () => {
    const [r] = onChr1(
      region([{ ...forwardIntoReverse, sa: 'chr7,5001,-,40M60S,0,0;' }]),
    )
    expect(colored(r!)).toEqual(['splitInverted'])
  })

  test('a read stepping back on its strand is duplication-type, ahead is a deletion', () => {
    const back = { ...forwardIntoReverse, sa: 'chr1,501,+,60S40M,60,0;' }
    const ahead = { ...forwardIntoReverse, sa: 'chr1,5001,+,60S40M,60,0;' }
    expect(colored(onChr1(region([back]))[0]!)).toEqual(['splitDuplication'])
    expect(colored(onChr1(region([ahead]))[0]!)).toEqual(['splitSameStrand'])
  })

  test('a deletion on the chromosome outranks a partner elsewhere, as its svKind band does', () => {
    const [r] = onChr1(
      region([
        {
          ...forwardIntoReverse,
          clip: 30,
          alignedBases: 30,
          sa: 'chr7,8001,+,30M70S,60,0;chr1,5001,+,60S40M,60,0;',
        },
      ]),
    )
    expect(colored(r!)).toEqual(['splitSameStrand'])
  })

  test('an inversion class outranks a duplication on the same mate', () => {
    const [r] = onChr1(
      region([
        {
          ...forwardIntoReverse,
          clip: 30,
          alignedBases: 30,
          sa: 'chr1,8001,+,30M70S,60,0;chr1,5001,-,40M60S,60,0;',
        },
      ]),
    )
    expect(colored(r!)).toEqual(['splitInversionLL'])
  })

  test('a mate with one LL and one RR junction stays inverted', () => {
    const [r] = onChr1(
      region([
        {
          ...forwardIntoReverse,
          clip: 30,
          alignedBases: 30,
          sa: 'chr1,8001,-,70S30M,60,0;chr1,5001,-,40M60S,60,0;',
        },
      ]),
    )
    expect(fills(r!)[0]! & (CHAIN_SPLIT_INV_LL | CHAIN_SPLIT_INV_RR)).toBe(
      CHAIN_SPLIT_INV_LL | CHAIN_SPLIT_INV_RR,
    )
    expect(colored(r!)).toEqual(['splitInverted'])
  })
})
