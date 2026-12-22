import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'

import { ixIxxStream } from 'ixixx'

import { indexFiles } from './indexFiles.ts'
import { TRIX_DIR, trixFileNames } from './trixPaths.ts'
import { defaultFeatureTypesToExclude, trackIndexingPolicy } from './util.ts'
import { withWordTails } from './wordTails.ts'

import type { TrackIndexProgress } from './indexFiles.ts'
import type { Fetcher, IndexingPolicy, Track } from './util.ts'

// Windows refuses to rename a file or directory while a virus scanner or the
// search indexer still holds what was just written, and lets go moments later
export async function renameWithRetry(from: string, to: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      await fs.promises.rename(from, to)
      return
    } catch (e) {
      const code = e instanceof Error && 'code' in e ? e.code : undefined
      if (attempt >= 5 || (code !== 'EPERM' && code !== 'EBUSY')) {
        throw e
      }
      await new Promise(resolve => setTimeout(resolve, 200 * attempt))
    }
  }
}

/**
 * Index `tracks` into `<outDir>/trix/<name>.ix`, `.ixx` and `_meta.json`.
 *
 * `onSort` fires once every file has been read, when the sort that writes the
 * index begins — minutes on a large index, with no byte count to report.
 *
 * The three are written to a scratch directory beside the final ones and
 * renamed over them once all are complete, so a run that fails before then
 * leaves the index already there as it was.
 */
export async function writeTrixIndex({
  tracks,
  outDir,
  name,
  policy,
  assemblyNames,
  prefixSize,
  makeProgress,
  checkAbort,
  onSort,
  fetcherFor,
}: {
  tracks: Track[]
  outDir: string
  name: string
  policy: IndexingPolicy
  assemblyNames?: string[]
  prefixSize?: number
  makeProgress?: (trackId: string) => TrackIndexProgress
  checkAbort?: () => void
  onSort?: () => void
  fetcherFor?: (track: Track) => Fetcher | undefined
}) {
  const trixDir = path.join(outDir, TRIX_DIR)
  fs.mkdirSync(trixDir, { recursive: true })
  const names = trixFileNames(name)
  const scratch = fs.mkdtempSync(path.join(trixDir, '.partial-'))
  const removeScratch = () => {
    fs.rmSync(scratch, { recursive: true, force: true })
  }
  // for a process.exit partway, which skips the finally
  process.once('exit', removeScratch)
  const records = Readable.from(
    withWordTails(
      indexFiles({
        tracks,
        policy,
        outDir,
        makeProgress,
        checkAbort,
        fetcherFor,
      }),
    ),
  )
  if (onSort) {
    records.on('end', onSort)
  }
  try {
    await ixIxxStream(
      records,
      path.join(scratch, names.ix),
      path.join(scratch, names.ixx),
      prefixSize,
    )
    checkAbort?.()
    fs.writeFileSync(
      path.join(scratch, names.meta),
      JSON.stringify(
        {
          dateCreated: new Date().toISOString(),
          tracks: tracks.map(track => {
            const { attributes, exclude, include } = trackIndexingPolicy(
              track,
              policy,
            )
            return {
              trackId: track.trackId,
              attributesIndexed: attributes,
              excludedTypes: exclude,
              excludedChildTypes:
                exclude === undefined
                  ? defaultFeatureTypesToExclude
                  : undefined,
              includedTypes: include,
              adapterConf: track.adapter,
            }
          }),
          assemblyNames,
        },
        null,
        2,
      ),
    )
    for (const file of [names.ix, names.ixx, names.meta]) {
      await renameWithRetry(path.join(scratch, file), path.join(trixDir, file))
    }
  } finally {
    process.off('exit', removeScratch)
    removeScratch()
  }
}
