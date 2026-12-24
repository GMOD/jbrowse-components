import {
  parseCommaSeparatedString,
  readConfigFile,
  writeJsonFile,
} from '../../utils.ts'
import { createTrixAdapter, indexFileOf } from './adapter-utils.ts'
import {
  formatDryRun,
  getAssemblyNames,
  getTrackConfigs,
  loadConfigForIndexing,
  prepareIndexDriverFlags,
} from './config-utils.ts'
import { indexDriver } from './indexing-utils.ts'

import type { Config, TrixTextSearchAdapter } from '../../base.ts'
import type { TextIndexFlags } from './index.ts'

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
  // and streams whole files through ixIxx
  const written: TrixTextSearchAdapter[] = []
  try {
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
        existing.some(x => indexFileOf(x) === indexFileOf(trixConf))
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
      written.push(trixConf)
    }
  } finally {
    if (written.length > 0) {
      // read again, since indexing takes long enough for an edit or an add-track
      // to have changed the config meanwhile
      const latest = await readConfigFile<Config>(configPath)
      await writeJsonFile(configPath, {
        ...latest,
        // upsert by index file: a Map keyed on it keeps the first occurrence's
        // position while the last value wins, so re-indexing an assembly replaces
        // its entry in place and a new one lands at the end
        aggregateTextSearchAdapters: [
          ...new Map(
            [...(latest.aggregateTextSearchAdapters ?? []), ...written].map(
              a => [indexFileOf(a), a],
            ),
          ).values(),
        ],
      })
    }
  }
}
