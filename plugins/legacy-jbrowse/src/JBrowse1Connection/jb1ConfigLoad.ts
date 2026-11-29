import { openLocation } from '@jbrowse/core/util/io'

import { atPath, locationPath, resolveDir, resolvePath } from '../location.ts'
import { parseJb1 } from './jb1ConfigParse.ts'
import { fillTemplate, isTrack } from './util.ts'

import type { Config, ProtoTrack, Track } from './types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { FileLocation } from '@jbrowse/core/util/types'

// JBrowse 1 kept a data directory's track list in either or both of these, so
// a missing one is normal rather than an error
const TRACK_LISTS = ['trackList.json', 'tracks.conf']

/**
 * Read the track list out of a JBrowse 1 data directory. Only the tracks and
 * the resolved directory survive: the rest of a JBrowse 1 config — display defaults,
 * `refSeqs`, `nameUrl`, the synthesized `stores` — describes the JBrowse 1
 * browser, which is not the thing being configured here.
 */
export async function fetchJb1(
  dataDir: FileLocation,
  pluginManager: PluginManager,
) {
  const root = resolveDir(dataDir)
  const dataRoot = locationPath(root)
  const tracks: Track[] = []
  const seen = new Set<string>()

  async function read(path: string) {
    if (seen.has(path)) {
      return false
    }
    seen.add(path)
    const config = await readConfig(atPath(root, path), path, pluginManager)
    if (config) {
      tracks.push(...regularizeTracks(config.tracks, { dataRoot }))
      const dir = atPath(root, path.replace(/\/[^/]*$/, ''))
      for (const include of [config.include ?? []].flat()) {
        await read(resolvePath(dir, include))
      }
    }
    return !!config
  }

  const found: boolean[] = []
  for (const name of TRACK_LISTS) {
    found.push(await read(`${dataRoot}/${name}`))
  }
  if (!found.includes(true)) {
    throw new Error(`could not read ${TRACK_LISTS.join(' or ')} in ${dataRoot}`)
  }
  return { dataDir: root, tracks }
}

async function readConfig(
  location: FileLocation,
  path: string,
  pluginManager: PluginManager,
) {
  let text: string
  try {
    text = await openLocation(location, pluginManager).readFile('utf8')
  } catch {
    return undefined
  }
  return parseJb1(text, path)
}

/**
 * JBrowse 1 accepted `tracks` as an array, as a single track, or as an object
 * keyed by label; let a track hold its settings in a `config` subobject; and
 * let any string value interpolate `{dataRoot}`.
 */
function regularizeTracks(
  tracks: Config['tracks'],
  fillWith: { dataRoot: string },
): Track[] {
  const list = Array.isArray(tracks)
    ? tracks
    : !tracks
      ? []
      : isTrack(tracks)
        ? [tracks]
        : Object.entries(tracks).map(([label, track]) => ({ label, ...track }))

  return (list as Track[]).map(track => {
    const { config, ...rest } = track as ProtoTrack
    const flat = { ...config, ...rest }
    return Object.fromEntries(
      Object.entries(flat).map(([key, value]) => [
        key,
        typeof value === 'string' ? fillTemplate(value, fillWith) : value,
      ]),
    )
  }) as Track[]
}
