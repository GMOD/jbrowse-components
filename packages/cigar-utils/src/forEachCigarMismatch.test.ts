import { forEachCigarMismatch } from './forEachCigarMismatch.ts'
import {
  DELETION_TYPE,
  INSERTION_TYPE,
  MISMATCH_TYPE,
  SKIP_TYPE,
} from './mismatchCallback.ts'
import { parseCigar2 } from './mismatchParser.ts'

function collect(cigar: string, windowStart?: number, windowEnd?: number) {
  const out: [number, number, number, string, number][] = []
  forEachCigarMismatch(
    parseCigar2(cigar),
    (type, start, length, base, _qual, _altbase, cliplen) => {
      out.push([type, start, length, base, cliplen])
    },
    windowStart,
    windowEnd,
  )
  return out
}

test('reports X bases, insertions, deletions and skips by reference offset', () => {
  expect(collect('5S2M2X3I4D6N1=10H')).toEqual([
    [MISMATCH_TYPE, 2, 1, 'X', 0],
    [MISMATCH_TYPE, 3, 1, 'X', 0],
    [INSERTION_TYPE, 4, 0, '', 3],
    [DELETION_TYPE, 4, 4, '', 0],
    [SKIP_TYPE, 8, 6, '', 0],
  ])
})

test('a pad advances neither axis', () => {
  expect(collect('2M3P1X')).toEqual([[MISMATCH_TYPE, 2, 1, 'X', 0]])
})

test('keeps a deletion that spans the window and drops one that ends before it', () => {
  expect(collect('10M500D10M', 100, 200)).toEqual([
    [DELETION_TYPE, 10, 500, '', 0],
  ])
  expect(collect('10M5D10M', 15, 30)).toEqual([])
})

test('keeps X bases and insertions at either window edge', () => {
  expect(collect('2M5X', 3, 5).map(([, start]) => start)).toEqual([3, 4, 5])
  expect(collect('4M1I4M', 0, 4)).toEqual([[INSERTION_TYPE, 4, 0, '', 1]])
  expect(collect('4M1I4M', 5, 9)).toEqual([])
})
