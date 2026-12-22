import { compareShallow } from 'mobx'

/**
 * Hands back last time's entry for a key while each of its members is the same
 * reference, so a memo keyed on entry identity re-runs a key only when
 * something that entry holds moved.
 */
export function keepEntries<K, T extends object>() {
  let last: ReadonlyMap<K, T> = new Map()
  return (next: Iterable<[K, T]>): ReadonlyMap<K, T> => {
    last = new Map(
      Array.from(next, ([key, entry]): [K, T] => {
        const prev = last.get(key)
        return [key, prev && compareShallow(prev, entry) ? prev : entry]
      }),
    )
    return last
  }
}
