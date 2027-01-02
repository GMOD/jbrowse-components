import { pairSelection } from '@jbrowse/core/util/indexCandidates'
import { getBlob } from '@jbrowse/core/util/tracks'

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
 * in different directories stay distinct. A picked file carries no path, and a
 * blob's opaque id is minted fresh on every drop, so a blob is its name, size
 * and modification time, and a file handle its name and the id it is stored
 * under. Doubles as the pairing key, which compares without the query: a
 * dropped `foo.bam` finds its `foo.bam.bai`.
 */
export function locationId(loc: FileLocation) {
  if ('uri' in loc) {
    return loc.uri
  } else if ('localPath' in loc) {
    return loc.localPath
  } else {
    const file = 'blobId' in loc ? getBlob(loc.blobId) : undefined
    const version =
      'handleId' in loc
        ? loc.handleId
        : file
          ? `${file.size}-${file.lastModified}`
          : ''
    return `picked:/${encodeURIComponent(loc.name)}?${version}`
  }
}

const pickedPath = (id: string) => id.split('?', 1)[0]!.toLowerCase()
const withoutExtension = (path: string) => path.replace(/\.[^./\\]+$/, '')

/**
 * The ids that go when a row is removed: its own, its index's, and for a picked
 * file those of its indexes that no row holds. One left behind could be taken
 * by a different file of the removed one's name.
 */
export function idsRemovedWithRow(
  row: { id: string; indexId?: string },
  rows: { id: string; indexId?: string }[],
  locations: FileLocation[],
) {
  const held = new Set(rows.flatMap(r => [r.id, r.indexId]))
  const data = pickedPath(row.id)
  const indexed = [data, withoutExtension(data)]
  return new Set([
    row.id,
    ...(row.indexId ? [row.indexId] : []),
    ...(data.startsWith('picked:/')
      ? locations
          .map(locationId)
          .filter(
            id =>
              !held.has(id) &&
              indexed.includes(withoutExtension(pickedPath(id))),
          )
      : []),
  ])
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
