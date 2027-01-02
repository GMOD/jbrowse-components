import { localFileRefusal, openLocation } from '@jbrowse/core/util/io'

import { atPath, locationPath, resolveDir, resolvePath } from '../location.ts'
import { parseJb1 } from './jb1ConfigParse.ts'
import { fillTemplate, isTrack } from './util.ts'

import type { Config, Include, ProtoTrack, Track } from './types.ts'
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
 *
 * As in JBrowse 1, a track whose label an earlier file also has is that track,
 * and the later file's settings win: `tracks.conf` over `trackList.json`, and
 * an included file over the one that includes it. `unreadIncludes` names the
 * included files that could not be read or parsed.
 */
export async function fetchJb1(
  dataDir: FileLocation,
  pluginManager: PluginManager,
) {
  const root = resolveDir(dataDir)
  const dataRoot = locationPath(root)
  let tracks: Track[] = []
  const unreadIncludes: { path: string; error: unknown }[] = []
  const seen = new Set<string>()

  function readText(path: string) {
    return openLocation(atPath(root, path), pluginManager).readFile('utf8')
  }

  async function addConfig(config: Config, path: string) {
    const fileDir = atPath(root, path.replace(/\/[^/]*$/, ''))
    tracks = mergeTracks(tracks, regularizeTracks(config, root, fileDir))
    for (const include of [config.include].flat().flatMap(i => i || [])) {
      await addInclude(include, fileDir)
    }
  }

  async function addInclude(include: Include, fileDir: FileLocation) {
    let path = JSON.stringify(include)
    let config: Config | undefined
    try {
      const url = typeof include === 'string' ? include : include.url
      path = resolvePath(fileDir, fillTemplate(url, { dataRoot }))
      const refusal = localFileRefusal(atPath(root, path), fileDir)
      if (refusal) {
        throw new Error(refusal)
      }
      if (!seen.has(path)) {
        seen.add(path)
        config = parseJb1(await readText(path), path)
      }
    } catch (error) {
      unreadIncludes.push({ path, error })
    }
    if (config) {
      await addConfig(config, path)
    }
  }

  const paths = TRACK_LISTS.map(name => `${dataRoot}/${name}`)
  for (const path of paths) {
    seen.add(path)
  }
  const reads = await Promise.allSettled(paths.map(path => readText(path)))
  for (const [i, read] of reads.entries()) {
    if (read.status === 'fulfilled') {
      await addConfig(parseJb1(read.value, paths[i]), paths[i]!)
    }
  }
  const [firstRead] = reads
  if (
    firstRead?.status === 'rejected' &&
    reads.every(read => read.status === 'rejected')
  ) {
    throw new Error(
      `could not read ${TRACK_LISTS.join(' or ')} in ${dataRoot}: ${firstRead.reason}`,
      { cause: firstRead.reason },
    )
  }
  return { dataDir: root, tracks, unreadIncludes }
}

// a path that does not resolve is left for the track's conversion to report
function resolveOrKeep(dir: FileLocation, path: string) {
  try {
    return resolvePath(dir, path)
  } catch {
    return path
  }
}

const FILE_KEY = /urlTemplate$/i

function mergeTracks(earlier: Track[], later: Track[]) {
  const merged = [...earlier]
  const indexByLabel = new Map(earlier.map((t, i) => [t.label, i]))
  for (const track of later) {
    const i = track.label ? indexByLabel.get(track.label) : undefined
    if (i === undefined) {
      merged.push(track)
    } else {
      merged[i] = mergeTrack(merged[i]!, track)
    }
  }
  return merged
}

// a track given a new file takes neither the store nor the index of the old one
function mergeTrack(earlier: Track, later: Track): Track {
  const kept = later.urlTemplate
    ? Object.fromEntries(
        Object.entries(earlier).filter(
          ([key]) => key !== 'storeClass' && !FILE_KEY.test(key),
        ),
      )
    : earlier
  return {
    ...kept,
    ...later,
    ...(earlier.metadata && later.metadata
      ? { metadata: { ...earlier.metadata, ...later.metadata } }
      : {}),
  }
}

/**
 * JBrowse 1 accepted `tracks` as an array, as a single track, or as an object
 * keyed by label; let a track hold its settings in a `config` subobject; and
 * let any string value interpolate `{dataRoot}`. A file is relative to the
 * `baseUrl` of its track or its config, or else to the config file naming it,
 * so one that is not relative to the data directory is made absolute. A
 * `baseUrl` that is itself relative was relative to the JBrowse 1 page, which
 * is not known here, so it is ignored.
 */
function regularizeTracks(
  { tracks, baseUrl }: Config,
  root: FileLocation,
  fileDir: FileLocation,
): Track[] {
  const dataRoot = locationPath(root)
  const dirOf = (url: unknown, dir: FileLocation) => {
    const filled =
      typeof url === 'string' ? fillTemplate(url, { dataRoot }) : ''
    try {
      return /^(\w[\w+.-]*:|\/)/.test(filled)
        ? resolveDir(atPath(dir, resolvePath(dir, filled)))
        : dir
    } catch {
      return dir
    }
  }
  const configDir = dirOf(baseUrl, fileDir)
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
    const dir = dirOf(flat.baseUrl, configDir)
    const isInRoot = locationPath(dir) === dataRoot
    return Object.fromEntries(
      Object.entries(flat).map(([key, value]) => {
        const filled =
          typeof value === 'string' ? fillTemplate(value, { dataRoot }) : value
        return [
          key,
          typeof filled === 'string' && !isInRoot && FILE_KEY.test(key)
            ? resolveOrKeep(dir, filled)
            : filled,
        ]
      }),
    )
  }) as Track[]
}
