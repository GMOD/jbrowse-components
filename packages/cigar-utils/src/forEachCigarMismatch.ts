import {
  CIGAR_D,
  CIGAR_EQ,
  CIGAR_I,
  CIGAR_M,
  CIGAR_N,
  CIGAR_X,
} from './cigarConstants.ts'
import {
  DELETION_TYPE,
  INSERTION_TYPE,
  MISMATCH_TYPE,
  SKIP_TYPE,
} from './mismatchCallback.ts'

import type { MismatchCallback } from './mismatchCallback.ts'

/**
 * Walk a packed CIGAR (`(length << 4) | opIndex` per op) and drive a
 * {@link MismatchCallback} with its X bases, insertions, deletions and skips:
 * positions only, since a CIGAR carries no bases. Offsets are relative to the
 * reference (feature) start; `windowStart`/`windowEnd` (also
 * reference-relative) clip the output. A deletion or skip is a span, so it is
 * kept when it overlaps the window; an X base or an insertion is kept when it
 * lies in `[windowStart, windowEnd]`.
 */
export function forEachCigarMismatch(
  ops: ArrayLike<number>,
  callback: MismatchCallback,
  windowStart?: number,
  windowEnd?: number,
) {
  const lo = windowStart ?? Number.NEGATIVE_INFINITY
  const hi = windowEnd ?? Number.POSITIVE_INFINITY
  let ref = 0
  for (let i = 0, l = ops.length; i < l; i++) {
    const packed = ops[i]!
    const len = packed >>> 4
    const op = packed & 0xf
    if (op === CIGAR_X) {
      for (let pos = ref; pos < ref + len; pos++) {
        if (pos >= lo && pos <= hi) {
          callback(MISMATCH_TYPE, pos, 1, 'X', -1, 0, 0)
        }
      }
    } else if (op === CIGAR_I) {
      if (ref >= lo && ref <= hi) {
        callback(INSERTION_TYPE, ref, 0, '', -1, 0, len)
      }
    } else if (op === CIGAR_D || op === CIGAR_N) {
      if (ref < hi && ref + len > lo) {
        const type = op === CIGAR_D ? DELETION_TYPE : SKIP_TYPE
        callback(type, ref, len, '', -1, 0, 0)
      }
    }
    if (
      op === CIGAR_M ||
      op === CIGAR_EQ ||
      op === CIGAR_X ||
      op === CIGAR_D ||
      op === CIGAR_N
    ) {
      ref += len
    }
  }
}
