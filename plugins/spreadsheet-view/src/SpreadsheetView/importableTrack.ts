import { isFileLocation } from '@jbrowse/core/util'
import {
  getConfAssemblyNamesOrNone,
  toTrackConfigEntry,
} from '@jbrowse/core/util/tracks'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { AnyTrackConfig } from '@jbrowse/core/configuration'

export const fileTypes = ['VCF', 'BED', 'BEDPE', 'STAR-Fusion'] as const

/** the adapters a sheet can read a track of, and the file type each reads */
export const adapterFileTypes: Record<string, (typeof fileTypes)[number]> = {
  VcfAdapter: 'VCF',
  VcfTabixAdapter: 'VCF',
  BcfAdapter: 'VCF',
  BedAdapter: 'BED',
  BedTabixAdapter: 'BED',
  BedpeAdapter: 'BEDPE',
  StarFusionAdapter: 'STAR-Fusion',
}

// a bedMethyl or a bedGraph is read by a BED adapter too, and is no table of
// features
const TRACK_TYPES = new Set(['FeatureTrack', 'VariantTrack'])

// BedAdapter's settings for the columns its locus is in, and their older names
const bedLocusColumns = {
  refNameColumn: 0,
  colRef: 0,
  startColumn: 1,
  colStart: 1,
  endColumn: 2,
  colEnd: 2,
}

// the sheet reads the file alone, and a BED's locus off its first three columns
function readsLocusElsewhere(adapter: Record<string, unknown>) {
  return Object.entries(bedLocusColumns).some(
    ([slot, column]) => (adapter[slot] ?? column) !== column,
  )
}

/**
 * The file a sheet would read for a track, its type and its assemblies;
 * undefined for a track no sheet can show. The import form's track list, the
 * `track` launch key and the track menu item all ask this.
 */
export function importableTrack(
  pluginManager: PluginManager,
  track: AnyTrackConfig,
) {
  const { type, adapter: written } = toTrackConfigEntry(track)
  const adapter = (written ?? {}) as Record<string, unknown>
  const adapterType = typeof adapter.type === 'string' ? adapter.type : ''
  const fileType = adapterFileTypes[adapterType]
  if (!fileType || !TRACK_TYPES.has(type) || readsLocusElsewhere(adapter)) {
    return undefined
  }
  const { locationKey, normalizeSnapshot } =
    pluginManager.getAdapterType(adapterType)
  const loc =
    locationKey && (normalizeSnapshot?.(adapter) ?? adapter)[locationKey]
  return isFileLocation(loc)
    ? {
        type: fileType,
        loc,
        assemblyNames: getConfAssemblyNamesOrNone(track),
      }
    : undefined
}
