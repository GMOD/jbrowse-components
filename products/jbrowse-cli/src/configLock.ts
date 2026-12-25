import fs from 'node:fs'

import { isRefusal } from '@jbrowse/text-indexing-core'

// A lock is held for one read and one write of the config, so one that stays
// this long was left by a run that was killed while it held it
const STALE_MS = 10_000

// Windows refuses to open a file that is being deleted or scanned, for well
// under a second, and a folder that takes no new file for good
const WINDOWS_REFUSAL_MS = 1000

function pause() {
  return new Promise(resolve => setTimeout(resolve, 10 + Math.random() * 30))
}

// Whether `lock` was made, once no other run holds it: a folder that takes no
// new file has none, and the save goes ahead without, as it does past a stale
// lock this user may not delete
async function acquire(lock: string) {
  let seen: number | undefined
  let since = Date.now()
  let refusedSince: number | undefined
  for (;;) {
    try {
      await fs.promises.writeFile(lock, '', { flag: 'wx' })
      return true
    } catch (error) {
      if (isRefusal(error)) {
        refusedSince ??= Date.now()
        if (
          process.platform !== 'win32' ||
          Date.now() - refusedSince > WINDOWS_REFUSAL_MS
        ) {
          return false
        }
        await pause()
        continue
      }
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error
      }
    }
    refusedSince = undefined
    const made = fs.statSync(lock, { throwIfNoEntry: false })?.mtimeMs
    if (made !== seen) {
      seen = made
      since = Date.now()
    } else if (Date.now() - since > STALE_MS) {
      try {
        fs.rmSync(lock, { force: true })
      } catch (error) {
        if (isRefusal(error)) {
          console.warn(
            `${lock} has not changed for ${STALE_MS / 1000} seconds, and you may not delete it, so this save went ahead without it. If no other jbrowse command is running, ask whoever owns the folder to delete it.`,
          )
          return false
        }
        throw error
      }
    }
    await pause()
  }
}

/**
 * Runs `fn` while no other jbrowse command is saving the config at `location`,
 * so what `fn` reads there is still what it replaces. Two commands started
 * together otherwise both read the config, and the second save drops what the
 * first one added.
 */
export async function withConfigLock<T>(
  location: string,
  fn: () => Promise<T>,
) {
  const target = await fs.promises.realpath(location).catch(() => location)
  const lock = `${target}.lock`
  const locked = await acquire(lock)
  try {
    return await fn()
  } finally {
    if (locked) {
      await fs.promises.rm(lock, { force: true })
    }
  }
}
