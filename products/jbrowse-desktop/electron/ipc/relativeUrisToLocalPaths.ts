import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { isShortFileKey, liftBareFiles } from '@jbrowse/launch-args'

// A location node is `{ uri }` and at most the two keys that travel with it.
// Anything else carrying a `uri` is a shorthand — an adapter (`{ type, uri }`)
// or the flat assembly form (`{ name, uri }`) — whose `uri` is consumed by an
// expander in the renderer that derives the canonical location keys and every
// sibling index from it. Same rule, and same reason, as localFiles.ts.
const LOCATION_KEYS = new Set(['uri', 'baseUri', 'locationType'])

// A plugin's `umdLoc`/`esmLoc` is shaped like a location node and is a url the
// plugin loader resolves, never a file openLocation reads
const PLUGIN_LOCATION_KEYS = new Set(['umdLoc', 'esmLoc'])

// `sequence: { adapter: { uri } }` is the one adapter shorthand with no `type`,
// so it too is told apart from a location node only by the key it hangs off, as
// `refNameAliases: { uri }`, `cytobands: { uri }` and a search index's `{ uri }`
// are. A `bedLocation` takes the short form too, but its `{ uri }` is a location
function isLocationNode(record: Record<string, unknown>, parentKey = '') {
  return (
    parentKey !== 'adapter' &&
    (parentKey === 'bedLocation' || !isShortFileKey(parentKey)) &&
    !PLUGIN_LOCATION_KEYS.has(parentKey) &&
    Object.keys(record).every(key => LOCATION_KEYS.has(key))
  )
}

// Requires >=2 chars before the colon so a Windows drive letter (C:\data.bam)
// is resolved as a local path, not mistaken for a scheme like http:/file:/data:
function isRelative(uri: unknown): uri is string {
  return typeof uri === 'string' && !/^[a-z][a-z0-9+.-]+:/i.test(uri)
}

// An absolute path opens as written. Given a base it would be read as url syntax,
// and a `#`, a `%` or a drive letter in it would name another file
function isRelativePath(uri: unknown): uri is string {
  return isRelative(uri) && !path.isAbsolute(uri)
}

// A hand-written config.json opened from disk may point at sibling data files
// by relative path (e.g. `{ "uri": "data.bam" }`). Desktop can only read local
// files as a `localPath` — a bare `uri` has no base to resolve against and
// cannot fetch a local file — so rewrite each scheme-less `uri` into a
// `localPath` resolved against the config's own directory. URIs that carry a
// scheme (http:, file:, data:) or an explicit `baseUri` (a web/hub config whose
// relative URIs resolve against that base) are left untouched.
//
// A shorthand's `uri` gets a `baseUri` of the config's directory instead of the
// rewrite. Replacing it would take the shorthand with it: `{ type: 'BamAdapter',
// uri }` would become an adapter with no `bamLocation` at all, because
// normalizeSnapshot keys on `uri` and would find none — an empty track and
// nothing logged. The expanders carry `baseUri` down onto every location they
// build, so the file and its derived `.bai`/`.fai`/`.gzi` all resolve against
// the config, and openLocation reads the resulting file: URI as a local path. A
// `bigWigs` list of paths takes the same `baseUri`, and a file written as a bare
// path becomes `{ uri }` first, as `addRelativeUris` has it for a fetched config.
export function relativeUrisToLocalPaths(
  node: unknown,
  configDir: string,
  parentKey?: string,
): void {
  if (!node || typeof node !== 'object') {
    return
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      relativeUrisToLocalPaths(item, configDir, parentKey)
    }
    return
  }
  const obj = node as Record<string, unknown>
  // trailing separator so the directory itself is the base, rather than its
  // last segment being replaced by the relative uri
  const baseUri = pathToFileURL(`${configDir}${path.sep}`).href
  const { uri, bigWigs } = obj
  if (obj.baseUri === undefined) {
    if (isRelative(uri)) {
      if (isLocationNode(obj, parentKey)) {
        obj.localPath = path.resolve(configDir, uri)
        obj.locationType = 'LocalPathLocation'
        delete obj.uri
      } else if (PLUGIN_LOCATION_KEYS.has(parentKey ?? '')) {
        // a file: url built from the path, so a drive letter or a `#` in it is
        // not read as url syntax
        obj.uri = pathToFileURL(path.resolve(configDir, uri)).href
      } else if (isRelativePath(uri)) {
        obj.baseUri = baseUri
      }
    } else if (Array.isArray(bigWigs) && bigWigs.some(isRelativePath)) {
      obj.baseUri = baseUri
    }
  }
  // recurse regardless: an adapter can carry a shorthand `uri` AND a nested
  // location (e.g. a BAM's `uri` plus its `index.location.uri`)
  for (const key of Object.keys(obj)) {
    const value = liftBareFiles(key, obj[key])
    obj[key] = value
    relativeUrisToLocalPaths(value, configDir, key)
  }
}
