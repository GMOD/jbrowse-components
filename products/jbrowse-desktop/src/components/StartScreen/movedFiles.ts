import { fetchJson, isObject } from '@jbrowse/core/util'

import type { JBrowseConfigInput } from './types.ts'

// A session saves the address of every file it reads, so a host that closes
// leaves each saved session behind, on installs that may never update. This list
// is read instead of shipped so that one upload reaches them (ADR-308).
//
// Every v5 install asks for this url and reads this shape:
//   { "moved": [{ "from": "https://old/", "to": "https://new/" }] }
export const MOVED_FILES_URL = 'https://jbrowse.org/demos/moved-files.json'

const TIMEOUT_MS = 3000

/**
 * One move. `from` is the start of an address, so it names a host, a folder or
 * one file, and a file's index beside it moves too.
 */
export interface MovedFile {
  from: string
  to: string
}

function isMovedFile(entry: unknown): entry is MovedFile {
  return (
    isObject(entry) &&
    typeof entry.from === 'string' &&
    /^https?:\/\/[^/]+\//.test(entry.from) &&
    typeof entry.to === 'string' &&
    entry.to.startsWith('https://')
  )
}

/**
 * The published list, or nothing when it cannot be had. Offline is an ordinary
 * way to use Desktop, so that is not reported.
 */
export async function readMovedFiles() {
  try {
    const { moved } = await fetchJson<{ moved: unknown[] }>(MOVED_FILES_URL, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    return moved.filter(isMovedFile)
  } catch {
    return []
  }
}

let movedFiles: Promise<MovedFile[]> | undefined

/** {@link readMovedFiles}, once per launch of the app. */
export function getMovedFiles() {
  movedFiles ??= readMovedFiles()
  return movedFiles
}

function newAddress(address: string, moved: MovedFile[]) {
  let longest: MovedFile | undefined
  for (const move of moved) {
    if (
      address.startsWith(move.from) &&
      move.from.length > (longest?.from.length ?? 0)
    ) {
      longest = move
    }
  }
  if (longest) {
    const { from, to } = longest
    // a session saves the new address, and `x` to `x.txt` would match it again
    const alreadyMoved = to.startsWith(from) && address.startsWith(to)
    return alreadyMoved ? undefined : to + address.slice(from.length)
  }
  return undefined
}

function resolvedUri(uri: string, baseUri: unknown) {
  return typeof baseUri === 'string' &&
    !URL.canParse(uri) &&
    URL.canParse(uri, baseUri)
    ? new URL(uri, baseUri).href
    : uri
}

// `metadata` holds links a person opens, and a config that moved alone would
// take the files named relative to it along in `baseUri`
const NOT_FILES = new Set(['metadata', 'baseUri'])

function moveFiles(node: unknown, moved: MovedFile[]): unknown {
  if (typeof node === 'string') {
    return newAddress(node, moved) ?? node
  }
  if (Array.isArray(node)) {
    return node.map(item => moveFiles(item, moved))
  }
  if (isObject(node)) {
    return Object.fromEntries(
      Object.entries(node).map(([key, value]) => [
        key,
        NOT_FILES.has(key)
          ? value
          : key === 'uri' && typeof value === 'string'
            ? (newAddress(resolvedUri(value, node.baseUri), moved) ?? value)
            : moveFiles(value, moved),
      ]),
    )
  }
  return node
}

// Plugins, logins and the share server are not here: the list may move data,
// never code or where someone signs in
const HOLDS_FILES = new Set([
  'assemblies',
  'tracks',
  'connections',
  'aggregateTextSearchAdapters',
  'defaultSession',
])

/** A session or config with each moved file read from its new address. */
export function followMovedFiles(
  snapshot: JBrowseConfigInput,
  moved: MovedFile[],
): JBrowseConfigInput {
  return moved.length
    ? Object.fromEntries(
        Object.entries(snapshot).map(([key, value]) => [
          key,
          HOLDS_FILES.has(key) ? moveFiles(value, moved) : value,
        ]),
      )
    : snapshot
}
