import { fetchJson, isObject } from '@jbrowse/core/util'

// A session saves the address of every file it reads, so a host that closes
// leaves each saved session behind, on installs that may never update. This list
// is read instead of shipped so that one upload reaches them (ADR-308).
//
// Every v5 install asks for this url and reads this shape:
//   { "moved": [{ "from": "https://old/", "to": "https://new/" }] }
export const MOVED_FILES_URL = 'https://jbrowse.org/demos/moved-files.json'

const LAST_READ_KEY = 'desktop-movedFiles'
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

function parseMovedFiles(list: unknown) {
  const moved = isObject(list) ? list.moved : undefined
  if (!Array.isArray(moved)) {
    throw new Error('not a list of moved files')
  }
  return moved.filter(isMovedFile)
}

function lastRead() {
  try {
    return parseMovedFiles(
      JSON.parse(localStorage.getItem(LAST_READ_KEY) ?? '{"moved":[]}'),
    )
  } catch {
    return []
  }
}

/**
 * The published list, or the copy last read when it cannot be had. Offline is an
 * ordinary way to use Desktop, so that is not reported.
 */
export async function readMovedFiles() {
  try {
    const moved = parseMovedFiles(
      await fetchJson(MOVED_FILES_URL, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }),
    )
    localStorage.setItem(LAST_READ_KEY, JSON.stringify({ moved }))
    return moved
  } catch {
    return lastRead()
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
  return longest && longest.to + address.slice(longest.from.length)
}

function resolvedUri(uri: string, baseUri: unknown) {
  return typeof baseUri === 'string' &&
    !URL.canParse(uri) &&
    URL.canParse(uri, baseUri)
    ? new URL(uri, baseUri).href
    : uri
}

/**
 * A session or config with each moved file read from its new address. A file
 * behind a login keeps its address: following it would send the login to another
 * host.
 */
export function followMovedFiles<T>(node: T, moved: MovedFile[]): T {
  if (moved.length === 0) {
    return node
  }
  if (Array.isArray(node)) {
    return node.map(item => followMovedFiles(item as unknown, moved)) as T
  }
  if (!isObject(node) || node.internetAccountId) {
    return node
  }
  return Object.fromEntries(
    Object.entries(node).map(([key, value]) => {
      if (key === 'uri' && typeof value === 'string') {
        const address = newAddress(resolvedUri(value, node.baseUri), moved)
        return [key, address ?? value]
      }
      if (key === 'bigWigs' && Array.isArray(value)) {
        return [
          key,
          value.map((file: unknown) =>
            typeof file === 'string'
              ? (newAddress(resolvedUri(file, node.baseUri), moved) ?? file)
              : followMovedFiles(file, moved),
          ),
        ]
      }
      return [key, followMovedFiles(value, moved)]
    }),
  ) as T
}
