import { getTagAlt } from './getTagAlt.ts'

import type { TaggedFeature } from './getTagAlt.ts'

/**
 * #api
 * Returns the probability value from the flat ML array for a modification's
 * position. `idx` is the position's index within the mod's stored `positions`
 * array; we recover its MM-tag order (reverse-strand reads store positions in
 * descending order) and step into ML by `probStart + mmOrder * probStride`.
 * `probStride` is >1 for combined codes (e.g. 'C+mh'), where ML values are
 * interleaved per position. ML is optional, and MM lists modifications, so with
 * no ML a call is taken as made: 1. A call past the end of an ML that is there
 * is 0, since the two should be one length.
 */
export function modProbAt(
  probabilities: number[] | undefined,
  probStart: number,
  probStride: number,
  isReverse: boolean,
  idx: number,
  posLen: number,
) {
  const mmOrder = isReverse ? posLen - 1 - idx : idx
  return probabilities
    ? (probabilities[probStart + mmOrder * probStride] ?? 0)
    : 1
}

/**
 * #api
 * Reads the ML tag from a feature and returns per-call modification
 * probabilities scaled to 0..1.
 */
export function getModProbabilities(feature: TaggedFeature) {
  // ML is an 8-bit scaled probability. Per SAMtags, integer N covers the
  // continuous range N/256..(N+1)/256, so the representative value is the
  // midpoint (N + 0.5) / 256.
  const ml = getTagAlt(feature, 'ML', 'Ml')
  if (ml === undefined) {
    return undefined
  }
  // BAM returns ML:B:C as a Uint8Array; mapping with TypedArray.prototype.map
  // would coerce each float result back to a uint8 (truncating every value to
  // 0). Array.from(values, fn) always produces a plain number[]. A string ML is
  // comma-separated text, split first.
  const values =
    typeof ml === 'string' ? ml.split(',') : (ml as ArrayLike<number | string>)
  return Array.from(values, v => (+v + 0.5) / 256)
}

/**
 * #api
 * The ML tag as its raw 0..255 bytes, without the scaling `getModProbabilities`
 * applies.
 *
 * The byte maps to the probability without loss — every value on this path is
 * exactly `(N + 0.5) / 256` — and in the same order, so anything that only
 * compares probabilities (picking the most likely call at a position, testing a
 * threshold) can work in bytes and divide once, at the end, for the few calls
 * that survive. A caller that needs the numbers themselves
 * still wants `getModProbabilities`.
 */
export function getModProbabilityBytes(feature: TaggedFeature) {
  const ml = getTagAlt(feature, 'ML', 'Ml')
  if (ml === undefined) {
    return undefined
  }
  if (typeof ml !== 'string') {
    return ml as ArrayLike<number>
  }
  // A comma-separated string is parsed once into bytes rather than making every
  // read of it coerce.
  const parts = ml.split(',')
  const out = new Uint8Array(parts.length)
  for (let i = 0; i < parts.length; i++) {
    out[i] = +parts[i]!
  }
  return out
}
