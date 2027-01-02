import { getFileName } from '@jbrowse/core/util/tracks'

import type { AssemblyConf } from '@jbrowse/core/util/assemblyConfigUtils'

/**
 * The feature track of each assembly read from a GenBank file, which holds the
 * genes beside the sequence. Its trackId follows the sequence track's, which is
 * unique to each opening of a file.
 */
export function genbankTracks(confs: AssemblyConf[]) {
  return confs.flatMap(({ name, sequence: { trackId, adapter } }) =>
    adapter.type === 'GenbankSequenceAdapter'
      ? [
          {
            type: 'FeatureTrack',
            trackId: `${trackId}-features`,
            name: getFileName(adapter.genbankLocation),
            assemblyNames: [name],
            adapter: {
              type: 'GenbankAdapter',
              genbankLocation: adapter.genbankLocation,
            },
          },
        ]
      : [],
  )
}
