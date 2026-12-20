/**
 * The loop under both of ADR-078's diffs, re-encode (`createEncodeMemo`) and
 * re-upload (`createMapUploadSync`). Calls `apply` for every key whose value
 * reference moved since `held` last saw it, or for every key when `all` is
 * set, and `drop` for every key `held` has that `current` lacks; `held` is
 * brought up to date as it goes. A departed key is forgotten, so a later
 * same-reference return applies again.
 *
 * `has` is checked as well as `get`, so a key holding `undefined` applies once
 * on arrival rather than never.
 *
 * Returns whether `apply` or `drop` ran. Private to this package: the two
 * callers keep their own invalidation and their own return.
 */
export function diffByReference<K, V>(
  held: Map<K, V>,
  current: ReadonlyMap<K, V>,
  apply: (key: K, value: V) => void,
  drop: (key: K) => void,
  all = false,
) {
  let changed = false
  for (const [key, value] of current) {
    if (all || !held.has(key) || held.get(key) !== value) {
      apply(key, value)
      held.set(key, value)
      changed = true
    }
  }
  for (const key of held.keys()) {
    if (!current.has(key)) {
      drop(key)
      held.delete(key)
      changed = true
    }
  }
  return changed
}
