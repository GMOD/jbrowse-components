import { BlobFile, LocalFile } from 'generic-filehandle2'

import { isElectron, isNode } from '../environment.ts'
import {
  fileForHandleLocation,
  fileHandleBlobId,
  unreadLocalFileMessage,
} from '../fileHandleFiles.ts'
import { isObject } from '../objectUtils.ts'
import { getBlob } from '../tracks.ts'
import {
  AuthNeededError,
  isLocalPathLocation,
  isRootModelWithInternetAccounts,
  isUriLocation,
} from '../types/index.ts'
import { uriToLocalPath } from '../uriToLocalPath.ts'
import { LocalFileWithRangeCache } from './LocalFileWithRangeCache.ts'
import {
  CachedFilehandle,
  RemoteFileWithRangeCache,
} from './RemoteFileWithRangeCache.ts'

import type PluginManager from '../../PluginManager.ts'
import type { BaseInternetAccountModel } from '../../pluggableElementTypes/models/index.ts'
import type {
  BlobLocation,
  FileHandleLocation,
  FileLocation,
  LocalPathLocation,
  UriLocation,
} from '../types/data.ts'
import type { Fetcher, GenericFilehandle } from 'generic-filehandle2'

function hasLocalPathKey(
  location: FileLocation,
): location is LocalPathLocation {
  return 'localPath' in location
}

function hasBlobIdKey(location: FileLocation): location is BlobLocation {
  return 'blobId' in location
}

function hasHandleIdKey(
  location: FileLocation,
): location is FileHandleLocation {
  return 'handleId' in location
}

/** if a UriLocation has a baseUri, resolves its uri with respect to that base */
export function resolveUriLocation(location: UriLocation) {
  return location.baseUri
    ? { ...location, uri: new URL(location.uri, location.baseUri).href }
    : location
}

/**
 * The path on this machine a location reads, or undefined for one that names a
 * server: the test openLocation makes before it opens either.
 */
export function locationLocalPath(location: unknown) {
  return isLocalPathLocation(location)
    ? location.localPath
    : isUriLocation(location)
      ? uriToLocalPath(resolveUriLocation(location).uri)
      : undefined
}

// A location that throws here throws in openLocation too, and reads nothing
function localPathRead(location: unknown) {
  try {
    return locationLocalPath(location)
  } catch {
    return undefined
  }
}

// strings nothing opens: text, types, and a base, which the file beside it is
// resolved against
const NOT_FILE_KEYS = new Set([
  'name',
  'description',
  'type',
  'locationType',
  'baseUri',
])

// free-form members of a track, an assembly's sequence or an adapter
const FREE_FORM_KEYS = new Set(['metadata', 'features', 'category'])

// A track or an adapter is a whole value, in a list, or under one of these keys.
// The keys of any other object may be a config's own, as in `vcfGzLocationMap`
// by sequence name and `trackConfigDeltas` by track, so `metadata` there can
// hold a file
function takesFreeForm(key: string | undefined) {
  return key === undefined || key === 'sequence' || /adapter$/i.test(key)
}

/**
 * The first path on this machine that anything inside `value` names, other than
 * its text and metadata. A file written as a bare string resolves against the
 * `baseUri` beside it, and a string with none counts only when it is a URL by
 * itself, since any text can start with a slash: run `addRelativeUris` first.
 * `key` is the one `value` sits under.
 */
export function localPathIn(
  value: unknown,
  baseUri?: unknown,
  key?: string,
): string | undefined {
  if (typeof value === 'string') {
    return baseUri !== undefined || URL.canParse(value)
      ? localPathRead({ uri: value, baseUri })
      : undefined
  }
  if (Array.isArray(value)) {
    return value
      .map(item => localPathIn(item, baseUri))
      .find(path => path !== undefined)
  }
  if (!isObject(value)) {
    return undefined
  }
  const freeForm = takesFreeForm(key)
  return (
    localPathRead(value) ??
    Object.entries(value)
      .filter(
        ([k, member]) =>
          !(typeof member === 'string' && NOT_FILE_KEYS.has(k)) &&
          !(freeForm && FREE_FORM_KEYS.has(k)),
      )
      .map(([k, member]) => localPathIn(member, value.baseUri, k))
      .find(path => path !== undefined)
  )
}

/**
 * Why `value`, read from `source`, is not used, or undefined when it is. What a
 * config on the web names must be on the web too, while one opened from this
 * machine may name its files. A browser page reads no path on this machine, and
 * `/data/x.bam` is its own server's.
 */
export function localFileRefusal(value: unknown, source: FileLocation) {
  const path =
    (isNode || isElectron) && locationLocalPath(source) === undefined
      ? localPathIn(value)
      : undefined
  return path === undefined
    ? undefined
    : `It names a file on this computer (${path}), and a config on the web can only name files served over http or https`
}

export function openLocation(
  location: FileLocation,
  pluginManager?: PluginManager,
): GenericFilehandle {
  if (hasLocalPathKey(location)) {
    if (!location.localPath) {
      throw new Error('No local path provided')
    }

    if (isNode || isElectron) {
      // Same range cache the remote path has always had. A local read is not
      // free — desktop re-read every byte of every pan — and the layer above
      // does not care where the bytes came from.
      return new LocalFileWithRangeCache(location.localPath)
    } else {
      throw new Error("can't use local files in the browser")
    }
  }
  if (hasBlobIdKey(location)) {
    // special case where blob is not directly stored on the model, use a getter
    const blob = getBlob(location.blobId)
    if (!blob) {
      throw new Error(unreadLocalFileMessage(location.name))
    }
    // keyed on the blobId rather than anything derived from the Blob: two
    // handles for the same session-stored blob should share chunks, and two
    // unrelated blobs must not
    return new CachedFilehandle(new BlobFile(blob), `blob://${location.blobId}`)
  }
  if (hasHandleIdKey(location)) {
    return new CachedFilehandle(
      new BlobFile(fileForHandleLocation(location)),
      `blob://${fileHandleBlobId(location.handleId)}`,
    )
  }
  if (isUriLocation(location)) {
    // Check for empty string
    if (!location.uri) {
      throw new Error('No URI provided')
    }

    // Resolve any relative URLs to absolute URLs. Before *choosing* the account
    // and not only before opening: an account is matched on the location's host
    // or URL prefix, which a uri relative to a baseUri does not carry yet — so
    // a config that names its files relative to itself found no account at all
    // and read every one of them unauthenticated.
    const absoluteLocation = resolveUriLocation(location)

    // A file: URI or a bare absolute path names a file on this machine. A
    // config.json opened from disk resolves `uri: 'reads.bam'` against its own
    // directory to file:///dir/reads.bam, and a session built over MCP writes
    // `uri: '/dir/reads.bam'` with no baseUri at all; fetched, either is a 404.
    const localPath = uriToLocalPath(absoluteLocation.uri)
    if (localPath !== undefined && (isNode || isElectron)) {
      return openLocation({ localPath, locationType: 'LocalPathLocation' })
    }

    // If there is a plugin manager, we can try internet accounts
    if (pluginManager) {
      const internetAccount = getInternetAccount(
        absoluteLocation,
        pluginManager,
      )
      // If an internetAccount was found, use it to open the location
      if (internetAccount) {
        return internetAccount.openLocation(absoluteLocation)
      }
    }
    // Otherwise fall back on usual open
    return new RemoteFileWithRangeCache(absoluteLocation.uri, {
      fetch: checkAuthNeededFetch,
    })
  }
  throw new Error('invalid fileLocation')
}

/**
 * Whether a file is at `location`, asked without reading any of it. A URL gets a
 * HEAD: a one-byte range stays in Chrome's cache, and from a server that
 * compresses the file the next whole read ends at that byte with no error.
 */
export async function locationExists(
  location: FileLocation,
  pluginManager?: PluginManager,
) {
  const localPath = locationLocalPath(location)
  const found =
    localPath !== undefined && (isNode || isElectron)
      ? // eslint-disable-next-line no-restricted-syntax -- a file on disk
        new LocalFile(localPath).stat().then(() => true)
      : isUriLocation(location)
        ? getFetcher(location, pluginManager)(
            resolveUriLocation(location).uri,
            { method: 'HEAD', cache: 'no-store' },
          ).then(response => response.ok)
        : Promise.resolve(false)
  return found.catch(() => false)
}

/**
 * Open a tabix-style index (TBI or CSI) and return it under the correct
 * filehandle key for `new TabixIndexedFile(...)`. Centralizes the CSI-vs-TBI
 * branch so callers can't mismatch the two — e.g. writing `=== 'CSI'` on both
 * the csi and tbi lines, which silently yields no index at all.
 */
export function openTabixIndexFilehandle(
  location: FileLocation,
  indexType: string | undefined,
  pluginManager?: PluginManager,
) {
  const filehandle = openLocation(location, pluginManager)
  return indexType === 'CSI'
    ? { csiFilehandle: filehandle }
    : { tbiFilehandle: filehandle }
}

/**
 * A fetch that presents `location`'s credentials — and only for urls that
 * credential covers.
 *
 * An account's own fetcher signs whatever url it is handed: the location it was
 * built from decides which token to mint, not where the token may go. That is
 * fine for a caller holding one url, which is what `openLocation` is, and wrong
 * for one that fetches urls a *server* names. Htsget is the second kind — a
 * ticket request answers with data-block urls that can point anywhere — and it
 * had no way to ask whether a given url was still in scope.
 *
 * So ask here. Every url other than the one the fetcher was requested for goes
 * back through the account's `handlesLocation`, which is the same
 * `uriMatchesDomains` test that chose the account in the first place. Both
 * directions matter: `domains` entries scope to a path as well as a host
 * (`data.mylab.org/private`), and one account can span several hosts. An
 * origin comparison is wrong for both.
 *
 * Anything out of scope gets a plain fetch rather than `checkAuthNeededFetch`:
 * a 401 from a url the config never named should not raise a credential prompt
 * for a host the server picked.
 */
export function getFetcher(
  location: FileLocation,
  pluginManager?: PluginManager,
): Fetcher {
  if (!isUriLocation(location)) {
    throw new Error(`Not a valid UriLocation: ${JSON.stringify(location)}`)
  }
  if (pluginManager) {
    // resolved for the same reason openLocation resolves before matching
    const absoluteLocation = resolveUriLocation(location)
    const internetAccount = getInternetAccount(absoluteLocation, pluginManager)
    if (internetAccount) {
      const authorized = internetAccount.getFetcher(absoluteLocation)
      return (input, init) => {
        const url = typeof input === 'string' ? input : input.url
        // The requested url passes on identity, so a location matched by
        // something other than `domains` — the same-app-origin exception a
        // relative uri needs — still authenticates the file it was resolved for
        return url === absoluteLocation.uri ||
          internetAccount.handlesLocation({
            uri: url,
            locationType: 'UriLocation',
          })
          ? authorized(input, init)
          : fetch(input, init)
      }
    }
  }
  return checkAuthNeededFetch
}

function getInternetAccount(
  location: UriLocation,
  pluginManager: PluginManager,
): BaseInternetAccountModel | undefined {
  const { rootModel } = pluginManager
  // If there is an appRootModel, use it to find the internetAccount
  if (rootModel && isRootModelWithInternetAccounts(rootModel)) {
    return rootModel.findAppropriateInternetAccount(location)
  }
  // If there is no appRootModel, but there is pre-auth, create a temporary
  // internetAccount. This is typical in a worker.
  if (location.internetAccountPreAuthorization) {
    if (!location.internetAccountPreAuthorization.authInfo.token) {
      throw new Error(
        'Failed to obtain token from internet account. Try reloading the page',
      )
    }
    return pluginManager
      .getInternetAccountType(
        location.internetAccountPreAuthorization.internetAccountType,
      )
      .stateModel.create({
        type: location.internetAccountPreAuthorization.internetAccountType,
        configuration:
          location.internetAccountPreAuthorization.authInfo.configuration,
      })
  }
  return undefined
}

// This fetch throws a special error if the response is "401" and includes a
// "WWW-Authenticate: Basic" header. This is so downstream code can retry if
// needed with HTTP Basic authentication included
async function checkAuthNeededFetch(url: RequestInfo, opts?: RequestInit) {
  const response = await fetch(url, opts)
  if (
    response.status === 401 &&
    response.headers.get('WWW-Authenticate')?.includes('Basic')
  ) {
    throw new AuthNeededError(
      'Accessing HTTPBasic resource without authentication',
      url.toString(),
    )
  }
  return response
}

export {
  CachedFilehandle,
  RemoteFileWithRangeCache,
} from './RemoteFileWithRangeCache.ts'
