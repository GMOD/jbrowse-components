import { trixFileUris } from '@jbrowse/text-indexing-core'

import { isRecord } from '../../utils.ts'

import type { TrixTextSearchAdapter } from '../../base.ts'

export function createTrixAdapter(
  name: string,
  assemblyNames: string[],
): TrixTextSearchAdapter {
  const uris = trixFileUris(name)
  return {
    type: 'TrixTextSearchAdapter',
    ixLocation: {
      uri: uris.ix,
      locationType: 'UriLocation',
    },
    ixxLocation: {
      uri: uris.ixx,
      locationType: 'UriLocation',
    },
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

function locationFile(location: unknown) {
  return isRecord(location) ? (location.uri ?? location.localPath) : undefined
}
