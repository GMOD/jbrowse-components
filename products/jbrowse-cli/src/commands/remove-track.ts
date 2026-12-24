import {
  configTargetOptions,
  parseCommand,
  readConfigFile,
  requirePositional,
  resolveConfigPath,
} from '../utils.ts'
import { updateConfigFile } from './shared/config-operations.ts'

import type { Config } from '../base.ts'

const usage = 'jbrowse remove-track <trackId> [options]'

export async function run(args?: string[]) {
  await parseCommand(args, {
    description:
      'Remove a track configuration from a JBrowse 2 configuration. Be aware that this can cause crashes in saved sessions that refer to this track!',
    usage,
    examples: [
      '# remove a track from the config.json in the current directory',
      '$ jbrowse remove-track my_track_id',
      '',
      '# remove a track from a config.json in a specific installation directory',
      '$ jbrowse remove-track my_track_id --out /path/to/jb2/',
      '',
      '# remove a track from a specific config file',
      '$ jbrowse remove-track my_track_id --target /path/to/jb2/config.json',
    ],
    options: configTargetOptions,
    run: async ({ flags, positional: trackId }) => {
      requirePositional(trackId, 'trackId', usage)

      const target = await resolveConfigPath(flags.target, flags.out)

      const config: Config = await readConfigFile(target)

      if (config.tracks?.some(track => track.trackId === trackId)) {
        await updateConfigFile(target, current => ({
          ...current,
          tracks: current.tracks?.filter(track => track.trackId !== trackId),
        }))
        console.log(`Removed track with trackId: ${trackId} from ${target}`)
      } else {
        console.log(`No track found with trackId: ${trackId}`)
      }
    },
  })
}
