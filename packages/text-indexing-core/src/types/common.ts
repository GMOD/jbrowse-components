import { Buffer } from 'node:buffer'
import fs from 'node:fs'
import path from 'node:path'
import { Readable, pipeline } from 'node:stream'
import { StringDecoder } from 'node:string_decoder'
import { fileURLToPath } from 'node:url'
import { createGunzip } from 'node:zlib'

import { fileNameOf, matchFormat } from '@jbrowse/add-track-core'

import { indexableAdapters } from '../util.ts'

import type { Fetcher, LocalPathLocation, Track, UriLocation } from '../util.ts'

export function isURL(fileName: string) {
  try {
    const url = new URL(fileName)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function convertFileUrlToPath(fileUrl: string): string | undefined {
  try {
    const url = new URL(fileUrl)
    if (url.protocol === 'file:') {
      return fileURLToPath(url)
    }
  } catch {
    // not a valid URL
  }
  return undefined
}

// Turn a WHATWG ReadableStream into a node Readable by driving its reader.
//
// DO NOT replace this with `Readable.fromWeb(body)`. It looks equivalent and
// passes tests (undici's fetch body IS a node:stream/web stream), but the
// desktop indexing worker runs on Chromium's global fetch, whose body is a DOM
// ReadableStream from a different realm. `Readable.fromWeb`'s internal
// `instanceof` check rejects it with the baffling "must be an instance of
// ReadableStream. Received an instance of ReadableStream", and remote (URL)
// track indexing breaks. `getReader()` is standard on every WHATWG stream
// regardless of realm, so this works everywhere. See common.test.ts
// "foreign realm" regression test.
function webStreamToNodeReadable(
  reader: ReadableStreamDefaultReader<Uint8Array>,
): Readable {
  return new Readable({
    read() {
      reader
        .read()
        .then(({ done, value }) => {
          this.push(done ? null : Buffer.from(value))
        })
        .catch((e: unknown) => {
          this.destroy(e as Error)
        })
    },
    // Cancel the source when the Readable is destroyed early (e.g. an aborted
    // index) so the underlying fetch connection is released rather than left
    // hanging — the cleanup Readable.fromWeb would do for us if it accepted
    // this stream.
    destroy(error: Error | null, callback: (error?: Error | null) => void) {
      reader
        .cancel(error ?? undefined)
        .then(() => {
          callback(error)
        })
        .catch(() => {
          callback(error)
        })
    },
  })
}

async function openSource(file: string, outDir: string, fetcher: Fetcher) {
  if (isURL(file)) {
    const res = await fetcher(file)
    if (!res.ok) {
      throw new Error(
        `Failed to fetch ${file} status ${res.status} ${await res.text()}`,
      )
    }
    const body = res.body
    if (!body) {
      throw new Error(`Failed to fetch ${file}: no response body`)
    }
    return {
      totalBytes: +(res.headers.get('Content-Length') || 0),
      // node-fetch gives a node Readable directly; global fetch gives a web
      // ReadableStream we adapt (see webStreamToNodeReadable — do not swap in
      // Readable.fromWeb here).
      source:
        body instanceof Readable
          ? body
          : webStreamToNodeReadable(body.getReader()),
    }
  } else {
    const filename = path.resolve(outDir, convertFileUrlToPath(file) ?? file)
    return {
      totalBytes: fs.statSync(filename).size,
      source: fs.createReadStream(filename),
    }
  }
}

/**
 * The bytes of `source`, gunzipped if they are gzipped, which their first two
 * say: a download URL often names no `.gz`, and fetch hands over the plain
 * bytes of a `.gz` sent with `Content-Encoding: gzip`. `source` is destroyed
 * once the reader finishes, stops early or fails.
 */
export async function* gunzipped(source: Readable): AsyncGenerator<Buffer> {
  try {
    const chunks: AsyncIterableIterator<Buffer> = source[Symbol.asyncIterator]()
    let head = Buffer.alloc(0)
    let ended = false
    while (head.length < 2 && !ended) {
      const next = await chunks.next()
      if (next.done) {
        ended = true
      } else {
        head = Buffer.concat([head, next.value])
      }
    }
    const whole = (async function* () {
      yield head
      yield* chunks
    })()
    yield* head[0] === 0x1f && head[1] === 0x8b
      ? // the callback form hands a read error to the gunzip stream, whose
        // reader throws it
        pipeline(whole, createGunzip(), () => {})
      : whole
  } finally {
    source.destroy()
  }
}

const withoutCarriageReturn = (line: string) =>
  line.endsWith('\r') ? line.slice(0, -1) : line

interface FileSource {
  file: string
  /** the directory a relative path starts from; the working directory if absent */
  outDir?: string
  onStart?: (totalBytes: number) => void
  onUpdate?: (receivedBytes: number) => void
  checkAbort?: () => void
  fetcher?: Fetcher
}

/**
 * The lines of a local or remote file, gzipped or not, closed when the caller
 * stops reading. `checkAbort` runs on each chunk, and progress counts the bytes
 * read from `file`, before any gunzipping.
 */
export async function* readLines(source: FileSource) {
  const decoder = new StringDecoder('utf8')
  let pending = ''
  for await (const chunk of readChunks(source)) {
    const text = decoder.write(chunk)
    // a line spanning many chunks is only split once it ends
    if (text.includes('\n')) {
      const lines = (pending + text).split('\n')
      pending = lines.pop()!
      for (const line of lines) {
        yield withoutCarriageReturn(line)
      }
    } else {
      pending += text
    }
  }
  pending += decoder.end()
  if (pending) {
    yield withoutCarriageReturn(pending)
  }
}

/** The bytes `readLines` splits, in chunks, for a file decoded whole. */
export async function* readChunks({
  file,
  outDir = '',
  onStart,
  onUpdate,
  checkAbort,
  fetcher = fetch,
}: FileSource) {
  const { source, totalBytes } = await openSource(file, outDir, fetcher)
  onStart?.(totalBytes)
  let receivedBytes = 0
  source.on('data', (chunk: Buffer) => {
    receivedBytes += chunk.length
    onUpdate?.(receivedBytes)
  })

  for await (const chunk of gunzipped(source)) {
    checkAbort?.()
    yield chunk
  }
}

// a signed URL's query string would otherwise hide its file name
function pathOf(location: string) {
  return isURL(location) ? new URL(location).pathname : location
}

export function parseAttributes(
  infoString: string,
  decodeFunc: (s: string) => string,
) {
  const result: Record<string, string | undefined> = {}
  for (const field of infoString.split(';')) {
    const trimmed = field.trim()
    if (trimmed) {
      const eqIdx = trimmed.indexOf('=')
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim()
        const val = trimmed.slice(eqIdx + 1)
        result[key] = val
          .split(',')
          .map(v => decodeFunc(v).trim())
          .join(' ')
      }
    }
  }
  return result
}

export function makeLocation(
  location: string,
  protocol: string,
): UriLocation | LocalPathLocation {
  if (protocol === 'uri') {
    return { uri: location, locationType: 'UriLocation' }
  }
  if (protocol === 'localPath') {
    return {
      localPath: path.resolve(location),
      locationType: 'LocalPathLocation',
    }
  }
  throw new Error(`invalid protocol ${protocol}`)
}

// The format table's adapter for the file, where the indexer reads that
// adapter. A bgzipped GTF gets GtfTabixAdapter, as it does from add-track; the
// throwaway track `text-index --file` makes is streamed start to finish, and
// its .tbi is never opened.
export function guessAdapterFromFileName(filePath: string): Track {
  const filePathname = pathOf(filePath)
  const spec = matchFormat(fileNameOf(filePathname))?.spec
  const type = spec && spec.kind !== 'unsupported' ? spec.adapterType : ''
  const indexable = indexableAdapters[type]
  if (indexable) {
    const name = path.basename(filePathname)
    const protocol = isURL(filePath) ? 'uri' : 'localPath'
    return {
      trackId: name,
      name,
      assemblyNames: [],
      adapter: {
        type,
        [indexable.locationKey]: makeLocation(filePath, protocol),
      },
    }
  } else {
    throw new Error(
      `Unsupported file type ${filePath}: only GFF3, GTF, VCF and GenBank files can be text-indexed`,
    )
  }
}
