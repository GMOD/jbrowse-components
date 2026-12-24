import fs from 'node:fs'

const { access, open, realpath, stat, unlink } = fs.promises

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
// has to cross a filesystem, and its name carries the pid and a counter so two
// writers (two saves of the same session racing) can't share one.
let tmpFileCounter = 0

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

// The rename makes the swap atomic against a *reader*, which is a different
// guarantee from surviving a crash: the temp file's bytes may still be in the
// page cache when the rename lands, so a power loss can leave the new name
// pointing at a zero-length or partial file — the same lost session the rename
// was added to prevent, just through a narrower window. Flushing the data before
// the rename is what closes it, and it is cheap next to the write itself.
//
// What a write in place would have kept is kept: a link still points at its
// file, the file keeps its mode and owner, and a read-only one is refused.
export async function writeFileAtomic(filePath: string, data: string) {
  const target = await realpath(filePath).catch(() => filePath)
  const existing = await stat(target).catch(() => undefined)
  if (existing) {
    await access(target, fs.constants.W_OK)
  }
  const tmpPath = `${target}.${process.pid}.${tmpFileCounter++}.tmp`
  try {
    const handle = await open(tmpPath, 'w')
    try {
      if (existing) {
        await handle.chown(existing.uid, existing.gid).catch(() => {})
        await handle.chmod(existing.mode & 0o7777)
      }
      await handle.writeFile(data, 'utf8')
      await handle.sync()
    } finally {
      await handle.close()
    }
    await renameWithRetry(tmpPath, target)
  } catch (e) {
    // the write failed or never landed; don't leave the fragment next to the
    // file it was going to replace
    await unlink(tmpPath).catch(() => {})
    throw e
  }
}
