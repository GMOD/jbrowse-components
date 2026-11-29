import { pairSelection } from '@jbrowse/core/util/indexCandidates'
import { getFileName } from '@jbrowse/core/util/tracks'

import type { FileLocation } from '@jbrowse/core/util/types'

export interface LocationPair {
  file: FileLocation
  index?: FileLocation
}

export interface PairedLocations {
  pairs: LocationPair[]
  /**
   * Index files no data file in the batch could have indexed — a `.tbi` pasted
   * without its `.vcf.gz`, or one whose kind fits nothing present. Not the same
   * as "unused": an index that merely lost the race for a data file's single
   * index slot (the `.gzi` beside the `.fai` of one `.fa.gz`, a `.csi` beside a
   * `.bai`) is left out, because its data file is right there and every adapter
   * needing a second sidecar derives it from the data file's own URL anyway.
   */
  orphanIndexes: FileLocation[]
}

/**
 * Identity of a location within one batch: two locations with the same id are
 * the same file. The full path for a URI or a local path, so same-named files
 * in different directories stay distinct; the bare filename for a blob or file
 * handle, which carries no path — and whose opaque id is minted fresh on every
 * drop, so identifying by that would let the same file dropped twice through as
 * two tracks. Doubles as the pairing key, which is why a dropped `foo.bam` and
 * `foo.bam.bai` can find each other at all.
 */
export function locationId(loc: FileLocation) {
  if ('uri' in loc) {
    return loc.uri
  } else if ('localPath' in loc) {
    return loc.localPath
  } else {
    return getFileName(loc)
  }
}

/**
 * Splits a flat list of locations into data files paired with their index
 * sidecars, by the format table's pairing rules (`pairSelection`): `foo.bam`
 * takes `foo.bam.bai` or `foo.bai`, never `foo.tbi`. Data files with no
 * explicit index are emitted with `index: undefined` so `guessAdapter` can
 * infer it from the URL. Locations repeated under the same id (e.g. a URL
 * pasted twice) collapse to a single entry. `indexSuffixes` are those plugins
 * register for formats the table does not list.
 */
export function pairLocations(
  locations: FileLocation[],
  indexSuffixes: readonly string[] = [],
): PairedLocations {
  const unique = [
    ...new Map(locations.map(loc => [locationId(loc), loc])).values(),
  ]
  const { pairs, orphanIndexes } = pairSelection(
    unique,
    locationId,
    indexSuffixes,
  )
  return {
    pairs: pairs.map(({ data, index }) => ({ file: data, index })),
    orphanIndexes,
  }
}
