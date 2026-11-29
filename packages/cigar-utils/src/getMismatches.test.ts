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
import { getMismatches, parseCigar2 } from './mismatchParser.ts'

import type { Mismatch } from './mismatchTypes.ts'

// main's getMismatches(cigar) before the MD parser went: cigarToMismatches2
// with no read sequence, reference or quality
function mainGetMismatches(cigar?: string) {
  const ops = cigar ? parseCigar2(cigar) : []
  let roffset = 0
  const mismatches: Mismatch[] = []
  for (const packed of ops) {
    const len = packed >>> 4
    const op = packed & 0xf
    if (op === CIGAR_M || op === CIGAR_EQ) {
      roffset += len
    } else if (op === CIGAR_I) {
      mismatches.push({
        start: roffset,
        type: 'insertion',
        insertlen: len,
        insertedBases: undefined,
        length: 0,
      })
    } else if (op === CIGAR_D) {
      mismatches.push({ start: roffset, type: 'deletion', length: len })
      roffset += len
    } else if (op === CIGAR_N) {
      mismatches.push({ start: roffset, type: 'skip', length: len })
      roffset += len
    } else if (op === CIGAR_X) {
      for (let j = 0; j < len; j++) {
        mismatches.push({
          start: roffset + j,
          type: 'mismatch',
          base: 'X',
          qual: undefined,
          length: 1,
        })
      }
      roffset += len
    } else if (op === CIGAR_H) {
      mismatches.push({
        start: roffset,
        type: 'hardclip',
        cliplen: len,
        length: 1,
      })
    } else if (op === CIGAR_S) {
      mismatches.push({
        start: roffset,
        type: 'softclip',
        cliplen: len,
        length: 1,
      })
    }
  }
  return mismatches
}

test.each([
  undefined,
  '',
  '100M',
  '10M2I5M3D20M',
  '5=1X4=2X10=',
  '3H5S10M1000N10M2I5S7H',
  '4S6M',
  '6M4H',
  '10M2P3I1D1X',
  '2I10M3I',
  '1D5M1N',
  '3X',
])("getMismatches('%s') lists what main's CIGAR-only call did", cigar => {
  expect(getMismatches(cigar)).toEqual(mainGetMismatches(cigar))
})
