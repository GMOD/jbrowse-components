import { GenomesFile, TrackDbFile } from '@gmod/ucsc-hub'
import { isUriLocation } from '@jbrowse/core/util'
import { escapeHTML } from '@jbrowse/core/util/htmlText'
import { openLocation } from '@jbrowse/core/util/io'
import { isWebUrl } from '@jbrowse/core/util/jbrowseProtocol'

import type PluginManager from '@jbrowse/core/PluginManager'
import type {
  FileLocation,
  LocalPathLocation,
  UriLocation,
} from '@jbrowse/core/util'

// the location kinds a hub file can be loaded from and resolve children against
export type HubLocation = UriLocation | LocalPathLocation

export async function fetchGenomesFile(
  genomesLoc: FileLocation,
  pluginManager: PluginManager,
) {
  const genomesFileText = await openLocation(
    genomesLoc,
    pluginManager,
  ).readFile('utf8')
  return new GenomesFile(genomesFileText)
}

export async function fetchTrackDbFile(
  trackDbLoc: HubLocation,
  pluginManager: PluginManager,
) {
  const { text, unreadIncludes } = await expandIncludes(
    await openLocation(trackDbLoc, pluginManager).readFile('utf8'),
    hubBaseUrl(trackDbLoc),
    pluginManager,
  )
  return { trackDb: new TrackDbFile(text), unreadIncludes }
}

export interface UnreadInclude {
  path: string
  error: unknown
}

/**
 * A trackDb's text with each `include` line replaced by the file it names, as
 * UCSC's trackDbFromOpenRa reads them: the path is relative to the file holding
 * the line, and a line inside a track stanza is not an include. The included
 * tracks' own files stay relative to the trackDb the genome names. A file is
 * read once however many lines name it, which also ends a cycle.
 */
export async function expandIncludes(
  text: string,
  fileUrl: string,
  pluginManager: PluginManager,
  seen = new Set([fileUrl]),
): Promise<{ text: string; unreadIncludes: UnreadInclude[] }> {
  let inTrack = false
  const parts = await Promise.all(
    text.split(/\r?\n/).map(async line => {
      inTrack = line.trim() !== '' && (inTrack || /^\s*track\s/.test(line))
      const path = inTrack
        ? undefined
        : /^\s*include\s+(["']?)(.+?)\1(?:\s|$)/.exec(line)?.[2]
      return path === undefined
        ? { text: line, unreadIncludes: [] }
        : await readInclude(path, fileUrl, pluginManager, seen)
    }),
  )
  return {
    text: parts.map(part => part.text).join('\n'),
    unreadIncludes: parts.flatMap(part => part.unreadIncludes),
  }
}

async function readInclude(
  path: string,
  parentUrl: string,
  pluginManager: PluginManager,
  seen: Set<string>,
) {
  try {
    const loc = makeLocFromUri(path, parentUrl)
    const url = hubBaseUrl(loc)
    if (seen.has(url)) {
      return { text: '', unreadIncludes: [] }
    }
    seen.add(url)
    const included = await expandIncludes(
      await openLocation(loc, pluginManager).readFile('utf8'),
      url,
      pluginManager,
      seen,
    )
    return { ...included, text: `\n${included.text}\n` }
  } catch (error) {
    return { text: '', unreadIncludes: [{ path, error }] }
  }
}

// local path <-> file:// url so that relative paths and `..` segments resolve
// through the same new URL() machinery used for remote hubs
function localPathToFileUrl(localPath: string) {
  const p = localPath.replaceAll('\\', '/')
  return `file://${p.startsWith('/') ? '' : '/'}${p}`
}

function fileUrlToLocalPath(fileUrl: string) {
  const p = decodeURIComponent(new URL(fileUrl).pathname)
  // windows drive paths come back as /C:/... , strip the leading slash
  return /^\/[a-zA-Z]:/.test(p) ? p.slice(1) : p
}

// absolute base url for a hub file, against which its relative children resolve;
// http(s) urls pass through, local paths become file:// urls
export function hubBaseUrl(base: HubLocation) {
  return isUriLocation(base)
    ? resolve(base.uri, base.baseUri)
    : localPathToFileUrl(base.localPath)
}

// resolve a track's data path against its trackDb location. `fallback` supplies
// a default path (e.g. an index sitting next to its data file) when `path` is
// empty.
export function makeLoc(path: string, base: HubLocation, fallback?: string) {
  return makeLocFromUri(path || fallback || '', hubBaseUrl(base))
}

// build a location for a hub-relative path resolved against a base url; emits a
// LocalPathLocation when the base is a file:// (local desktop) url. A hub on the
// web names only files on the web: only a hub opened from this computer reads
// from it.
export function makeLocFromUri(path: string, baseUrl: string): HubLocation {
  const uri = resolve(path, baseUrl)
  if (!baseUrl.startsWith('file:') && !isWebUrl(uri)) {
    throw new Error(
      `The hub at ${baseUrl} names ${uri}, and a hub on the web can only name files served over http or https`,
    )
  }
  return uri.startsWith('file://')
    ? {
        localPath: fileUrlToLocalPath(uri),
        locationType: 'LocalPathLocation' as const,
      }
    : {
        uri,
        locationType: 'UriLocation' as const,
      }
}

export function resolve(uri: string, baseUri?: string) {
  return new URL(uri, baseUri).href
}

// wrap a hub-relative html/htmlPath into an anchor pointing at the resolved url,
// stored in track/assembly metadata for display. `path` is hub-controlled text
// going into markup, so it is escaped on both sides of the tag rather than
// relying on the sanitizer that happens to sit at the far end of every current
// reader
export function htmlLink(path: string, baseUri?: string) {
  return `<a href="${escapeHTML(resolve(path, baseUri))}">${escapeHTML(path)}</a>`
}

// build the connection's load notification: which assemblies had tracks loaded
// (with counts), which were skipped because no matching assembly was present
// and none could be added, which had a trackDb that could not be read, and
// which included files could not be read
export function formatHubLoadSummary(
  trackCounts: Record<string, number>,
  skippedAssemblies: string[],
  unreadAssemblies: string[] = [],
  unreadIncludes: string[] = [],
) {
  const loaded = Object.entries(trackCounts)
  const loadedStr = loaded.length
    ? `Loaded data from these assemblies: ${loaded
        .map(
          ([name, count]) =>
            `${name} (${count} ${count === 1 ? 'track' : 'tracks'})`,
        )
        .join(', ')}`
    : ''
  const skippedStr = skippedAssemblies.length
    ? `Skipped data from these assemblies: ${skippedAssemblies.join(', ')}`
    : ''
  const unreadStr = unreadAssemblies.length
    ? `Could not read the tracks of these assemblies: ${unreadAssemblies.join(', ')}`
    : ''
  const includesStr = unreadIncludes.length
    ? `Could not read these included files: ${[...new Set(unreadIncludes)].join(', ')}`
    : ''
  return [loadedStr, skippedStr, unreadStr, includesStr]
    .filter(f => !!f)
    .join('. ')
}
