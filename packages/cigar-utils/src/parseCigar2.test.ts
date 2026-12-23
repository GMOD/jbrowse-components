import {
  CIGAR_D,
  CIGAR_EQ,
  CIGAR_H,
  CIGAR_I,
  CIGAR_M,
  CIGAR_N,
  CIGAR_S,
  CIGAR_X,
} from './cigarConstants.ts'
import { parseCigar2, parseCigar2Typed } from './mismatchParser.ts'

const ml = (currLen: number, opIndex: number) => (currLen << 4) | opIndex
const parseCigar3 = (args: string) => [...parseCigar2(args)]

describe('parseCigar3', () => {
  test('simple CIGAR', () => {
    const result = parseCigar3('100M')
    expect(result).toEqual([ml(100, CIGAR_M)])
  })

  test('medium CIGAR', () => {
    const result = parseCigar3('50M5I45M')
    expect(result).toEqual([ml(50, CIGAR_M), ml(5, CIGAR_I), ml(45, CIGAR_M)])
  })

  test('complex CIGAR with all operations', () => {
    const result = parseCigar3('5H10M1I5M1D20M100N5M10S')
    expect(result).toEqual([
      ml(5, CIGAR_H),
      ml(10, CIGAR_M),
      ml(1, CIGAR_I),
      ml(5, CIGAR_M),
      ml(1, CIGAR_D),
      ml(20, CIGAR_M),
      ml(100, CIGAR_N),
      ml(5, CIGAR_M),
      ml(10, CIGAR_S),
    ])
  })

  test('large numbers', () => {
    const result = parseCigar3('10000M5678I')
    expect(result).toEqual([ml(10000, CIGAR_M), ml(5678, CIGAR_I)])
  })

  test('with = and X operations', () => {
    const result = parseCigar3('50=5X45M')
    expect(result).toEqual([ml(50, CIGAR_EQ), ml(5, CIGAR_X), ml(45, CIGAR_M)])
  })

  test('an op too long for 28 bits becomes words that sum to it', () => {
    const lengthOf = (ops: ArrayLike<number>) =>
      Array.from(ops).reduce((sum, op) => sum + (op >>> 4), 0)
    const cigar = '10=830829764M5I'
    expect(lengthOf(parseCigar2(cigar))).toBe(830829779)
    expect(lengthOf(parseCigar2Typed(cigar))).toBe(830829779)
    expect([...parseCigar2Typed(cigar)].map(op => op & 0xf)).toEqual([
      CIGAR_EQ,
      CIGAR_M,
      CIGAR_M,
      CIGAR_M,
      CIGAR_M,
      CIGAR_I,
    ])
  })
})
