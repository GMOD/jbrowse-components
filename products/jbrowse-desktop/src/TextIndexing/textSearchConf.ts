import {
  isSupportedIndexingAdapter,
  trixFilePaths,
} from '@jbrowse/text-indexing-core'

import type { Track } from '@jbrowse/text-indexing-core'

export function createTextSearchConf(
  name: string,
  assemblyNames: string[],
  locationPath: string,
) {
  const paths = trixFilePaths(locationPath, name)
  return {
    type: 'TrixTextSearchAdapter' as const,
    ixFilePath: {
      localPath: paths.ix,
      locationType: 'LocalPathLocation' as const,
    },
    ixxFilePath: {
      localPath: paths.ixx,
      locationType: 'LocalPathLocation' as const,
    },
    assemblyNames,
  }
}

export function findTrackConfigToIndex(tracks: Track[], trackId: string) {
  const track = tracks.find(t => trackId === t.trackId)
  if (!track) {
    throw new Error(`Track not found in session for trackId ${trackId}`)
  }
  if (!isSupportedIndexingAdapter(track.adapter?.type)) {
    throw new Error(
      `Track ${trackId} cannot be text-indexed: only GFF3, GTF, VCF and GenBank tracks can`,
    )
  }
  return track
}
