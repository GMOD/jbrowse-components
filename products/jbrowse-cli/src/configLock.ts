import fs from 'node:fs'

// A lock is held for one read and one write of the config, so one this old was
// left by a run that was killed while it held it
const STALE_MS = 10_000

async function tryLock(lock: string) {
  try {
    await fs.promises.writeFile(lock, '', { flag: 'wx' })
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      return false
    }
    throw error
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
  while (!(await tryLock(lock))) {
    const held = fs.statSync(lock, { throwIfNoEntry: false })
    // either way from now, since a network disk's clock can run ahead
    if (held && Math.abs(Date.now() - held.mtimeMs) > STALE_MS) {
      fs.rmSync(lock, { force: true })
    }
    await new Promise(resolve => setTimeout(resolve, 10 + Math.random() * 30))
  }
  try {
    return await fn()
  } finally {
    await fs.promises.rm(lock, { force: true })
  }
}
