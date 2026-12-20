import { computed } from 'mobx'

import { diffByReference } from './diffByReference.ts'

// never equal to real props, so a run that throws re-encodes every key next time
const STALE = Symbol('stale props')

/**
 * A per-key encode memo over a display's cell map: `encode` runs for a key
 * when its data reference moves, every key re-encodes when `inputs` yields a
 * new identity, and a departed key is dropped. `inputs` runs through a
 * `computed`, so a getter that allocates a fresh object per read re-encodes
 * only when what it read changed.
 *
 * The returned map is a new instance whenever an entry moved and the same one
 * otherwise, so an MST view holding it invalidates its observers exactly when
 * a cell did. `installUpload` runs its `encode` path on this; a display that
 * needs the encoded map itself — for a hit test, an SVG export — holds one in
 * a `.views` closure and hands the installer identity cells.
 */
export function createEncodeMemo<K, Data, Props, Encoded>(
  cells: () => ReadonlyMap<K, Data>,
  inputs: (() => Props) | undefined,
  encode: (data: Data, props: Props, key: K) => Encoded,
): () => ReadonlyMap<K, Encoded> {
  const encoded = new Map<K, Encoded>()
  const encodedFrom = new Map<K, Data>()
  const props = inputs && computed(inputs)
  let lastProps: Props | typeof STALE | undefined
  let snapshot: ReadonlyMap<K, Encoded> = encoded
  return () => {
    const p = props ? props.get() : (undefined as Props)
    // an encode that throws midway leaves some keys on p and some on the
    // last props, so the next run re-encodes every key whatever its props
    const all = p !== lastProps
    if (all) {
      lastProps = STALE
    }
    const changed = diffByReference(
      encodedFrom,
      cells(),
      (key, data) => encoded.set(key, encode(data, p, key)),
      key => encoded.delete(key),
      all,
    )
    lastProps = p
    if (changed) {
      snapshot = new Map(encoded)
    }
    return snapshot
  }
}
