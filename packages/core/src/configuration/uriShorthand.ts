import { dataFileOf, fillLocations, siblingOf } from './fillLocations.ts'

/**
 * Expand a one-file adapter's `{ uri }` shorthand into the single location slot
 * it declares, or pass a snapshot already in full form through untouched.
 *
 * `locationKey` is the only thing that differs between the twenty-odd adapters
 * reading one file (`bedLocation`, `bigWigLocation`, `hicLocation`,
 * `pafLocation`, …). `expandTabixShorthand` is the indexed families' version.
 */
export function expandUriShorthand(
  snap: Record<string, unknown>,
  locationKey: string,
) {
  return snap.uri
    ? fillLocations(snap, {
        [locationKey]: { uri: snap.uri, baseUri: snap.baseUri },
      })
    : snap
}

/**
 * {@link expandUriShorthand} for an adapter that also reads files beside its
 * own, `sidecars` giving each one's slot and suffix (`{ faiLocation: '.fai' }`).
 * They are named from the file whichever way the snapshot names it.
 */
export function expandSidecarShorthand(
  snap: Record<string, unknown>,
  locationKey: string,
  sidecars: Record<string, string>,
) {
  const file = dataFileOf(snap, locationKey)
  return file
    ? fillLocations(snap, {
        [locationKey]: file,
        ...Object.fromEntries(
          Object.entries(sidecars).map(([slot, suffix]) => [
            slot,
            siblingOf(file, suffix),
          ]),
        ),
      })
    : snap
}
