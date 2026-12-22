import { Buffer } from 'node:buffer'
import fs from 'node:fs'
import path from 'node:path'

import { indexWriterOf } from '@jbrowse/add-track-core'

import { isRecord } from '../../isRecord.ts'
import { isURL } from '../../types/common.ts'
import { ignoreNotFound } from '../../utils.ts'

const { copyFile, symlink, unlink } = fs.promises
const { COPYFILE_EXCL } = fs.constants

// A GenBank file is an assembly and a track at once, so `add-assembly x.gbk
// --load copy` then `add-track x.gbk --load copy` copies it twice; the second
// finds its own copy already there and has nothing left to do. Under --force
// the copy replaces it, which is cheaper than reading both files.
async function sameBytes(src: string, dest: string) {
  const [a, b] = await Promise.all([
    fs.promises.stat(src).catch(() => undefined),
    fs.promises.lstat(dest).catch(() => undefined),
  ])
  return (
    !!a && !!b?.isFile() && a.size === b.size && (await sameChunks(src, dest))
  )
}

async function sameChunks(src: string, dest: string) {
  const chunk = 1 << 20
  const [x, y] = await Promise.all([
    fs.promises.open(src),
    fs.promises.open(dest),
  ])
  const bufferX = Buffer.alloc(chunk)
  const bufferY = Buffer.alloc(chunk)
  try {
    let same = true
    for (let pos = 0, read = chunk; same && read === chunk; pos += chunk) {
      const [p, q] = await Promise.all([
        x.read(bufferX, 0, chunk, pos),
        y.read(bufferY, 0, chunk, pos),
      ])
      same =
        p.bytesRead === q.bytesRead &&
        p.buffer
          .subarray(0, p.bytesRead)
          .equals(q.buffer.subarray(0, q.bytesRead))
      read = p.bytesRead
    }
    return same
  } finally {
    await Promise.all([x.close(), y.close()])
  }
}

// replaces `dest` only once the whole copy is written, so a copy that fails
// leaves the file already there
async function copyOver(src: string, dest: string) {
  const part = `${dest}.part`
  try {
    await copyFile(src, part)
    await fs.promises.rename(part, dest)
  } catch (error) {
    await fs.promises.rm(part, { force: true })
    throw error
  }
}

async function moveFile(src: string, dest: string, force: boolean) {
  const taken =
    !force &&
    (await fs.promises.lstat(dest).then(
      () => true,
      () => false,
    ))
  if (taken) {
    throw Object.assign(
      new Error(`EEXIST: file already exists, move '${src}' -> '${dest}'`),
      { code: 'EEXIST' },
    )
  }
  await fs.promises.rename(src, dest).catch(async (error: unknown) => {
    if (isRecord(error) && error.code === 'EXDEV') {
      await copyOver(src, dest)
      await unlink(src)
    } else {
      throw error
    }
  })
}

function destinationOf({
  src,
  destDir,
  subDir = '',
}: {
  src: string
  destDir: string
  subDir?: string
}) {
  return path.join(destDir, subDir, path.basename(src))
}

// where `p` sits with any linked directory on the way followed, and `p` itself,
// when it is a link, left as one
async function placeOf(p: string) {
  return path.join(
    await fs.promises.realpath(path.dirname(p)),
    path.basename(p),
  )
}

// whether `dest` is `src`, or a link on the way from `src` to its data. Loading
// would then write a file onto itself, or point a link back at itself.
async function isAlreadyAt(src: string, dest: string) {
  const to = await placeOf(dest)
  let at = await placeOf(src)
  while (at !== to && (await fs.promises.lstat(at)).isSymbolicLink()) {
    at = await placeOf(
      path.resolve(path.dirname(at), await fs.promises.readlink(at)),
    )
  }
  return at === to
}

async function loadFile({
  src,
  destDir,
  mode,
  subDir = '',
  force = false,
}: {
  src: string
  destDir: string
  mode: string
  subDir?: string
  force?: boolean
}) {
  if (mode === 'inPlace') {
    return
  }
  const dest = destinationOf({ src, destDir, subDir })
  // the file already sits where the config wants it (add-track run from inside
  // the install dir), so there is nothing to copy/move/link. Under
  // --force, replacing it would destroy the user's data.
  if (
    (await isAlreadyAt(src, dest)) ||
    (mode === 'copy' && !force && (await sameBytes(src, dest)))
  ) {
    return
  }

  if (mode === 'copy') {
    return force ? copyOver(src, dest) : copyFile(src, dest, COPYFILE_EXCL)
  }
  if (mode === 'move') {
    return moveFile(src, dest, force)
  }
  if (mode === 'symlink') {
    if (force) {
      await ignoreNotFound(unlink(dest))
    }
    return symlink(path.resolve(src), dest)
  }
  return undefined
}

function missingSourceMessage(src: string) {
  const writer = indexWriterOf(src)
  return writer ? `Missing ${src} (${writer} writes it)` : `Missing ${src}`
}

// load a set of source files into the config directory, skipping the operation
// entirely when no load mode is given (e.g. a URL track). undefined entries
// (optional index/bed files) are ignored, and so is a URL, such as a remote
// index of a local file
export async function loadFiles({
  files,
  destDir,
  mode,
  subDir,
  force,
}: {
  files: (string | undefined)[]
  destDir: string
  mode?: string
  subDir?: string
  force?: boolean
}) {
  // inPlace references files where they sit, so it needs no destination dir
  if (mode && mode !== 'inPlace') {
    const sources = files.filter((f): f is string => !!f && !isURL(f))
    const missing = sources.find(src => !fs.existsSync(src))
    if (missing) {
      throw new Error(missingSourceMessage(missing))
    }
    const sourceOf = new Map<string, string>()
    for (const src of sources) {
      const dest = destinationOf({ src, destDir, subDir })
      const other = sourceOf.get(dest)
      if (other !== undefined && path.resolve(other) !== path.resolve(src)) {
        throw new Error(
          `${other} and ${src} would both be loaded to ${dest}; rename one of them so their file names differ`,
        )
      }
      sourceOf.set(dest, src)
    }
    if (subDir) {
      fs.mkdirSync(path.join(destDir, subDir), { recursive: true })
    }
    await Promise.all(
      [...sourceOf.values()].map(src =>
        loadFile({ src, destDir, mode, subDir, force }),
      ),
    )
  }
}
