import { randomBytes } from 'node:crypto'
import fs from 'node:fs'

import { isRecord } from '../../isRecord.ts'
import { ignoreNotFound } from '../../utils.ts'

const { copyFile, link, lstat, readlink, rename, rm, symlink } = fs.promises

export interface Placement {
  dest: string
  /** makes the file at `part`, a new name beside `dest` */
  write: (part: string) => Promise<void>
  /** for a move, the file `part` is made from, deleted once all is saved */
  source?: string
}

function isTaken(error: unknown) {
  return isRecord(error) && error.code === 'EEXIST'
}

// which file is at `file`, by more than its name
async function identityOf(file: string) {
  const stat = await ignoreNotFound(lstat(file, { bigint: true }))
  return stat?.isSymbolicLink()
    ? readlink(file)
    : stat && `${stat.dev}:${stat.ino}`
}

// which writing of which file is at `file`
async function versionOf(file: string) {
  const { dev, ino, size, mtimeNs } = await lstat(file, { bigint: true })
  return [dev, ino, size, mtimeNs].join(':')
}

// gives the file at `from` the name `to` as well, where nothing has it
async function linkAs(from: string, to: string) {
  // link() on some systems follows a symlink, so one is made again instead
  await ((await lstat(from)).isSymbolicLink()
    ? symlink(await readlink(from), to)
    : link(from, to))
}

// Puts `part` at `dest` and tells which file that is, or fails with EEXIST
// where a file is there already, however late it came
async function placeWhereFree(part: string, dest: string) {
  const ours = await identityOf(part)
  try {
    await linkAs(part, dest)
    return ours
  } catch (error) {
    if (isTaken(error)) {
      throw error
    }
    // a file system without hard links
    await copyFile(part, dest, fs.constants.COPYFILE_EXCL)
    return identityOf(dest)
  }
}

// what is left to do once the files are settled fails nothing
async function orWarn(step: () => Promise<void>) {
  try {
    await step()
  } catch (error) {
    console.warn(`Warning: left a file behind: ${String(error)}`)
  }
}

async function removeAll(names: string[]) {
  for (const name of names) {
    await orWarn(() => rm(name, { force: true }))
  }
}

/**
 * Puts every file at its `dest`, then runs `save`. Where any of it fails, the
 * files there before are there again. A file already at a `dest` is an error
 * without `force`, and a link there is replaced, never written through.
 *
 * Other commands may be doing the same, and this one may be killed anywhere, so
 * it deletes only names it made and a move's `source` once all is saved.
 */
export async function placeFiles(
  files: Placement[],
  { force, save }: { force?: boolean; save?: () => Promise<void> },
) {
  const suffix = randomBytes(4).toString('hex')
  const placements = files.map(file => ({
    ...file,
    part: `${file.dest}.${suffix}.part`,
    old: `${file.dest}.${suffix}.old`,
  }))
  const undo: (() => Promise<void>)[] = []
  const moved: (() => Promise<void>)[] = []
  const spare = placements.map(({ part }) => part)
  const replaced: string[] = []
  const versions = new Map<string, string>()

  try {
    for (const { dest } of placements) {
      const existing = await ignoreNotFound(lstat(dest))
      if (existing && !force) {
        throw Object.assign(
          new Error(`EEXIST: file already exists, '${dest}'`),
          { code: 'EEXIST' },
        )
      }
      if (existing?.isDirectory()) {
        throw new Error(`${dest} is a directory, so no file can go there`)
      }
    }
    for (const { part, source, write } of placements) {
      if (source !== undefined) {
        versions.set(source, await versionOf(source))
      }
      await write(part)
    }
    for (const { dest, part, old, source } of placements) {
      let ours: string | null | undefined
      try {
        ours = await placeWhereFree(part, dest)
        undo.push(async () => {
          if ((await identityOf(dest)) === ours) {
            await rm(dest)
          }
        })
      } catch (error) {
        if (!force || !isTaken(error)) {
          throw error
        }
        const kept = await linkAs(dest, old).then(
          () => true,
          () => false,
        )
        if (!kept) {
          await rename(dest, old)
        }
        replaced.push(old)
        undo.push(async () => {
          const now = await identityOf(dest)
          if (now && now !== ours && now !== (await identityOf(old))) {
            throw new Error(
              `another command replaced ${dest}, which held what is now in ${old}`,
            )
          }
          await rename(old, dest)
          spare.push(old)
        })
        if (kept) {
          ours = await identityOf(part)
          await rename(part, dest)
        } else {
          ours = await placeWhereFree(part, dest)
        }
      }
      if (source !== undefined) {
        moved.push(async () => {
          if ((await identityOf(dest)) !== ours) {
            throw new Error(`another command replaced ${dest}`)
          }
          if ((await versionOf(source)) !== versions.get(source)) {
            throw new Error(
              `${source} changed while it was being moved, so it was not deleted`,
            )
          }
          await rm(source)
        })
      }
    }
    await save?.()
  } catch (error) {
    for (const step of undo.toReversed()) {
      await orWarn(step)
    }
    await removeAll(spare)
    throw error
  }
  await removeAll([...spare, ...replaced])
  for (const removeSource of moved) {
    await orWarn(removeSource)
  }
}
