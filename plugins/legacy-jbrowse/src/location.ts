import { resolveUriLocation } from '@jbrowse/core/util/io'

import type { FileLocation } from '@jbrowse/core/util/types'

export function locationPath(location: FileLocation) {
  return 'uri' in location
    ? location.uri
    : 'localPath' in location
      ? location.localPath
      : ''
}

/**
 * The file at `path`, read the way `location` is: the same location type, and
 * for a URI the same `baseUri` and internet account.
 */
export function atPath(location: FileLocation, path: string): FileLocation {
  return 'localPath' in location
    ? { ...location, localPath: path }
    : 'uri' in location
      ? { ...location, uri: path }
      : location
}

/**
 * A directory's location with its uri resolved against any `baseUri` and no
 * trailing slash, so a path inside it is a plain join.
 */
export function resolveDir(location: FileLocation) {
  const resolved = 'uri' in location ? resolveUriLocation(location) : location
  return atPath(resolved, locationPath(resolved).replace(/\/$/, ''))
}

/**
 * `path` resolved against the directory `dir` names. A URL directory resolves
 * it as a browser would; a local path, or a uri with no base to resolve
 * against, joins it unless it is already absolute. JBrowse 1's `{refseq}`
 * survives either way.
 */
export function resolvePath(dir: FileLocation, path: string) {
  const root = `${locationPath(dir)}/`
  return 'uri' in dir && URL.canParse(root)
    ? new URL(path, root).href.replaceAll(/%7B/gi, '{').replaceAll(/%7D/gi, '}')
    : /^(\w[\w+.-]*:|\/)/.test(path)
      ? path
      : `${root}${path}`
}
