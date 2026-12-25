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
  expect(collinearRun(pieces, pieces[1]!, 60)).toEqual({
    start: 0,
    end: 400,
    mateStart: 600,
    mateEnd: 1000,
    count: 3,
  })
})

test('stops at a gap, the other strand, another contig and a step backwards', () => {
  const seed = aln(1000, 1100, 1000, 1100)
  const others = [
    aln(1300, 1400, 1150, 1250),
    aln(1150, 1250, 1150, 1250, -1),
    aln(1150, 1250, 1150, 1250, 1, 'chr2'),
    aln(1150, 1250, 700, 800),
  ]
  expect(collinearRun([seed, ...others], seed, 100).count).toBe(1)
})

// a repeat hit after a long block: nearest-first gives it to a different
// neighbour from each genome
test('is the same run whichever genome is asked', () => {
  const pieces = [
    aln(0, 10_000, 0, 10_000),
    aln(10_100, 11_100, 10_900, 11_900),
    aln(12_000, 13_000, 10_200, 11_200),
    aln(13_500, 20_000, 12_500, 19_000),
  ]
  const gap = 3000
  const run = collinearRun(pieces, pieces[0]!, gap)
  const other = collinearRun(pieces.map(mirrored), mirrored(pieces[0]!), gap)
  expect(run.count).toBe(4)
  expect(other).toEqual({
    start: run.mateStart,
    end: run.mateEnd,
    mateStart: run.start,
    mateEnd: run.end,
    count: run.count,
  })
})

test('does not depend on the order the file lists the alignments in', () => {
  const pieces = [
    aln(0, 100, 0, 100),
    aln(120, 220, 130, 230),
    aln(240, 340, 260, 360),
  ]
  expect(collinearRun([...pieces].reverse(), pieces[2]!, 50)).toEqual(
    collinearRun(pieces, pieces[0]!, 50),
  )
})
