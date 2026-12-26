import {
  CIGAR_D,
  CIGAR_EQ,
  CIGAR_I,
  CIGAR_M,
  CIGAR_X,
} from '@jbrowse/cigar-utils'
import { SimpleFeature } from '@jbrowse/core/util'

import { NO_OPS } from './alignmentOps.ts'
import { changeLabel } from './laneHeader.ts'
import { groupFeatures, laneIndelsOf } from './layoutMultiWay.ts'

import type { AlignmentOpsById } from './alignmentOps.ts'

/** a row's stretch on GRCh38 and on the lane's contig */
type Row = readonly [number, number, number, number]

interface Placed {
  lane?: string
  contig?: string
  strand?: number
  id?: string
  recordCut?: boolean
  nn?: string
}

const piece = (
  [start, end, laneStart, laneEnd]: Row,
  { lane = 'lane', contig = 'ctg', strand = 1, id, ...fields }: Placed = {},
) =>
  new SimpleFeature({
    uniqueId: id ?? `${lane}${contig}${start}-${laneStart}`,
    refName: 'chr',
    start,
    end,
    strand,
    assemblyName: 'hg38',
    ...fields,
    mate: {
      assemblyName: lane,
      refName: contig,
      start: laneStart,
      end: laneEnd,
    },
  })

const ops = (...list: [bp: number, op: number][]) =>
  Uint32Array.from(list, ([bp, op]) => (bp << 4) | op)

const statedOn = (
  features: SimpleFeature[],
  lane = 'lane',
  opsById: AlignmentOpsById = NO_OPS,
) =>
  laneIndelsOf(groupFeatures(features), [], opsById)
    .changes(lane, 'ctg')
    .filter(change => change.kind !== 'unstated')
    .map(changeLabel)

// NA20799#1 in the hosted pga.paf: GRCh38 has three PGA copies, it has one
const PGA: Row[] = [
  [61_178_865, 61_201_852, 61_637_251, 61_660_251],
  [61_201_852, 61_215_815, 61_660_251, 61_674_214],
  [61_253_482, 61_267_482, 61_674_214, 61_688_214],
]
// HG00438#2 in c4.paf: one C4 copy where GRCh38 has two
const C4: Row[] = [
  [31_961_531, 31_980_531, 31_890_081, 31_909_081],
  [31_980_531, 31_984_683, 31_909_081, 31_913_229],
  [31_984_683, 31_991_050, 31_913_229, 31_919_596],
  [31_991_050, 32_013_269, 31_919_596, 31_941_931],
  [32_046_123, 32_065_121, 31_941_931, 31_960_931],
]

test.each([
  ['PGA', PGA, '38 kb deletion'],
  ['C4', C4, '33 kb deletion'],
])('a haplotype with fewer copies of %s states it', (_, rows, label) => {
  expect(statedOn(rows.map(row => piece(row)))).toEqual([label])
})

describe('PGA’s 38 kb is no deletion', () => {
  const [left, middle, right] = PGA as [Row, Row, Row]
  const flanks = [piece(left), piece(middle)]
  const whole = [...flanks, piece(right)]
  // 19 kb is over half of it, 18 kb under
  const after = (own: number): Row => [
    61_267_482,
    61_287_482,
    61_688_214 + own,
    61_708_214 + own,
  ]
  const again = (bp: number): Row => [
    61_178_865,
    61_178_865 + bp,
    61_688_214,
    61_688_214 + bp,
  ]

  test('where the lane has half as much that aligns to nothing, in one place or two', () => {
    expect(statedOn([...whole, piece(after(18_000))])).toHaveLength(1)
    expect(statedOn([...whole, piece(after(19_000))])).toEqual([])
    const [start, , laneStart] = left
    const before: Row = [
      start - 20_000,
      start,
      laneStart - 21_000,
      laneStart - 1000,
    ]
    expect(statedOn([piece(before), ...whole, piece(after(18_000))])).toEqual(
      [],
    )
  })

  test('where a row with no CIGAR has half as much past the reference it aligns to', () => {
    const longer = (bp: number): Row => [
      right[0],
      right[1],
      right[2],
      right[3] + bp,
    ]
    expect(statedOn([...flanks, piece(longer(18_000))])).toHaveLength(1)
    expect(statedOn([...flanks, piece(longer(19_000))])).toEqual([])
  })

  test('where an alignment holds N, which minimap2 counts and sets as mismatches', () => {
    expect(statedOn([...flanks, piece(right, { nn: '0' })])).toHaveLength(1)
    expect(statedOn([...flanks, piece(right, { nn: '100' })])).toEqual([])
    const mismatches = (bp: number) =>
      new Map([['r', ops([bp, CIGAR_X], [14_000 - bp, CIGAR_EQ])]])
    const beside = [...flanks, piece(right, { id: 'r' })]
    expect(statedOn(beside, 'lane', mismatches(9))).toHaveLength(1)
    expect(statedOn(beside, 'lane', mismatches(10))).toEqual([])
  })

  test('where it aligns half as much of the reference a second time', () => {
    expect(statedOn([...whole, piece(again(18_000))])).toHaveLength(1)
    expect(statedOn([...whole, piece(again(19_000))])).toEqual([])
    expect(statedOn([...whole, piece(again(19_000), { strand: -1 })])).toEqual(
      [],
    )
  })

  test('where a record of any lane goes on past the window', () => {
    const recordCut = true
    expect(statedOn([...flanks, piece(right, { recordCut })])).toEqual([])
    expect(
      statedOn([...whole, piece(left, { lane: 'other', recordCut })]),
    ).toEqual([])
  })

  test('on a lane that is one contig or piece of its genome, or in two contigs', () => {
    for (const lane of ['{NA20799.1}ctg', '{NA20799.1}ctg[61637251]']) {
      expect(
        statedOn(
          PGA.map(row => piece(row, { lane })),
          lane,
        ),
      ).toEqual([])
    }
    expect(statedOn([...whole, piece(after(0), { contig: 'ctg2' })])).toEqual(
      [],
    )
  })

  test('beside a piece under 10 kb, which can be a stray hit', () => {
    const last = (bp: number): Row => [
      middle[1] - bp,
      middle[1],
      middle[3] - bp,
      middle[3],
    ]
    const first = (bp: number): Row => [
      right[0],
      right[0] + bp,
      right[2],
      right[2] + bp,
    ]
    const between = (before: number, after: number) =>
      statedOn([piece(left), piece(last(before)), piece(first(after))])
    expect(between(10_000, 10_000)).toHaveLength(1)
    expect(between(9999, 10_000)).toEqual([])
    expect(between(10_000, 9999)).toEqual([])
  })
})

test('an indel under 10 kb is still inside its piece, and counts', () => {
  const indels = (bp: number) =>
    new Map([['r', ops([20_000 - bp, CIGAR_M], [bp, CIGAR_D], [bp, CIGAR_I])]])
  for (const [row, label] of [
    [[42_000, 62_000, 30_000, 50_000], '12 kb deletion'],
    [[30_000, 50_000, 42_000, 62_000], '12 kb insertion'],
  ] as [Row, string][]) {
    const beside = [piece([0, 30_000, 0, 30_000]), piece(row, { id: 'r' })]
    expect(statedOn(beside, 'lane', indels(5900))).toEqual([label])
    expect(statedOn(beside, 'lane', indels(6000))).toEqual([])
  }
})

test('an insertion where the lane passes over half as much of the reference is none', () => {
  const inserted = (passed: number) => [
    piece([0, 30_000, 0, 30_000]),
    piece([30_000, 50_000, 42_000, 62_000]),
    piece([50_000 + passed, 70_000 + passed, 62_000, 82_000]),
  ]
  expect(statedOn(inserted(5900))).toEqual(['12 kb insertion'])
  expect(statedOn(inserted(6000))).toEqual([])
})
