import { regionBlocks } from '@jbrowse/display-kit/regionHost'

import { junctionData } from './RenderAlignmentDataRPC/pileupData.fixture.ts'
import { JUNCTION_KINDS } from './features/junctions/junctionClass.ts'
import { mergeJunctions } from './features/junctions/junctions.ts'
import { junctionColumns } from './tables.ts'

import type { JunctionFilter } from './shared/types.ts'

const merged = [
  ...mergeJunctions(
    [
      {
        refName: 'chr1',
        data: junctionData(
          JUNCTION_KINDS.map((kind, i) => ({
            start: 100 * i,
            end: 100 * i + 80,
            count: 3,
            kind,
          })),
        ),
      },
    ],
    { minReads: 0 },
  ).values(),
]

function columns(
  filter: Omit<JunctionFilter, 'minReads'>,
  hangs: Parameters<typeof junctionColumns>[5] = () => true,
) {
  return junctionColumns(
    merged,
    [],
    { junction: () => '#000000' },
    { junctions: { minReads: 0, ...filter } },
    () => 'coverage',
    hangs,
  )
}

test('a gap deletion is class deletion and source gap, with no level', () => {
  const { class: classes, source, level } = columns({})
  const at = JUNCTION_KINDS.indexOf('gapDeletion')
  expect([classes[at], source[at], level[at]]).toEqual(['deletion', 'gap', ''])
})

const FILTERS: Omit<JunctionFilter, 'minReads'>[] = [
  { sources: ['gap'] },
  { classes: ['deletion'] },
  { classes: ['deletion'], sources: ['gap'] },
  { sources: ['split'] },
]

test.each(FILTERS)(
  'shown agrees with the class and source columns under %j',
  filter => {
    const { class: classes, source, shown } = columns(filter)
    expect(shown).toEqual(
      classes.map(
        (c, i) =>
          (!filter.classes || filter.classes.includes(c)) &&
          (!filter.sources || filter.sources.includes(source[i]!)),
      ),
    )
  },
)

test('each split class states the way its two feet run, and a splice, a gap deletion and an insertion none', () => {
  const { startFoot, endFoot } = columns({})
  expect(
    Object.fromEntries(
      JUNCTION_KINDS.map((kind, i) => [kind, [startFoot[i], endFoot[i]]]),
    ),
  ).toEqual({
    ...Object.fromEntries(JUNCTION_KINDS.map(kind => [kind, [0, 0]])),
    splitForward: [-1, 1],
    splitBack: [1, -1],
    splitInvLL: [-1, -1],
    splitInvRR: [1, 1],
  })
})

test('a junction the band cannot hang is not shown, whatever the filter passes', () => {
  const { shown } = columns({}, j => j.start !== 100)
  expect(shown).toEqual(merged.map(j => j.start !== 100))
  expect(shown).toContain(false)
})

test("a junction is filed under its start's region, else its end's, else the first on its reference that its span crosses, else the first", () => {
  const spans = [
    [1500, 5500],
    [500, 5500],
    [2500, 7000],
    [3000, 4000],
  ]
  const { start, region } = junctionColumns(
    [
      ...mergeJunctions(
        [
          {
            refName: 'chr1',
            data: junctionData(
              spans.map(([start, end]) => ({
                start: start!,
                end: end!,
                count: 1,
              })),
            ),
          },
        ],
        { minReads: 0 },
      ).values(),
    ],
    regionBlocks([
      { refName: 'chr2', start: 0, end: 1000 },
      { refName: 'chr1', start: 1000, end: 2000 },
      { refName: 'chr1', start: 5000, end: 6000 },
      { refName: 'chr3', start: 3500, end: 3600 },
    ]),
    { junction: () => '#000000' },
    { junctions: { minReads: 0 } },
    () => 'coverage',
    () => true,
  )
  expect(Object.fromEntries(start.map((s, i) => [s, region[i]]))).toEqual({
    1500: 1,
    500: 2,
    2500: 2,
    3000: 0,
  })
})

test('the motif column names the motif alone, motifStrand the strand it implies, and forward and reverse the votes', () => {
  const ctac = { donor: 'CT', acceptor: 'AC' }
  const { motif, motifStrand, strand, forward, reverse } = junctionColumns(
    [
      ...mergeJunctions(
        [
          {
            refName: 'chr1',
            data: junctionData([
              { start: 100, end: 1100, count: 5, fwd: 4, rev: 1, ...ctac },
              { start: 2000, end: 3000, count: 5, ...ctac },
            ]),
          },
        ],
        { minReads: 0 },
      ).values(),
    ],
    [],
    { junction: () => '#000000' },
    { junctions: { minReads: 0 } },
    () => 'coverage',
    () => true,
  )
  expect([motif, motifStrand, strand, forward, reverse]).toEqual([
    ['GT-AG (canonical)', 'GT-AG (canonical)'],
    [-1, -1],
    [1, -1],
    [4, 0],
    [1, 0],
  ])
})

test('each end states its reads at MAPQ 0, and the join the read gap its reads agree on', () => {
  const { mapq0Start, mapq0End, readGap, readGapReads } = junctionColumns(
    [
      ...mergeJunctions(
        [
          {
            refName: 'chr1',
            data: junctionData([
              { start: 100, end: 1100, count: 5 },
              {
                start: 2000,
                end: 3000,
                count: 19,
                kind: 'splitInvRR',
                mapq0: [0, 19],
                readGap: { bp: -4, reads: 17 },
              },
            ]),
          },
        ],
        { minReads: 0 },
      ).values(),
    ],
    [],
    { junction: () => '#000000' },
    { junctions: { minReads: 0 } },
    () => 'coverage',
    () => true,
  )
  expect([mapq0Start, mapq0End, readGap, readGapReads]).toEqual([
    [0, 0],
    [0, 19],
    [0, -4],
    [0, 17],
  ])
})
