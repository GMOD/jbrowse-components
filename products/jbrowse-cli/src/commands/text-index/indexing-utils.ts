import {
  guessAdapterFromFileName,
  writeTrixIndex,
} from '@jbrowse/text-indexing-core'
import { Presets, SingleBar } from 'cli-progress'

import type { IndexingPolicy, Track } from '@jbrowse/text-indexing-core'

function bar(format: string) {
  return new SingleBar({ format, etaBuffer: 2000 }, Presets.shades_classic)
}

export async function indexDriver({
  trackConfigs,
  policy,
  outLocation,
  name,
  quiet,
  assemblyNames,
  prefixSize,
}: {
  trackConfigs: Track[]
  policy: IndexingPolicy
  outLocation: string
  name: string
  quiet: boolean
  assemblyNames: string[]
  prefixSize?: number
}): Promise<void> {
  let sortBar: SingleBar | undefined
  // a signal's default ends the process without the 'exit' event that
  // writeTrixIndex removes its unfinished files on
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const
  const exitOnSignal = (_: NodeJS.Signals, code: number) => {
    process.exit(128 + code)
  }
  for (const signal of signals) {
    process.once(signal, exitOnSignal)
  }
  try {
    await writeTrixIndex({
      tracks: trackConfigs,
      outDir: outLocation,
      name,
      policy,
      assemblyNames,
      prefixSize,
      onSort: quiet
        ? undefined
        : () => {
            sortBar = bar('{bar} Sorting and writing index...')
            sortBar.start(1, 0)
          },
      makeProgress: trackId => {
        const progressBar = quiet
          ? undefined
          : bar(
              // eslint-disable-next-line unicorn/no-incorrect-template-string-interpolation -- {bar}/{percentage}/{eta} are cli-progress format tokens, not JS interpolation
              `{bar} ${trackId} {percentage}% | ETA: {eta}s`,
            )
        return {
          onStart: totalBytes => {
            progressBar?.start(totalBytes, 0)
          },
          onUpdate: receivedBytes => {
            progressBar?.update(receivedBytes)
          },
          onDone: records => {
            progressBar?.stop()
            if (records === 0) {
              console.warn(
                `Warning: found nothing to index in track ${trackId}. Check that its file holds features with the attributes and types being indexed.`,
              )
            }
          },
        }
      },
    })
  } catch (error) {
    throw new Error(
      `Failed to index ${name}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    )
  } finally {
    for (const signal of signals) {
      process.off(signal, exitOnSignal)
    }
  }
  sortBar?.update(1)
  sortBar?.stop()
}

export function prepareFileTrackConfigs(
  files: string[],
  fileIds?: string[],
): Track[] {
  return files.map((file, i) => {
    const config = guessAdapterFromFileName(file)
    if (fileIds?.[i]) {
      config.trackId = fileIds[i]!
    }
    return config
  })
}
