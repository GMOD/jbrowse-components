import { CIGAR_H, CIGAR_M, CIGAR_S } from './cigarConstants.ts'
import {
  clipLengthAtStartOfReadNumeric,
  getClip,
  getLength,
  getLengthOnRef,
  getLengthSansClipping,
  parseCigar2,
} from './mismatchParser.ts'

const ml = (len: number, op: number) => (len << 4) | op

describe('getClip', () => {
  test('soft clip at CIGAR start, forward strand', () => {
    expect(getClip('5S5M', 1)).toBe(5)
  })
  test('soft clip at CIGAR end is not the start of a forward-strand read', () => {
    expect(getClip('5M5S', 1)).toBe(0)
  })
  test('soft clip at CIGAR end, reverse strand', () => {
    expect(getClip('5M5S', -1)).toBe(5)
  })
  test('soft clip at CIGAR start is not the start of a reverse-strand read', () => {
    expect(getClip('5S5M', -1)).toBe(0)
  })
  test('hard clip at CIGAR start, forward strand', () => {
    expect(getClip('3H5M', 1)).toBe(3)
  })
  test('hard clip at CIGAR end, reverse strand', () => {
    expect(getClip('5M3H', -1)).toBe(3)
  })
  test('no clip returns 0', () => {
    expect(getClip('10M', 1)).toBe(0)
    expect(getClip('10M', -1)).toBe(0)
  })
})

// numeric counterpart of getClip; must agree with getClip on the equivalent
// serialized CIGAR since it's what the render path actually reads
describe('clipLengthAtStartOfReadNumeric', () => {
  test('soft clip at CIGAR start, forward strand', () => {
    expect(
      clipLengthAtStartOfReadNumeric([ml(5, CIGAR_S), ml(5, CIGAR_M)], 1),
    ).toBe(5)
  })
  test('soft clip at CIGAR end is not the start of a forward-strand read', () => {
    expect(
      clipLengthAtStartOfReadNumeric([ml(5, CIGAR_M), ml(5, CIGAR_S)], 1),
    ).toBe(0)
  })
  test('soft clip at CIGAR end, reverse strand', () => {
    expect(
      clipLengthAtStartOfReadNumeric([ml(5, CIGAR_M), ml(5, CIGAR_S)], -1),
    ).toBe(5)
  })
  test('hard clip at CIGAR start, forward strand', () => {
    expect(
      clipLengthAtStartOfReadNumeric([ml(3, CIGAR_H), ml(5, CIGAR_M)], 1),
    ).toBe(3)
  })
  test('empty cigar returns 0', () => {
    expect(clipLengthAtStartOfReadNumeric([], 1)).toBe(0)
    expect(clipLengthAtStartOfReadNumeric([], -1)).toBe(0)
  })
  test('no clip returns 0', () => {
    expect(clipLengthAtStartOfReadNumeric([ml(10, CIGAR_M)], 1)).toBe(0)
    expect(clipLengthAtStartOfReadNumeric([ml(10, CIGAR_M)], -1)).toBe(0)
  })
})

test('P counts toward none of the CIGAR lengths', () => {
  expect(getLengthOnRef('2S5M2P5M')).toBe(10)
  expect(getLength('2S5M2P5M')).toBe(12)
  expect(getLengthSansClipping('2S5M2P5M')).toBe(10)
})

test('a hard clip outside a soft clip counts both toward the start clip', () => {
  expect(getClip('5H10S100M', 1)).toBe(15)
  expect(getClip('100M10S5H', -1)).toBe(15)
  expect(clipLengthAtStartOfReadNumeric(parseCigar2('5H10S100M'), 1)).toBe(15)
  expect(clipLengthAtStartOfReadNumeric(parseCigar2('100M10S5H'), -1)).toBe(15)
})
