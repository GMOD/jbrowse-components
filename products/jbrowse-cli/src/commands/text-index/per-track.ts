import {
  currentTextSearch,
  trixFileUris,
  withCurrentTextSearch,
} from '@jbrowse/text-indexing-core'

import { parseCommaSeparatedString } from '../../utils.ts'
import { updateConfigFile } from '../shared/config-operations.ts'
import { createTrixAdapter, indexFileOf } from './adapter-utils.ts'
import {
  canonicalAssemblyName,
  formatDryRun,
  getTrackConfigs,
  loadConfigForIndexing,
  prepareIndexDriverFlags,
} from './config-utils.ts'
import { indexDriver } from './indexing-utils.ts'
import {
  validateAssembliesForPerTrack,
  validateTrackConfigs,
} from './validators.ts'

import type { TextIndexFlags } from './index.ts'

export async function perTrackIndex(flags: TextIndexFlags): Promise<void> {
  const {
    out,
    target,
    tracks,
    excludeTracks,
    assemblies,
    attributes,
    quiet,
    force,
    exclude,
    include,
    prefixSize,
    dryrun,
  } = flags
  validateAssembliesForPerTrack(assemblies)
  const { config, configPath, outLocation } = await loadConfigForIndexing(
    target,
    out,
  )
  const confs = getTrackConfigs(
    config,
    parseCommaSeparatedString(tracks),
    undefined,
    parseCommaSeparatedString(excludeTracks),
  )
  validateTrackConfigs(confs)
  if (dryrun) {
    console.log(formatDryRun(confs))
    return
  }

  // sequential, not Promise.all: each track's indexer owns the progress bar and
  // streams a whole file through ixIxx. Each is saved as it finishes, so a later
  // failure or a Ctrl-C keeps it.
  const canonical = canonicalAssemblyName(config)
  for (const trackConfig of confs) {
    const { trackId } = trackConfig
    const assemblyNames = trackConfig.assemblyNames.map(canonical)
    const existing = currentTextSearch(trackConfig)?.adapter
    if (existing && !force) {
      console.log(
        `Note: ${trackId} has already been indexed with this configuration, use --force to overwrite this track. Skipping for now`,
      )
      continue
    }
    console.log(`Indexing track ${trackId}...`)

    await indexDriver({
      trackConfigs: [trackConfig],
      outLocation,
      name: trackId,
      assemblyNames,
      ...prepareIndexDriverFlags({
        attributes,
        exclude,
        include,
        quiet,
        prefixSize,
      }),
    })
    // a track keeps an adapter that already names the files just written, however
    // it spells them; any other adapter — none, desktop's own index, one written
    // by hand — is replaced, or --force would refresh files nothing reads.
    if (!existing || indexFileOf(existing) !== trixFileUris(trackId).ix) {
      const adapter = createTrixAdapter(trackId, assemblyNames)
      await updateConfigFile(configPath, latest => ({
        ...latest,
        tracks: latest.tracks?.map(track =>
          track.trackId === trackId
            ? {
                ...withCurrentTextSearch(track),
                textSearch: { ...currentTextSearch(track), adapter },
              }
            : track,
        ),
      }))
    }
  }
}
