// Removes the worktrees under .claude/worktrees that nothing needs any more.
// setup-worktree.sh runs it each time a worktree is made, and `pnpm
// worktree-triage --remove` by hand. A worktree goes only when keepReason finds
// nothing against it, and `git worktree remove` runs without --force, so git
// checks for uncommitted files again at the end.
//
// Not run on the merge itself: a session goes on committing from its worktree
// after it lands, and a shell left in a deleted one runs git against main.

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  closeSync,
  existsSync,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  statSync,
} from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

import { isExcluded } from '../website/scripts/figure-store.ts'

const websiteFigures = 'website/static/img'

export const quietHours = 6

// Ignored paths a build, an install or a script writes again
const regenerable =
  /(^|\/)(node_modules|esm|dist|build|\.astro|\.cache|__pycache__)(\/|$)|\.tsbuildinfo$|\.log$|(^|\/)(\.eslintcache|buildInfo\.ts|screenshot-run\.json)$/

function git(cwd: string, args: string[]) {
  // no-optional-locks: a plain `git status` rewrites the index, whose time is
  // read below as the worktree's last use
  return execFileSync('git', ['--no-optional-locks', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 1 << 28,
  })
}

function succeeds(cwd: string, args: string[]) {
  try {
    git(cwd, args)
    return true
  } catch {
    return false
  }
}

function isInside(file: string, dir: string) {
  return file === dir || file.startsWith(`${dir}/`)
}

function sha256(file: string) {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

function filesUnder(file: string): string[] {
  const stat = lstatSync(file)
  return stat.isSymbolicLink()
    ? []
    : stat.isDirectory()
      ? readdirSync(file).flatMap(name => filesUnder(path.join(file, name)))
      : [file]
}

// The figure stores' `<path> ... <sha256>` lines
function publishedFiles(worktree: string) {
  return new Set(
    ['figures.lock', 'website/media.lock']
      .map(lock => path.join(worktree, lock))
      .filter(lock => existsSync(lock))
      .flatMap(lock => readFileSync(lock, 'utf8').split('\n'))
      .filter(line => line && !line.startsWith('#'))
      .map(line => {
        const fields = line.split(' ')
        return `${fields[0]} ${fields.at(-1)}`
      }),
  )
}

// The first ignored file that nothing regenerates, no figure store has and the
// primary checkout has no copy of
function onlyCopy(root: string, worktree: string, ignored: string[]) {
  const published = publishedFiles(worktree)
  return ignored
    .filter(entry => !regenerable.test(entry))
    .flatMap(entry => filesUnder(path.join(worktree, entry)))
    .map(file => path.relative(worktree, file))
    .filter(
      file =>
        !isInside(file, websiteFigures) ||
        !isExcluded(path.relative(websiteFigures, file), websiteFigures),
    )
    .find(file => {
      const hash = sha256(path.join(worktree, file))
      const inPrimary = path.join(root, file)
      return !(
        published.has(`${file} ${hash}`) ||
        (existsSync(inPrimary) && sha256(inPrimary) === hash)
      )
    })
}

function lastUse(worktree: string, ignored: string[]) {
  const gitDir = path.resolve(
    worktree,
    git(worktree, ['rev-parse', '--git-dir']).trim(),
  )
  return Math.max(
    ...[
      worktree,
      ...['HEAD', 'index', 'logs/HEAD'].map(f => path.join(gitDir, f)),
      ...ignored.map(f => path.join(worktree, f)),
    ]
      .filter(f => existsSync(f))
      .map(f => lstatSync(f).mtimeMs),
  )
}

// Why this worktree stays, or undefined when it can go
export function keepReason({
  root,
  worktree,
  liveDirs,
  now,
}: {
  root: string
  worktree: string
  liveDirs: string[]
  now: number
}) {
  if (!succeeds(worktree, ['merge-base', '--is-ancestor', 'HEAD', 'main'])) {
    return 'has commits main lacks'
  }
  const status = git(worktree, ['status', '--porcelain', '--ignored', '-z'])
    .split('\0')
    .filter(Boolean)
  if (status.some(line => !line.startsWith('!! '))) {
    return 'has uncommitted files'
  }
  if (liveDirs.some(dir => isInside(dir, worktree))) {
    return 'a running process or Claude session is in it'
  }
  const ignored = status.map(line => line.slice(3).replace(/\/$/, ''))
  // a file time has a fraction of a millisecond, so it can be past `now`
  const hours = Math.max(0, now - lastUse(worktree, ignored)) / 3_600_000
  if (hours < quietHours) {
    return `used ${hours.toFixed(1)} hours ago`
  }
  const only = onlyCopy(root, worktree, ignored)
  return only === undefined ? undefined : `has the only copy of ${only}`
}

function readTail(file: string, bytes: number) {
  const fd = openSync(file, 'r')
  try {
    const { size } = fstatSync(fd)
    const buffer = Buffer.alloc(Math.min(size, bytes))
    readSync(fd, buffer, 0, buffer.length, size - buffer.length)
    return buffer.toString('utf8')
  } finally {
    closeSync(fd)
  }
}

function list(dir: string) {
  try {
    return readdirSync(dir)
  } catch {
    return []
  }
}

function processDirs() {
  return list('/proc')
    .filter(pid => /^\d+$/.test(pid))
    .flatMap(pid => {
      try {
        return [readlinkSync(`/proc/${pid}/cwd`)]
      } catch {
        return []
      }
    })
}

function isRunning(pid: number) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

// Claude Code's process stays where it was started, so between commands the
// directory a session works in is only in its transcript, on every line
export function sessionDirs(home: string) {
  return list(home)
    .filter(name => name.startsWith('.claude'))
    .map(name => path.join(home, name))
    .flatMap(config =>
      list(path.join(config, 'sessions'))
        .filter(name => /^\d+\.json$/.test(name))
        .flatMap(name => {
          const { pid, sessionId, cwd } = JSON.parse(
            readFileSync(path.join(config, 'sessions', name), 'utf8'),
          ) as { pid: number; sessionId: string; cwd: string }
          if (!isRunning(pid)) {
            return []
          }
          const projects = path.join(config, 'projects')
          const latest = list(projects)
            .map(p => path.join(projects, p, `${sessionId}.jsonl`))
            .filter(file => existsSync(file))
            .flatMap(file => [
              ...readTail(file, 1 << 20).matchAll(/"cwd":"([^"]+)"/g),
            ])
            .at(-1)?.[1]
          return latest === undefined ? [cwd] : [cwd, latest]
        }),
    )
}

export function sweepWorktrees({
  root,
  keep = [],
  liveDirs = [...processDirs(), ...sessionDirs(homedir())],
  now = Date.now(),
}: {
  root: string
  keep?: string[]
  liveDirs?: string[]
  now?: number
}) {
  const primary = realpathSync(root)
  const home = path.join(primary, '.claude', 'worktrees')
  const kept = new Set(keep.map(dir => path.resolve(dir)))
  return git(primary, ['worktree', 'list', '--porcelain'])
    .split('\n\n')
    .flatMap(block => {
      const worktree = /^worktree (.+)$/m.exec(block)?.[1]
      const branch = /^branch refs\/heads\/(.+)$/m.exec(block)?.[1]
      const locked = /^locked/m.test(block)
      return worktree &&
        isInside(worktree, home) &&
        !kept.has(worktree) &&
        existsSync(worktree) &&
        statSync(worktree).isDirectory()
        ? [{ worktree, branch, locked }]
        : []
    })
    .map(({ worktree, branch, locked }) => {
      const name = path.relative(home, worktree)
      try {
        const reason = locked
          ? 'is locked'
          : keepReason({ root: primary, worktree, liveDirs, now })
        if (reason !== undefined) {
          return `kept ${name}: ${reason}`
        }
        const sha = git(worktree, ['rev-parse', 'HEAD']).trim()
        git(primary, ['worktree', 'remove', worktree])
        if (branch !== undefined && branch !== 'main') {
          // -D: -d compares with the upstream, and HEAD was found on main above
          git(primary, ['branch', '-D', branch])
        }
        return `removed ${name}: ${branch ?? 'detached'} was at ${sha}`
      } catch (e) {
        return `kept ${name}: ${e}`
      }
    })
}
