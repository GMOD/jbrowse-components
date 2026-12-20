/**
 * #api
 * The value at `key`, inserting `make()` first if there is none. Takes a Map
 * or a WeakMap, and a stored `undefined` counts as none.
 *
 * `make`'s return is `NoInfer`, so the value type comes from the map alone.
 * Inferred from both, a bare `() => new Map()` or `() => []` contributes
 * `Map<any, any>` or `any[]`, which wins, and every `.set` or `.push` on the
 * result goes unchecked whatever the map's own annotation says; the alignments
 * pileup once wrote the wrong tier of data through exactly that hole.
 */
export function getOrCreate<K, V>(
  map: { get(key: K): V | undefined; set(key: K, value: V): unknown },
  key: NoInfer<K>,
  make: () => NoInfer<V>,
): V {
  let value = map.get(key)
  if (value === undefined) {
    value = make()
    map.set(key, value)
  }
  return value
}
