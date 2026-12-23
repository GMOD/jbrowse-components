import {
  CIGAR_D,
  CIGAR_EQ,
  CIGAR_H,
  CIGAR_I,
  CIGAR_M,
  CIGAR_N,
  CIGAR_P,
  CIGAR_S,
  CIGAR_X,
} from './cigarConstants.ts'
import { forEachCigarMismatch } from './forEachCigarMismatch.ts'
import { INSERTION_TYPE, MISMATCH_TYPE, SKIP_TYPE } from './mismatchCallback.ts'
import { MAX_PACKED_LEN, pushPacked } from './packCigarOp.ts'

import type { Mismatch } from './mismatchTypes.ts'

// CIGAR operation char codes to indices (from BAM spec)
const CIGAR_CODE_TO_INDEX: Record<number, number> = {
  77: 0, // M
  73: 1, // I
  68: 2, // D
  78: 3, // N
  83: 4, // S
  72: 5, // H
  80: 6, // P
  61: 7, // =
  88: 8, // X
}

/**
 * #api
 * Parses a CIGAR string to an alternating `[length, op, ...]` string array.
 */
export function parseCigar(s = '') {
  let currLen = ''
  const ret: string[] = []
  for (let i = 0, l = s.length; i < l; i++) {
    const c = s[i]!
    if (c >= '0' && c <= '9') {
      currLen = currLen + c
    } else {
      ret.push(currLen, c)
      currLen = ''
    }
  }
  return ret
}

/**
 * #api
 * Parses a CIGAR string to a packed number array where each value is
 * `(length << 4) | opIndex`. An op of 2^28 bp or more becomes several values
 * that sum to it.
 */
export function parseCigar2(s = '') {
  let currLen = 0
  const ret: number[] = []
  for (let i = 0, l = s.length; i < l; i++) {
    const code = s.charCodeAt(i)
    if (code >= 48 && code <= 57) {
      currLen = currLen * 10 + (code - 48)
    } else {
      const opIndex = CIGAR_CODE_TO_INDEX[code]!
      if (currLen > MAX_PACKED_LEN) {
        pushPacked(ret, currLen, opIndex)
      } else {
        ret.push((currLen << 4) | opIndex)
      }
      currLen = 0
    }
  }
  return ret
}

/**
 * #api
 * Same encoding as `parseCigar2` but writes into a packed `Uint32Array` —
 * matches the NUMERIC_CIGAR format that BAM/CRAM adapters emit, so consumers can
 * use a single typed-array code path.
 */
export function parseCigar2Typed(s = '') {
  let opCount = 0
  for (let i = 0, l = s.length; i < l; i++) {
    const code = s.charCodeAt(i)
    if (code < 48 || code > 57) {
      opCount++
    }
  }
  const out = new Uint32Array(opCount)
  let currLen = 0
  let j = 0
  for (let i = 0, l = s.length; i < l; i++) {
    const code = s.charCodeAt(i)
    if (code >= 48 && code <= 57) {
      currLen = currLen * 10 + (code - 48)
    } else if (currLen > MAX_PACKED_LEN) {
      return Uint32Array.from(parseCigar2(s))
    } else {
      out[j++] = (currLen << 4) | CIGAR_CODE_TO_INDEX[code]!
      currLen = 0
    }
  }
  return out
}

function isClip(packed: number) {
  const op = packed & 0xf
  return op === CIGAR_H || op === CIGAR_S
}

function pushClips(mismatches: Mismatch[], ops: number[], start: number) {
  for (const packed of ops) {
    const type = (packed & 0xf) === CIGAR_H ? 'hardclip' : 'softclip'
    mismatches.push({ start, type, cliplen: packed >>> 4, length: 1 })
  }
}

/**
 * #api
 * Lists the clips, X bases, insertions, deletions and skips a CIGAR states,
 * in CIGAR order: positions only, since a CIGAR carries no bases.
 */
export function getMismatches(cigar?: string) {
  const ops = parseCigar2(cigar)
  const bodyStart = ops.findIndex(packed => !isClip(packed))
  const bodyEnd = ops.findLastIndex(packed => !isClip(packed)) + 1
  const mismatches: Mismatch[] = []
  pushClips(
    mismatches,
    ops.slice(0, bodyStart === -1 ? ops.length : bodyStart),
    0,
  )
  forEachCigarMismatch(
    ops,
    (type, start, length, base, _qual, _altbase, insertlen) => {
      mismatches.push(
        type === MISMATCH_TYPE
          ? { start, type: 'mismatch', base, length }
          : type === INSERTION_TYPE
            ? { start, type: 'insertion', insertlen, length }
            : { start, type: type === SKIP_TYPE ? 'skip' : 'deletion', length },
      )
    },
  )
  pushClips(
    mismatches,
    bodyStart === -1 ? [] : ops.slice(bodyEnd),
    cigarLengths(ops).lengthOnRef,
  )
  return mismatches
}

// All three lengths in one pass over already-parsed ops: callers that want more
// than one (featurizeSA wants all three) would otherwise re-scan and re-allocate
// the op array per length.
function cigarLengths(ops: ArrayLike<number>) {
  let lengthOnRef = 0
  let length = 0
  let lengthSansClipping = 0
  for (let i = 0, l = ops.length; i < l; i++) {
    const op = ops[i]!
    const opIdx = op & 0xf
    const len = op >>> 4
    if (opIdx !== CIGAR_P) {
      const clipping = opIdx === CIGAR_H || opIdx === CIGAR_S
      const refOnly = opIdx === CIGAR_D || opIdx === CIGAR_N
      if (!clipping && opIdx !== CIGAR_I) {
        lengthOnRef += len
      }
      if (!refOnly) {
        length += len
      }
      if (!clipping && !refOnly) {
        lengthSansClipping += len
      }
    }
  }
  return { lengthOnRef, length, lengthSansClipping }
}

/**
 * #api
 * Length the read spans on the reference (sum of M/=/X/D/N ops).
 */
export function getLengthOnRef(cigar: string) {
  return cigarLengths(parseCigar2(cigar)).lengthOnRef
}

/**
 * #api
 * Length of the read sequence (sum of all ops except D/N/P).
 */
export function getLength(cigar: string) {
  return cigarLengths(parseCigar2(cigar)).length
}

export function getLengthSansClipping(cigar: string) {
  return cigarLengths(parseCigar2(cigar)).lengthSansClipping
}

// clip at the end of the CIGAR string = start of a reverse-strand read,
// clip at the start of the CIGAR string = start of a forward-strand read. A
// hard clip there counts the soft clip inside it too.
export function getClip(cigar: string, strand: number) {
  return strand === -1 ? trailingClip(cigar) : leadingClip(cigar)
}

function isDigitAt(s: string, i: number) {
  const c = s.charCodeAt(i)
  return c >= 48 && c <= 57
}

function leadingClip(cigar: string) {
  let i = 0
  while (isDigitAt(cigar, i)) {
    i++
  }
  let j = i + 1
  while (isDigitAt(cigar, j)) {
    j++
  }
  const op = cigar[i]
  const outer = +cigar.slice(0, i)
  return op === 'S'
    ? outer
    : op === 'H'
      ? outer + (cigar[j] === 'S' ? +cigar.slice(i + 1, j) : 0)
      : 0
}

function trailingClip(cigar: string) {
  const last = cigar.length - 1
  let i = last
  while (i > 0 && isDigitAt(cigar, i - 1)) {
    i--
  }
  let j = i - 1
  while (j > 0 && isDigitAt(cigar, j - 1)) {
    j--
  }
  const op = cigar[last]
  const outer = +cigar.slice(i, last)
  return op === 'S'
    ? outer
    : op === 'H'
      ? outer + (cigar[i - 1] === 'S' ? +cigar.slice(j, i - 1) : 0)
      : 0
}

// numeric analog of getClip: reads the start-clip length straight off a packed
// NUMERIC_CIGAR (each entry = (length << 4) | opIndex) without serializing to a
// CIGAR string. Reverse-strand reads clip at the CIGAR tail, forward at the head.
export function clipLengthAtStartOfReadNumeric(
  cigar: ArrayLike<number>,
  strand: number,
) {
  const len = cigar.length
  return len === 0
    ? 0
    : strand === -1
      ? clipAt(cigar, len - 1, len - 2)
      : clipAt(cigar, 0, 1)
}

function clipAt(cigar: ArrayLike<number>, outer: number, inner: number) {
  const hard = (cigar[outer]! & 0xf) === CIGAR_H ? cigar[outer]! >>> 4 : 0
  return hard + softClipAt(cigar, outer, inner)
}

// The soft clip at one end of a packed CIGAR, `outer` its end op and `inner`
// the op inside it, which a hard clip at `outer` leaves to hold it.
function softClipAt(cigar: ArrayLike<number>, outer: number, inner: number) {
  const op = cigar[outer]! & 0xf
  return op === CIGAR_S
    ? cigar[outer]! >>> 4
    : op === CIGAR_H && (cigar[inner]! & 0xf) === CIGAR_S
      ? cigar[inner]! >>> 4
      : 0
}

function walkedReadBases(cigar: ArrayLike<number>) {
  let bases = 0
  for (let i = 0; i < cigar.length; i++) {
    const op = cigar[i]! & 0xf
    if (op === CIGAR_M || op === CIGAR_I || op === CIGAR_EQ || op === CIGAR_X) {
      bases += cigar[i]! >>> 4
    }
  }
  return bases
}

/**
 * #api
 * The read bases a packed CIGAR aligns (M, I, =, X): the stored sequence's
 * `seqLength` less its soft clips, or a walk of the CIGAR for a record that
 * stores no sequence (`seqLength` 0).
 */
export function alignedReadBasesNumeric(
  cigar: ArrayLike<number>,
  seqLength: number,
) {
  const n = cigar.length
  return n === 0
    ? 0
    : seqLength > 0
      ? seqLength -
        softClipAt(cigar, 0, 1) -
        (n > 1 ? softClipAt(cigar, n - 1, n - 2) : 0)
      : walkedReadBases(cigar)
}

// produces a list of "feature-like" object from parsing supplementary
// alignments in the SA tag
//
// @param normalize - used specifically in the linear-read-vs-ref context, it
// flips features around relative to the original feature. other contexts of
// usage can keep this false
export function featurizeSA(
  SA: string | undefined,
  id: string,
  strand: number | undefined,
  readName: string | undefined,
  normalize?: boolean,
) {
  return SA === undefined
    ? []
    : featurizeSAEntries(splitSA(SA), id, strand, readName, normalize)
}

/**
 * #api
 * The `;`-separated alignment records of an SA tag, empties dropped — the input
 * `featurizeSAEntries` expects.
 */
export function splitSA(SA: string) {
  return SA.split(';').filter(aln => !!aln)
}

/**
 * #api
 * featurizeSA over pre-split entries (see splitSA). Lets a caller filter the
 * entries first — e.g. deduplicating the records repeated across a split read's
 * segments — without paying to split and rejoin the tag around the filter.
 */
export function featurizeSAEntries(
  entries: string[],
  id: string,
  strand: number | undefined,
  readName: string | undefined,
  normalize?: boolean,
) {
  const strandNum = strand ?? 1
  return entries.map((aln, index) => {
    const ret = aln.split(',')
    const saRef = ret[0]!
    const saStart = ret[1]!
    const saStrand = ret[2]!
    const saCigar = ret[3]!
    const saOps = parseCigar2(saCigar)
    const {
      lengthOnRef: saLengthOnRef,
      length: saLength,
      lengthSansClipping: saLengthSansClipping,
    } = cigarLengths(saOps)
    const saStrandNormalized: -1 | 1 = saStrand === '-' ? -1 : 1
    const effectiveStrand: -1 | 1 = normalize
      ? strandNum === saStrandNormalized
        ? 1
        : -1
      : saStrandNormalized
    const saClipPos = clipLengthAtStartOfReadNumeric(saOps, effectiveStrand)
    const saRealStart = +saStart - 1
    return {
      refName: saRef,
      start: saRealStart,
      end: saRealStart + saLengthOnRef,
      seqLength: saLength,
      clipLengthAtStartOfRead: saClipPos,
      CIGAR: saCigar,
      // NaN where the record omits it, which reads as placed
      mapq: Number(ret[4]),
      strand: effectiveStrand,
      uniqueId: `${id}_SA${index}`,
      mate: {
        start: saClipPos,
        end: saClipPos + saLengthSansClipping,
        refName: readName,
      },
    }
  })
}
