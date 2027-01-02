// Removes the worktrees under .claude/worktrees that nothing needs any more.
// setup-worktree.sh runs it each time a worktree is made, and `pnpm
// worktree-triage --remove` by hand. A worktree goes only when keepReason finds
// nothing against it, and `git worktree remove` runs without --force, so git
// checks for uncommitted files again at the end. `--drop <path>` removes one
// that is finished with, whatever its age and landed or not.
//
// What HEAD holds is never lost: a branch main lacks commits of stays, and a HEAD
// main does not contain and no branch or tag will is kept as
// `refs/swept/<name>-<sha>`.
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

interface Live {
  dir: string
  who: string
}

function inUse(live: Live[], worktree: string) {
  const found = live.find(({ dir }) => isInside(dir, worktree))
  return found && `${found.who} is in it`
}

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

function gitDir(worktree: string) {
  return path.resolve(
    worktree,
    git(worktree, ['rev-parse', '--git-dir']).trim(),
  )
}

function lastUse(worktree: string, ignored: string[]) {
  return Math.max(
    ...[
      worktree,
      ...['HEAD', 'index', 'logs/HEAD'].map(f =>
        path.join(gitDir(worktree), f),
      ),
      ...ignored.map(f => path.join(worktree, f)),
    ]
      .filter(f => existsSync(f))
      .map(f => lstatSync(f).mtimeMs),
  )
}

function isOnMain(worktree: string) {
  return succeeds(worktree, ['merge-base', '--is-ancestor', 'HEAD', 'main'])
}

// Whether main holds all of HEAD's work, as the same commits or, after a rebase,
// as the same patches. `git cherry` passes over merges, so one rules that out,
// and it ignores whitespace, so HEAD is still saved before its branch goes.
function isLanded(worktree: string) {
  return (
    isOnMain(worktree) ||
    (git(worktree, ['rev-list', '--merges', 'main..HEAD']) === '' &&
      !/^\+/m.test(git(worktree, ['cherry', 'main', 'HEAD'])))
  )
}

// A rebase, merge or bisect stopped partway reads as clean, and its todo list and
// autostashed edits are only in the git directory
function isMidOperation(worktree: string) {
  const dir = gitDir(worktree)
  return [
    'rebase-merge',
    'rebase-apply',
    'sequencer',
    'BISECT_LOG',
    'CHERRY_PICK_HEAD',
    'MERGE_HEAD',
    'REVERT_HEAD',
  ].some(name => existsSync(path.join(dir, name)))
}

interface Worktree {
  worktree: string
  branch: string | undefined
  locked: boolean
}

// What removing it would destroy, and the ignored files read on the way
function losses(root: string, { worktree, locked }: Worktree) {
  const status = git(worktree, [
    'status',
    '--porcelain',
    '--ignored',
    '--untracked-files=normal',
    '-z',
  ])
    .split('\0')
    .filter(Boolean)
  const ignored = status
    .filter(line => line.startsWith('!! '))
    .map(line => line.slice(3).replace(/\/$/, ''))
  return {
    ignored,
    reason: () => {
      if (locked) {
        return 'is locked'
      }
      if (isMidOperation(worktree)) {
        return 'is partway through a rebase, merge or bisect'
      }
      if (ignored.length < status.length) {
        return 'has uncommitted files'
      }
      // skip-worktree is S, and assume-unchanged a lowercase letter: status
      // passes over an edit to either
      const unseen = /^[Sa-z] (.+)$/m.exec(git(worktree, ['ls-files', '-v']))
      if (unseen) {
        return `tells git not to look at ${unseen[1]}`
      }
      const only = onlyCopy(root, worktree, ignored)
      return only === undefined ? undefined : `has the only copy of ${only}`
    },
  }
}

// Why the sweep leaves this worktree, or undefined when it can go
function keepReason({
  root,
  entry,
  live,
  now,
}: {
  root: string
  entry: Worktree
  live: Live[]
  now: number
}) {
  const { worktree, branch } = entry
  if (branch !== undefined && !isLanded(worktree)) {
    return 'has commits main lacks'
  }
  const user = inUse(live, worktree)
  if (user !== undefined) {
    return user
  }
  const { ignored, reason } = losses(root, entry)
  // a file time has a fraction of a millisecond, so it can be past `now`
  const hours = Math.max(0, now - lastUse(worktree, ignored)) / 3_600_000
  if (hours < quietHours) {
    return `used ${hours.toFixed(1)} hours ago`
  }
  return reason()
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

// The name before the state is in parentheses and can hold anything
function processStat(pid: number | string) {
  const stat = readFileSync(`/proc/${pid}/stat`, 'utf8')
  const [, parent, group] = stat.slice(stat.lastIndexOf(')') + 2).split(' ')
  return { parent: Number(parent), group: Number(group) }
}

// This process and those it was started from: the session that runs a drop is one
// of them
function ownPids() {
  const pids = new Set<number>()
  let pid = process.pid
  while (pid > 1 && !pids.has(pid)) {
    pids.add(pid)
    try {
      pid = processStat(pid).parent
    } catch {
      break
    }
  }
  return pids
}

// A pipe's other end, `--drop . | tail`, is in this process's own group
function processDirs(except = new Set<number>()): Live[] {
  const own = except.size > 0 ? processStat(process.pid).group : undefined
  return list('/proc')
    .filter(pid => /^\d+$/.test(pid) && !except.has(Number(pid)))
    .flatMap(pid => {
      try {
        return processStat(pid).group === own
          ? []
          : [
              {
                dir: readlinkSync(`/proc/${pid}/cwd`),
                who: `process ${pid} (${readFileSync(`/proc/${pid}/comm`, 'utf8').trim()})`,
              },
            ]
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

interface SessionFile {
  pid: number
  sessionId: string
  cwd: string
}

// Claude rewrites these, so one can be read half written. One that stays
// unreadable throws, and nothing is removed while a session cannot be placed.
function readSession(file: string): SessionFile | undefined {
  const read = () => {
    const text = existsSync(file) ? readFileSync(file, 'utf8') : undefined
    return text === undefined ? undefined : (JSON.parse(text) as SessionFile)
  }
  try {
    return read()
  } catch {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200)
    return read()
  }
}

function latestDir(transcript: string) {
  return [...readTail(transcript, 1 << 20).matchAll(/"cwd":"([^"]+)"/g)].at(
    -1,
  )?.[1]
}

// Claude Code's process stays where it was started, so between commands the
// directory a session works in is only in its transcript, on every line. Each of
// its subagents has a transcript of its own, left behind when it ends.
export function sessionDirs(
  home: string,
  except = new Set<number>(),
  now = Date.now(),
): Live[] {
  return list(home)
    .filter(name => name.startsWith('.claude'))
    .map(name => path.join(home, name))
    .flatMap(config =>
      list(path.join(config, 'sessions'))
        .filter(name => /^\d+\.json$/.test(name))
        .flatMap(name => {
          const session = readSession(path.join(config, 'sessions', name))
          if (!session || except.has(session.pid) || !isRunning(session.pid)) {
            return []
          }
          const { pid, sessionId, cwd } = session
          const projects = path.join(config, 'projects')
          const transcripts = list(projects).flatMap(project => {
            const main = path.join(projects, project, `${sessionId}.jsonl`)
            const agents = path.join(projects, project, sessionId, 'subagents')
            return [
              ...(existsSync(main) ? [main] : []),
              ...list(agents)
                .filter(file => file.endsWith('.jsonl'))
                .map(file => path.join(agents, file))
                .filter(file => now - statSync(file).mtimeMs < 3_600_000),
            ]
          })
          return [cwd, ...transcripts.map(latestDir)].flatMap(dir =>
            dir === undefined ? [] : [{ dir, who: `Claude session ${pid}` }],
          )
        }),
    )
}

function worktreesHome(primary: string) {
  return path.join(primary, '.claude', 'worktrees')
}

// Those under .claude/worktrees, one inside another before the one it is in
function worktrees(primary: string): Worktree[] {
  return git(primary, ['worktree', 'list', '--porcelain'])
    .split('\n\n')
    .flatMap(block => {
      const worktree = /^worktree (.+)$/m.exec(block)?.[1]
      const branch = /^branch refs\/heads\/(.+)$/m.exec(block)?.[1]
      const locked = /^locked/m.test(block)
      return worktree &&
        isInside(worktree, worktreesHome(primary)) &&
        existsSync(worktree) &&
        statSync(worktree).isDirectory()
        ? [{ worktree, branch, locked }]
        : []
    })
    .sort((a, b) => b.worktree.length - a.worktree.length)
}

function sweptRef(worktree: string, sha: string) {
  const name = path.basename(worktree).replaceAll(/[^\w.-]|^\.|\.(?=\.)/g, '_')
  return `refs/swept/${name}-${sha.slice(0, 10)}`
}

// Takes the worktree away and says where its commits are
function remove(primary: string, { worktree, branch }: Worktree) {
  const sha = git(worktree, ['rev-parse', 'HEAD']).trim()
  const landed = isLanded(worktree)
  if (!landed && branch !== undefined) {
    git(primary, ['worktree', 'remove', worktree])
    return `its commits stay on ${branch}`
  }
  let left = `${branch ?? 'detached'} was at ${sha}`
  // remote, stash and bisect refs are left out, since they come and go
  const held = git(primary, [
    'for-each-ref',
    '--format=%(refname)',
    `--contains=${sha}`,
    'refs/heads',
    'refs/tags',
    'refs/swept',
  ])
    .split('\n')
    .some(ref => ref && ref !== `refs/heads/${branch}`)
  if (!held && !isOnMain(worktree)) {
    const ref = sweptRef(worktree, sha)
    git(primary, ['update-ref', ref, sha])
    left = `its commits stay on ${ref}`
  }
  git(primary, ['worktree', 'remove', worktree])
  if (branch !== undefined && branch !== 'main') {
    try {
      // one moved since it was listed holds something other than what was checked
      if (git(primary, ['rev-parse', `refs/heads/${branch}`]).trim() !== sha) {
        throw new Error('moved')
      }
      // -D: -d compares with the upstream, and HEAD is on main or saved above
      git(primary, ['branch', '-D', branch])
    } catch {
      left = `${left}, and the branch ${branch} stays`
    }
  }
  return left
}

// Goes through `entries`, one inside another first, removing each that `reason`
// finds nothing against, and one that holds another only once that is gone
function removeEach(
  primary: string,
  entries: Worktree[],
  reason: (entry: Worktree) => string | undefined,
) {
  const present = new Set(worktrees(primary).map(w => w.worktree))
  const lines = entries.map(entry => {
    const { worktree } = entry
    const name = path.relative(worktreesHome(primary), worktree)
    try {
      const inside = [...present].find(
        other => other !== worktree && isInside(other, worktree),
      )
      const against =
        inside === undefined
          ? reason(entry)
          : `holds the worktree ${path.relative(worktree, inside)}`
      if (against !== undefined) {
        return `kept ${name}: ${against}`
      }
      const left = remove(primary, entry)
      present.delete(worktree)
      return `removed ${name}: ${left}`
    } catch (e) {
      return `could not remove ${name}: ${e}`
    }
  })
  return { lines, ok: entries.every(({ worktree }) => !present.has(worktree)) }
}

export function sweepWorktrees({
  root,
  keep = [],
  live = [...processDirs(), ...sessionDirs(homedir())],
  now = Date.now(),
}: {
  root: string
  keep?: string[]
  live?: Live[]
  now?: number
}) {
  const primary = realpathSync(root)
  const kept = new Set(keep.map(dir => path.resolve(dir)))
  return removeEach(
    primary,
    worktrees(primary).filter(({ worktree }) => !kept.has(worktree)),
    entry => keepReason({ root: primary, entry, live, now }),
  ).lines
}

// One worktree and any inside it, named by its path, its path under
// .claude/worktrees or its directory's name. Agents of the session that runs this
// share its process, so one still at work in the worktree does not stop it.
export function dropWorktree({
  root,
  target,
  cwd = process.cwd(),
  live = (own => [...processDirs(own), ...sessionDirs(homedir(), own)])(
    ownPids(),
  ),
}: {
  root: string
  target: string
  cwd?: string
  live?: Live[]
}) {
  const primary = realpathSync(root)
  const all = worktrees(primary)
  const refuse = (line: string) => ({ ok: false, lines: [line] })
  if (!target || target.startsWith('-')) {
    return refuse('name the worktree to drop')
  }
  const byPath = all.filter(w => w.worktree === path.resolve(cwd, target))
  const named = byPath.length
    ? byPath
    : all.filter(
        w =>
          path.basename(w.worktree) === target ||
          path.relative(worktreesHome(primary), w.worktree) === target,
      )
  const [found, another] = named
  if (!found) {
    return refuse(`no worktree under .claude/worktrees is ${target}`)
  }
  if (another) {
    return refuse(
      `${target} names ${named.map(w => w.worktree).join(' and ')}; give the path`,
    )
  }
  return removeEach(
    primary,
    all.filter(w => isInside(w.worktree, found.worktree)),
    entry => inUse(live, entry.worktree) ?? losses(primary, entry).reason(),
  )
}
