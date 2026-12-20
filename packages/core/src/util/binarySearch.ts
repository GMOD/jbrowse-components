/**
 * #api
 * The first index in `[lo, hi)` for which `isBefore` is false, given that it
 * is true for a prefix of the range and false after: a binary search with the
 * comparison left to the caller, so strided, projected and two-key searches
 * read the same as a plain sorted array. Returns `hi` when every index is
 * before. `>>> 1` keeps the midpoint right for any `hi` up to 2^31, past the
 * 2^30 where `>> 1` turns negative.
 */
export function partitionPoint(
  lo: number,
  hi: number,
  isBefore: (i: number) => boolean,
) {
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (isBefore(mid)) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo
}

/**
 * #api
 * The first index in `[from, to)` of ascending `sorted` whose value is
 * `>= target`, so `[lowerBound(a), lowerBound(b))` is the run in `[a, b)`.
 */
export function lowerBound(
  sorted: ArrayLike<number>,
  target: number,
  from = 0,
  to = sorted.length,
) {
  return partitionPoint(from, to, i => sorted[i]! < target)
}

/**
 * #api
 * The first index in `[from, to)` of ascending `sorted` whose value is
 * `> target`; one less is the last value `<= target`.
 */
export function upperBound(
  sorted: ArrayLike<number>,
  target: number,
  from = 0,
  to = sorted.length,
) {
  return partitionPoint(from, to, i => sorted[i]! <= target)
}
