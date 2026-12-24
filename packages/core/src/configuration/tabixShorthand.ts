import { isPlainObject } from '../util/objectUtils.ts'
import {
  dataFileOf,
  fillLocations,
  siblingOf,
  writtenOver,
} from './fillLocations.ts'
import { indexSuffix, isCsiLocation } from './indexType.ts'

import type { IndexType, SiblingIndexType } from './indexType.ts'

/**
 * The index type a config asks for, by whichever of its three spellings: the
 * `csi` flag, `index.indexType`, or the extension on the index file it names.
 * Explicit beats derived.
 *
 * One reader for all three, because they are one fact and disagreeing copies of
 * it open the wrong parser — `openTabixIndexFilehandle` hands @gmod/tabix a
 * `csiFilehandle` or a `tbiFilehandle` off `indexType` alone.
 */
export function requestedIndexType(
  snap: Record<string, unknown>,
  fallback: SiblingIndexType,
): IndexType {
  const written = isPlainObject(snap.index) ? snap.index : undefined
  const declared = written?.indexType
  if (declared === 'CSI') {
    return 'CSI'
  }
  if (declared === fallback) {
    return fallback
  }
  return snap.csi || isCsiLocation(written?.location) ? 'CSI' : fallback
}

/**
 * The `index` half of an indexed adapter's shorthand snapshot. The filename
 * follows from {@link requestedIndexType}, so the type and the extension cannot
 * disagree, and whatever the config wrote under `index` then wins member by
 * member: naming a location keeps the derived type, naming a type keeps the
 * derived location. An `index` that is no object, or an `indexType` the
 * enumeration does not have, reaches the schema to be refused rather than being
 * quietly read as the sibling format. The index is beside `file`, the `uri` one
 * unless given.
 */
export function indexSnapshot(
  snap: Record<string, unknown>,
  fallback: SiblingIndexType,
  file: Record<string, unknown> = { uri: snap.uri, baseUri: snap.baseUri },
): unknown {
  const index = snap.index ?? {}
  const indexType = requestedIndexType(snap, fallback)
  return isPlainObject(index)
    ? writtenOver(
        { indexType, location: siblingOf(file, indexSuffix(indexType)) },
        index,
      )
    : index
}

/** {@link indexSnapshot} for the tabix family, whose sibling format is TBI. */
export function tabixIndexSnapshot(
  snap: Record<string, unknown>,
  file?: Record<string, unknown>,
) {
  return indexSnapshot(snap, 'TBI', file)
}

/**
 * Expand an indexed adapter's one-line shorthand — `{ uri: 'x.gff.gz' }`, plus
 * optional `csi` — into the full `{ <locationKey>, index }` snapshot. A snapshot
 * writing out `<locationKey>` and no index gets the index beside that file too,
 * where the slot's default would open a placeholder path.
 *
 * `locationKey` is the only thing that differs between adapters
 * (`gffGzLocation`, `vcfGzLocation`, `bedGzLocation`, `pifGzLocation`, …). An
 * adapter whose shorthand carries more (maf's `tree`) composes
 * `tabixIndexSnapshot` directly.
 *
 * Kept a plain function rather than folded into `ConfigurationSchema`:
 * `scripts/generateConfigManifest.ts` derives each adapter's `shorthandKeys` by
 * EXECUTING `normalizeSnapshot` against probe snapshots, so the manifest and the
 * config docs follow this without knowing it exists. It finds the candidate keys
 * by reading them out of source, following what an adapter schema imports.
 */
export function expandTabixShorthand(
  snap: Record<string, unknown>,
  locationKey: string,
  fallback: SiblingIndexType = 'TBI',
) {
  const file = dataFileOf(snap, locationKey)
  return file
    ? {
        ...fillLocations(snap, { [locationKey]: file }, ['csi']),
        index: indexSnapshot(snap, fallback, file),
      }
    : snap
}
