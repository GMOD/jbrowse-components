import { parseCommaSeparatedString } from '../../utils.ts'
import { updateConfigFile } from '../shared/config-operations.ts'
import { createTrixAdapter, currentIndexFileOf } from './adapter-utils.ts'
import {
  formatDryRun,
  getAssemblyNames,
  getTrackConfigs,
  loadConfigForIndexing,
  prepareIndexDriverFlags,
} from './config-utils.ts'
import { indexDriver } from './indexing-utils.ts'

import type { SearchIndexEntry, TrixTextSearchAdapter } from '../../base.ts'
import type { TextIndexFlags } from './index.ts'

// `adapters` with `added` where the entry for the same index files was, or last
function withIndex(adapters: SearchIndexEntry[], added: TrixTextSearchAdapter) {
  const same = (entry: SearchIndexEntry) =>
    currentIndexFileOf(entry) === currentIndexFileOf(added)
  const at = adapters.findIndex(same)
  return at === -1
    ? [...adapters, added]
    : adapters
        .filter((a, i) => i === at || !same(a))
        .map((a, i) => (i === at ? added : a))
}

export async function aggregateIndex(flags: TextIndexFlags): Promise<void> {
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
    dryrun,
    prefixSize,
  } = flags
  const { config, configPath, outLocation } = await loadConfigForIndexing(
    target,
    out,
  )

  const existing = config.aggregateTextSearchAdapters ?? []

  // sequential, not Promise.all: each assembly's indexer owns the progress bar
  // and streams whole files through ixIxx. Each is saved as it finishes, so a
  // later failure or a Ctrl-C keeps it.
  for (const asm of getAssemblyNames(config, assemblies)) {
    const trackConfigs = getTrackConfigs(
      config,
      parseCommaSeparatedString(tracks),
      asm,
      parseCommaSeparatedString(excludeTracks),
    )
    if (!trackConfigs.length) {
      console.log(`Indexing assembly ${asm}...(no tracks found)...`)
      continue
    }
    console.log(`Indexing assembly ${asm}...`)

    if (dryrun) {
      console.log(formatDryRun(trackConfigs))
      continue
    }

    const trixConf = createTrixAdapter(asm, [asm])
    if (
      !force &&
      existing.some(x => currentIndexFileOf(x) === currentIndexFileOf(trixConf))
    ) {
      console.log(
        `Note: ${asm} has already been indexed with this configuration, ${
          tracks
            ? 'use --force without --tracks to rebuild its index with every track. With --tracks, --force replaces the whole index with just those tracks'
            : 'use --force to overwrite this assembly'
        }. Skipping for now`,
      )
      continue
    }

    await indexDriver({
      trackConfigs,
      outLocation,
      name: asm,
      assemblyNames: [asm],
      ...prepareIndexDriverFlags({
        attributes,
        exclude,
        include,
        quiet,
        prefixSize,
      }),
    })
    await updateConfigFile(configPath, latest => ({
      ...latest,
      aggregateTextSearchAdapters: withIndex(
        latest.aggregateTextSearchAdapters ?? [],
        trixConf,
      ),
    }))
  }
}
