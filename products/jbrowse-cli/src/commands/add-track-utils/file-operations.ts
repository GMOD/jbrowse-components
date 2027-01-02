import { Buffer } from 'node:buffer'
import fs from 'node:fs'
import path from 'node:path'

import { indexWriterOf } from '@jbrowse/add-track-core'

import { isURL } from '../../types/common.ts'
import { ignoreNotFound } from '../../utils.ts'
import { placeFiles } from '../shared/placeFiles.ts'

import type { Placement } from '../shared/placeFiles.ts'
import type { LoadMode } from './validators.ts'

const { copyFile, link, symlink } = fs.promises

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
// would then write a file onto itself, or point a link back at itself. Two
// mounts of one folder name a file by unrelated paths, so the file counts too.
async function isAlreadyAt(src: string, dest: string) {
  const [a, b] = await Promise.all([
    fs.promises.stat(src, { bigint: true }),
    ignoreNotFound(fs.promises.lstat(dest, { bigint: true })),
  ])
  if (a.dev === b?.dev && a.ino === b.ino) {
    return true
  }
  const to = await placeOf(dest)
  let at = await placeOf(src)
  while (at !== to && (await fs.promises.lstat(at)).isSymbolicLink()) {
    at = await placeOf(
      path.resolve(path.dirname(at), await fs.promises.readlink(at)),
    )
  }
  return at === to
}

function placementOf(
  src: string,
  dest: string,
  mode: Exclude<LoadMode, 'inPlace'>,
): Placement {
  if (mode === 'copy') {
    return { dest, write: part => copyFile(src, part) }
  }
  if (mode === 'symlink') {
    return { dest, write: part => symlink(path.resolve(src), part) }
  }
  return {
    dest,
    // a second name for `src`, which keeps its own until all is saved; a copy
    // across file systems. A link is made again, since its path may be relative.
    write: async part => {
      await ((await fs.promises.lstat(src)).isSymbolicLink()
        ? symlink(await fs.promises.realpath(src), part)
        : link(src, part).catch(() => copyFile(src, part)))
    },
    source: src,
  }
}

function missingSourceMessage(src: string) {
  const writer = indexWriterOf(src)
  return writer ? `Missing ${src} (${writer} writes it)` : `Missing ${src}`
}

// loads a set of source files into the config directory, then runs `save`, the
// config's own write; a failure of either leaves the directory as it was. No
// file is loaded when no load mode is given (e.g. a URL track). undefined
// entries (optional index/bed files) are ignored, and so is a URL, such as a
// remote index of a local file. `generated` is a file made from a source.
export async function loadFiles({
  files,
  generated,
  destDir,
  mode,
  subDir,
  force,
  save,
}: {
  files: (string | undefined)[]
  generated?: Placement
  destDir: string
  mode?: LoadMode
  subDir?: string
  force?: boolean
  save: () => Promise<void>
}) {
  const placements: Placement[] = []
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
    if (generated) {
      placements.push(generated)
    }
    for (const [dest, src] of sourceOf) {
      // the file already sits where the config wants it (add-track run from
      // inside the install dir), so there is nothing to copy/move/link. Under
      // --force, replacing it would destroy the user's data.
      if (
        !(await isAlreadyAt(src, dest)) &&
        !(mode === 'copy' && !force && (await sameBytes(src, dest)))
      ) {
        placements.push(placementOf(src, dest, mode))
      }
    }
  }
  await placeFiles(placements, { force, save })
}
