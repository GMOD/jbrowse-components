import { fileNameOf, indexTypeNamedBy } from '@jbrowse/add-track-core'

import { isPlainObject } from '../util/objectUtils.ts'

import type { ConfigNodeActions } from './types.ts'

/** The sibling index format of a family: TBI for tabix, BAI for BAM. */
export type SiblingIndexType = 'TBI' | 'BAI'
export type IndexType = SiblingIndexType | 'CSI'

/** The extension an index of this type carries: `CSI` → `.csi`, `TBI` → `.tbi`. */
export function indexSuffix(indexType: IndexType) {
  return `.${indexType.toLowerCase()}`
}

/**
 * Whether a file location names a CSI. htslib writes `.csi` in place of a `.bai`
 * or a `.tbi` for a reference over 512 Mb and on request at any size, so the
 * extension is the only thing distinguishing the two parsers.
 *
 * `makeIndexType` in `util/tracks.ts` asks this of a bare filename, for the
 * guessers and add-track forms that WRITE an `indexType` beside the location.
 * Those stay: a config the CLI or jbrowse-img writes is read by older JBrowse
 * versions, which have no inference to fall back on.
 */
export function isCsiLocation(location: unknown) {
  return indexTypeOfLocation(location) === 'CSI'
}

function indexTypeOfLocation(location: unknown) {
  // a file picked in the browser carries only its name
  const file = isPlainObject(location)
    ? (location.uri ?? location.localPath ?? location.name)
    : undefined
  return typeof file === 'string'
    ? indexTypeNamedBy(fileNameOf(file))
    : undefined
}

/**
 * An index sub-schema's snapshot with `indexType` filled in from the location it
 * names, where it states none. Only CSI is ever filled in — the sibling format
 * is the slot's own default.
 *
 * Belongs to the sub-schema rather than to the `uri` shorthand because it has to
 * cover the paths no shorthand runs on: a long-form config, and an add-track
 * form that writes a location and nothing else.
 */
export function fillIndexType(snap: Record<string, unknown>) {
  // `location` leads, since a settings bag writes members in order and a write
  // of it can reset the type the bag states
  const ordered = Object.hasOwn(snap, 'location')
    ? { location: snap.location, ...snap }
    : snap
  return snap.indexType === undefined && isCsiLocation(snap.location)
    ? { ...ordered, indexType: 'CSI' }
    : ordered
}

/**
 * An index sub-schema's write of `location` takes the type the new file's name
 * says where the old name said another, so a CSI repointed at a `.tbi` is not
 * opened as a CSI. A type stated for a misnamed file outlives a move.
 */
export function indexTypeFollowsLocation(
  self: ConfigNodeActions & { location?: unknown },
) {
  const { setSlot } = self
  return {
    setSlot(slotName: string, value: unknown) {
      const before = indexTypeOfLocation(self.location)
      setSlot(slotName, value)
      const named = indexTypeOfLocation(self.location)
      if (named && named !== before) {
        setSlot('indexType', named === 'CSI' ? named : undefined)
      }
    },
  }
}
