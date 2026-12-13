import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { checkAbortSignal } from '@jbrowse/core/util/aborting'
import { version } from '@jbrowse/core/version'
import {
  indexingSource,
  isURL,
  trackIndexingPolicy,
  trixFilePaths,
  writeTrixIndex,
} from '@jbrowse/text-indexing-core'

import type { StatusCallback } from '@jbrowse/core/util'
import type { IndexingPolicy, Track } from '@jbrowse/text-indexing-core'

// What says the file is the one indexed before: a local file's size and mtime,
// a remote one's validators. A remote file without either gets the time, so
// it is read afresh every run.
async function sourceStamp(source: string) {
  if (isURL(source)) {
    const res = await fetch(source, { method: 'HEAD' }).catch(() => undefined)
    const etag = res?.ok ? res.headers.get('etag') : null
    const modified = res?.ok ? res.headers.get('last-modified') : null
    return etag || modified ? [etag, modified] : [Date.now()]
  } else {
    try {
      const { size, mtimeMs } = fs.statSync(
        source.startsWith('file:') ? fileURLToPath(source) : source,
      )
      return [size, mtimeMs]
    } catch {
      return [Date.now()]
    }
  }
}

/**
 * The directory a track's index lives in, named for everything the index is
 * built from: the track, its adapter, the file's stamp, the policy and the
 * JBrowse version that wrote it. Indexing an unchanged file again finds the
 * same directory, and a changed one gets a new directory rather than
 * overwriting one an older session may still point at.
 */
export async function indexDirName(track: Track, policy: IndexingPolicy) {
  const source = indexingSource(track)
  if (source === undefined) {
    throw new Error(`Track ${track.trackId} has no file that can be indexed`)
  }
  const key = JSON.stringify({
    version,
    trackId: track.trackId,
    adapter: track.adapter,
    policy: trackIndexingPolicy(track, policy),
    stamp: await sourceStamp(source),
  })
  return `trix-${createHash('sha256').update(key).digest('hex').slice(0, 16)}`
}

/**
 * Indexes `track` into a directory under `indexRoot`, or finds the one a
 * previous run finished for the same input, and returns its path. A run writes
 * into a scratch directory renamed into place only once complete, so a
 * cancelled or failed run leaves nothing a later one could mistake for an
 * index.
 */
export async function indexTrack({
  track,
  indexRoot,
  policy,
  statusCallback,
  signal,
}: {
  track: Track
  indexRoot: string
  policy: IndexingPolicy
  statusCallback?: StatusCallback
  signal?: AbortSignal
}) {
  checkAbortSignal(signal)
  const name = `${track.trackId}-index`
  const outDir = path.join(indexRoot, await indexDirName(track, policy))
  if (!fs.existsSync(trixFilePaths(outDir, name).meta)) {
    const scratch = `${outDir}.partial-${Date.now()}`
    try {
      statusCallback?.('Indexing files')
      let total = 0
      await writeTrixIndex({
        tracks: [track],
        outDir: scratch,
        name,
        policy,
        assemblyNames: track.assemblyNames,
        checkAbort: () => {
          checkAbortSignal(signal)
        },
        onSort: () => {
          statusCallback?.('Sorting and writing index')
        },
        makeProgress: () => ({
          onStart: bytes => {
            total = bytes
          },
          onUpdate: bytes => {
            statusCallback?.({
              message: 'Indexing files',
              current: bytes,
              total,
            })
          },
        }),
      })
      fs.rmSync(outDir, { recursive: true, force: true })
      fs.renameSync(scratch, outDir)
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true })
    }
  }
  return outDir
}
