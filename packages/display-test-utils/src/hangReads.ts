import { makeAbortError } from '@jbrowse/core/util/aborting'
import { openLocation } from '@jbrowse/core/util/io'

type Filehandle = ReturnType<typeof openLocation>

/**
 * Hang every whole read of a local file whose source ends in `suffix` until its signal
 * aborts, and collect those signals; other files read through. Restore with
 * `jest.restoreAllMocks()`.
 */
export function hangReadsOf(suffix: string) {
  const signals: (AbortSignal | undefined)[] = []
  const localFile = Object.getPrototypeOf(
    openLocation({ localPath: suffix, locationType: 'LocalPathLocation' }),
  ) as Filehandle
  const { readFile } = localFile
  jest.spyOn(localFile, 'readFile').mockImplementation(function (
    this: Filehandle,
    opts,
  ) {
    if (!this.source?.endsWith(suffix)) {
      return readFile.call(this, opts)
    }
    const signal = typeof opts === 'object' ? opts.signal : undefined
    signals.push(signal)
    return new Promise((_resolve, reject) => {
      signal?.addEventListener('abort', () => {
        reject(makeAbortError())
      })
    })
  })
  return signals
}

export async function until(done: () => boolean) {
  for (let i = 0; i < 100 && !done(); i++) {
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  expect(done()).toBe(true)
}
