import { sanitizeForFilename, trixFileUris } from '@jbrowse/text-indexing-core'

import { isRecord } from '../../isRecord.ts'

import type { TrixTextSearchAdapter } from '../../base.ts'

// written as v4.3.0 also reads it, so a config indexed here still loads and
// searches on a host pinned to v4: v4's schema expands the `uri` shorthand
// too (into `ixFilePath`, deriving the same `.ixx`), and refuses an entry
// with no `textSearchAdapterId`, an MST identifier there, which v5 ignores
export function createTrixAdapter(
  name: string,
  assemblyNames: string[],
): TrixTextSearchAdapter {
  return {
    type: 'TrixTextSearchAdapter',
    textSearchAdapterId: `${sanitizeForFilename(name)}-index`,
    uri: trixFileUris(name).ix,
    assemblyNames,
  }
}

// an aggregate entry is the index its files are, so a re-index of the same
// assembly finds the entry pointing at them however it was written, `.ix`
// string and `{ uri }` included; an entry with no trix file, a JBrowse 1
// index, is only ever itself. A v4 entry names its `.ix` as `ixFilePath`.
export function indexFileOf(entry: unknown) {
  return isRecord(entry)
    ? (locationFile(entry.ixLocation ?? entry.ixFilePath) ?? entry.uri ?? entry)
    : entry
}

// `indexFileOf` by today's file name, so an entry written when a name kept its
// # and % counts as the index a re-index of the same assembly replaces
export function currentIndexFileOf(entry: unknown) {
  const file = indexFileOf(entry)
  return typeof file === 'string' ? file.replaceAll(/%23|%25|[#%]/g, '~') : file
}

function locationFile(location: unknown) {
  return isRecord(location) ? (location.uri ?? location.localPath) : undefined
}
