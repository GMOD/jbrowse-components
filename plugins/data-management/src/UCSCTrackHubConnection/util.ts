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
  const text = await openLocation(trackDbLoc, pluginManager).readFile('utf8')
  const { parsed, unreadIncludes } = await parseWithIncludes(
    text,
    trackDbLoc,
    pluginManager,
    expanded => new TrackDbFile(expanded),
  )
  return { trackDb: parsed, unreadIncludes }
}

export interface UnreadInclude {
  path: string
  error: unknown
}

interface ExpandedLine {
  line: string
  // set on an include line that was read
  include?: { path: string; text: string }
  unreadIncludes: UnreadInclude[]
}

function joinLines(
  lines: ExpandedLine[],
  isKept: (line: ExpandedLine) => boolean = () => true,
) {
  return lines
    .map(l => (l.include && isKept(l) ? l.include.text : l.line))
    .join('\n')
}

/**
 * Parses a hub file with its includes expanded. When the whole does not parse,
 * the includes are added one at a time to the text without them, and those that
 * stop it parsing are left out and reported with the unread ones. Throws only
 * when the text does not parse without its includes.
 */
export async function parseWithIncludes<T>(
  text: string,
  loc: HubLocation,
  pluginManager: PluginManager,
  parse: (text: string) => T,
): Promise<{ parsed: T; unreadIncludes: UnreadInclude[] }> {
  const url = hubBaseUrl(loc)
  const lines = await expandLines(text, url, pluginManager, new Set([url]))
  const unreadIncludes = lines.flatMap(l => l.unreadIncludes)
  try {
    return { parsed: parse(joinLines(lines)), unreadIncludes }
  } catch {
    const kept = new Set<ExpandedLine>()
    let parsed = parse(joinLines(lines, l => kept.has(l)))
    for (const line of lines) {
      if (line.include) {
        kept.add(line)
        try {
          parsed = parse(joinLines(lines, l => kept.has(l)))
        } catch (error) {
          kept.delete(line)
          unreadIncludes.push({ path: line.include.path, error })
        }
      }
    }
    return { parsed, unreadIncludes }
  }
}

/**
 * A trackDb's lines, each `include` with the text of the file it names, as
 * UCSC's trackDbFromOpenRa reads them: the path is relative to the file holding
 * the line, and a line inside a track stanza is not an include. The included
 * tracks' own files stay relative to the trackDb the genome names. A file is
 * read once however many lines name it, which also ends a cycle. `subTrack`, the
 * older word for `parent` that T2T-CHM13's GenArk hub uses, reads as `parent`.
 */
async function expandLines(
  text: string,
  fileUrl: string,
  pluginManager: PluginManager,
  seen: Set<string>,
): Promise<ExpandedLine[]> {
  let inTrack = false
  return Promise.all(
    text.split(/\r?\n/).map(async line => {
      inTrack = line.trim() !== '' && (inTrack || /^\s*track\s/.test(line))
      const path = inTrack
        ? undefined
        : /^\s*include\s+(["']?)(.+?)\1(?:\s|$)/.exec(line)?.[2]
      return path === undefined
        ? {
            line: line.replace(/^(\s*)subTrack(?=\s)/, '$1parent'),
            unreadIncludes: [],
          }
        : {
            line,
            ...(await readInclude(path, fileUrl, pluginManager, seen)),
          }
    }),
  )
}

// throws on a file that holds something other than tracks, such as a server's
// "not found" page: among a trackDb's own tracks it would only read as bad ones
function checkHoldsTracks(text: string) {
  return new TrackDbFile(text, { skipValidation: true })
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
      return { unreadIncludes: [] }
    }
    seen.add(url)
    const lines = await expandLines(
      await openLocation(loc, pluginManager).readFile('utf8'),
      url,
      pluginManager,
      seen,
    )
    const text = joinLines(lines)
    checkHoldsTracks(text)
    return {
      include: { path, text: `\n${text}\n` },
      unreadIncludes: lines.flatMap(l => l.unreadIncludes),
    }
  } catch (error) {
    return { unreadIncludes: [{ path, error }] }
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

// a hub's html/htmlPath with the `.html` UCSC lets it leave off a relative path,
// as GenArk's do, whose names hold other dots
export function htmlPage(path: string) {
  // eslint-disable-next-line no-restricted-syntax -- a description page
  return URL.canParse(path) || /\.html?$/i.test(path) ? path : `${path}.html`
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
// and none could be added, which had a trackDb that could not be read, which
// included files could not be read, and what was wrong with the tracks left out
export function formatHubLoadSummary(
  trackCounts: Record<string, number>,
  skippedAssemblies: string[],
  unreadAssemblies: string[] = [],
  unreadIncludes: string[] = [],
  trackErrors: Error[] = [],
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
  const [firstError] = trackErrors
  const tracksStr = firstError
    ? `Left out ${trackErrors.length} ${
        trackErrors.length === 1 ? 'track' : 'tracks, the first'
      } because: ${firstError.message}`
    : ''
  return [loadedStr, skippedStr, unreadStr, includesStr, tracksStr]
    .filter(f => !!f)
    .join('. ')
}
