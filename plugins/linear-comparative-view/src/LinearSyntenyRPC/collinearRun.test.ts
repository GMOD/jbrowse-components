import { collinearRun } from './collinearRun.ts'

import type { RunMember } from './collinearRun.ts'

function aln(
  start: number,
  end: number,
  mateStart: number,
  mateEnd: number,
  strand = 1,
  mateRefName = 'chr1',
): RunMember {
  return { start, end, mateStart, mateEnd, strand, mateRefName }
}

function mirrored(m: RunMember) {
  return aln(m.mateStart, m.mateEnd, m.start, m.end, m.strand)
}

test('joins reversed neighbours that run back along the mate', () => {
  const pieces = [
    aln(0, 100, 900, 1000, -1),
    aln(150, 250, 750, 850, -1),
    aln(300, 400, 600, 700, -1),
  ]
  expect(collinearRun(pieces, pieces[1]!, 60)).toEqual(pieces)
})

test('stops at a gap, the other strand, another contig and a step backwards', () => {
  const seed = aln(1000, 1100, 1000, 1100)
  const others = [
    aln(1300, 1400, 1150, 1250),
    aln(1150, 1250, 1150, 1250, -1),
    aln(1150, 1250, 1150, 1250, 1, 'chr2'),
    aln(1150, 1250, 700, 800),
  ]
  expect(collinearRun([seed, ...others], seed, 100)).toEqual([seed])
})

// a repeat hit after a long block, which nearest-first gives to a different
// neighbour from each genome
test('is the same run whichever genome is asked', () => {
  const pieces = [
    aln(0, 10_000, 0, 10_000),
    aln(10_100, 11_100, 10_900, 11_900),
    aln(12_000, 13_000, 10_200, 11_200),
    aln(13_500, 20_000, 12_500, 19_000),
  ]
  const other = pieces.map(mirrored)
  expect(collinearRun(pieces, pieces[0]!, 3000)).toHaveLength(4)
  expect(collinearRun(other, other[0]!, 3000)).toHaveLength(4)
})

test('one long alignment does not make every other scan its length', () => {
  const pieces = Array.from({ length: 50_000 }, (_, i) =>
    aln(i * 2000, i * 2000 + 1000, i * 2000, i * 2000 + 1000),
  )
  const long = aln(0, 100_000_000, 500_000_000, 600_000_000)
  let reads = 0
  const counted = [long, ...pieces].map(p => ({
    ...p,
    get start() {
      reads++
      return p.start
    },
  }))
  expect(collinearRun(counted, counted[1]!, 5000)).toHaveLength(50_000)
  expect(reads).toBeLessThan(5_000_000)
})
