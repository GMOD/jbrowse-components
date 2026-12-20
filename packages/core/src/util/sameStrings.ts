/**
 * Element-wise equality for two lists, by `===` unless `same` says otherwise,
 * so a setter can skip rewriting observable state with contents it already
 * holds.
 *
 * A primitive prop gets this for free — MobX drops a write of the same number or
 * string — and an array does not: a fresh array is a fresh identity, so every
 * write invalidates everything computed from it however little changed. That
 * makes an unguarded array setter on a per-mousemove path a re-render per raw
 * pointer event, which is how both display families came to want this: the
 * pileup rewriting a chain's read ids while the cursor tracks along one chain,
 * and the feature display rewriting its tooltip rows while the cursor sits still
 * over one feature.
 */
export function sameItems<T>(
  a: readonly T[],
  b: readonly T[],
  same: (x: T, y: T) => boolean = (x, y) => x === y,
) {
  return a.length === b.length && a.every((item, i) => same(item, b[i]!))
}

/** `sameItems` for string lists. */
export function sameStrings(a: readonly string[], b: readonly string[]) {
  return sameItems(a, b)
}

/** The same, for a pair that may be absent — two absent lists are equal. */
export function sameOptionalStrings(
  a: readonly string[] | undefined,
  b: readonly string[] | undefined,
) {
  return a === undefined || b === undefined ? a === b : sameStrings(a, b)
}
