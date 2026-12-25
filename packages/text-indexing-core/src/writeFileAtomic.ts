import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import type { Stats } from 'node:fs'

const REFUSAL_CODES = new Set([
  'EACCES',
  'EPERM',
  'EBUSY',
  'EROFS',
  // a mount that has no rename, such as one over cloud storage
  'ENOSYS',
  'ENOTSUP',
  'EXDEV',
])

/** Whether the file system would not allow it, rather than failing partway. */
export function isRefusal(e: unknown) {
  return REFUSAL_CODES.has((e as NodeJS.ErrnoException).code ?? '')
}

// The files written here are rewritten whole: a config.json on every CLI edit,
// Desktop's session files and recent_sessions.json once a second for as long as
// a session is open. writeFile truncates the destination first, so a crash, a
// full disk, or the app being killed mid-write leaves a truncated file where the
// user's data used to be, and the odds of landing in that window are
// proportional to how often it is written.
//
// Write a sibling temp file and rename it into place instead: rename is atomic,
// so a reader sees the whole old file or the whole new one, never half of
// either. The temp is in the destination's own directory, so the rename never
// has to cross a filesystem. Its name is random, so two writers can't share one
// and nobody else who can write to the folder can plant a link at it.
function copyName(filePath: string) {
  return `${filePath}.${randomBytes(6).toString('hex')}.tmp`
}

// Windows refuses to rename over a file another process holds open — antivirus
// or the search indexer reading what was just written — for as long as it holds
// it, which is well under a second. Elsewhere these codes mean a permission
// problem that no retry fixes.
const RENAME_RETRY_CODES = new Set(['EPERM', 'EACCES', 'EBUSY'])
const RENAME_RETRIES = 8

export async function renameWithRetry(from: string, to: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.promises.rename(from, to)
      return
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code
      if (
        process.platform !== 'win32' ||
        attempt >= RENAME_RETRIES ||
        !RENAME_RETRY_CODES.has(code ?? '')
      ) {
        throw e
      }
      await new Promise(resolve => setTimeout(resolve, 25 * 2 ** attempt))
    }
  }
}

async function writeAndSync(
  filePath: string,
  data: string,
  flag: 'w' | 'wx',
  mode?: number,
) {
  const handle = await fs.promises.open(filePath, flag, mode)
  try {
    await handle.writeFile(data, 'utf8')
    await handle.sync()
  } finally {
    await handle.close()
  }
}

function messageOf(e: unknown) {
  return e instanceof Error ? e.message : String(e)
}

// Whether the file at `filePath` now has the owner and mode of `like`
async function takeOwnership(filePath: string, like: Stats) {
  try {
    const { uid, gid, mode } = await fs.promises.stat(filePath)
    if (uid !== like.uid || gid !== like.gid) {
      await fs.promises.chown(filePath, like.uid, like.gid)
    }
    if (mode !== like.mode) {
      await fs.promises.chmod(filePath, like.mode & 0o7777)
    }
    return true
  } catch {
    return false
  }
}

// Per file, the copy its last failed save left. Desktop saves once a second, so
// a file it cannot write would otherwise gain a whole copy each time.
const leftCopies = new Map<string, string>()

// The path a failed save's copy is at, which stays the one first reported
async function leaveCopy(target: string, copy: string) {
  const left = leftCopies.get(target)
  if (left) {
    try {
      await fs.promises.rename(copy, left)
      return left
    } catch {
      await fs.promises.unlink(left).catch(() => {})
    }
  }
  leftCopies.set(target, copy)
  return copy
}

async function dropLeftCopy(target: string) {
  const left = leftCopies.get(target)
  if (left) {
    leftCopies.delete(target)
    await fs.promises.unlink(left).catch(() => {})
  }
}

// The rename makes the swap atomic against a *reader*, which is a different
// guarantee from surviving a crash: the temp file's bytes may still be in the
// page cache when the rename lands, so a power loss can leave the new name
// pointing at a zero-length or partial file — the same lost session the rename
// was added to prevent, just through a narrower window. Flushing the data before
// the rename is what closes it, and it is cheap next to the write itself.
//
// A link still points at its file, the file keeps its mode and owner, and a
// read-only one is refused. The file is written in place where its folder takes
// no new file, the rename is refused (a file bind-mounted alone), or the new
// file cannot be given the old one's owner. Writing in place empties the file
// first, so it starts only once a whole copy is on disk, in the temp folder
// where the file's own takes none, and a failure names that copy. Any other
// failure, a full disk above all, leaves the old file whole.
export async function writeFileAtomic(filePath: string, data: string) {
  const target = await fs.promises.realpath(filePath).catch(() => filePath)
  await save(target, data)
  await dropLeftCopy(target)
}

async function save(target: string, data: string) {
  const existing = await fs.promises.stat(target).catch(() => undefined)
  if (existing) {
    await fs.promises.access(target, fs.constants.W_OK)
  }
  let copy = copyName(target)
  let copied = false
  try {
    // private until it takes the mode of the file it replaces
    await writeAndSync(copy, data, 'wx', existing ? 0o600 : undefined)
    copied = true
    if (!existing || (await takeOwnership(copy, existing))) {
      await renameWithRetry(copy, target)
      return
    }
  } catch (e) {
    if (!copied || !isRefusal(e)) {
      await fs.promises.unlink(copy).catch(() => {})
    }
    // nor can a file that is not there yet be made where its copy could not
    if (!isRefusal(e) || (!existing && !copied)) {
      throw e
    }
  }
  if (!copied) {
    copy = copyName(path.join(os.tmpdir(), path.basename(target)))
    try {
      await writeAndSync(copy, data, 'wx', 0o600)
    } catch (e) {
      await fs.promises.unlink(copy).catch(() => {})
      throw new Error(
        `${target} was left unchanged, since its folder takes no new file and no safety copy could be made in ${os.tmpdir()} (${messageOf(e)}). The TMPDIR environment variable can name a folder you can write to.`,
        { cause: e },
      )
    }
  }
  try {
    await writeAndSync(target, data, 'w')
  } catch (e) {
    const left = await leaveCopy(target, copy)
    throw new Error(`${messageOf(e)}. What was being saved is in ${left}`, {
      cause: e,
    })
  }
  await fs.promises.unlink(copy).catch(() => {})
}
