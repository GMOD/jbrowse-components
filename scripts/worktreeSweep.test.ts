import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import {
  dropWorktree,
  quietHours,
  sessionDirs,
  sweepWorktrees,
} from './worktreeSweep.ts'

const later = Date.now() + (quietHours + 1) * 3_600_000

function git(cwd: string, ...args: string[]) {
  return execFileSync(
    'git',
    [
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@example.com',
      '-c',
      'core.hooksPath=/dev/null',
      ...args,
    ],
    { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  ).trim()
}

function write(root: string, file: string, text: string) {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  writeFileSync(path.join(root, file), text)
}

function setup() {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'sweep-')))
  git(root, 'init', '-q', '-b', 'main')
  write(root, '.gitignore', 'node_modules/\ngoldens\nimg\nmedia\n.claude/\n')
  const hash = createHash('sha256').update('published').digest('hex')
  write(root, 'figures.lock', `# a comment\nimg/a.png 1x1 9 ${hash}\n`)
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'one')
  const dir = path.join(root, '.claude/worktrees/w')
  git(root, 'worktree', 'add', '-q', '-b', 'topic', dir)
  return { root, dir }
}

function sweep(root: string, opts = {}) {
  return sweepWorktrees({ root, live: [], now: later, ...opts })
}

test('removes a landed, clean, quiet worktree and its branch', () => {
  const { root, dir } = setup()
  write(dir, 'b', 'b')
  git(dir, 'add', 'b')
  git(dir, 'commit', '-qm', 'two')
  const sha = git(dir, 'rev-parse', 'HEAD')
  git(root, 'merge', '-q', '--ff-only', 'topic')
  write(dir, 'node_modules/x/index.js', '')
  expect(sweep(root)).toEqual([`removed w: topic was at ${sha}`])
  expect(existsSync(dir)).toBe(false)
  expect(git(root, 'branch', '--format=%(refname:short)')).toBe('main')
})

test.each<[string, (dir: string, root: string) => object | undefined]>([
  [
    'has commits main lacks',
    dir => {
      git(dir, 'commit', '-q', '--allow-empty', '-m', 'two')
      return undefined
    },
  ],
  [
    'has uncommitted files',
    dir => {
      write(dir, 'untracked', '')
      return undefined
    },
  ],
  [
    'process 1 (x) is in it',
    dir => ({
      live: [{ dir: path.join(dir, 'website'), who: 'process 1 (x)' }],
    }),
  ],
  ['used 0.0 hours ago', () => ({ now: Date.now() })],
  [
    'has the only copy of goldens/new.png',
    dir => {
      write(dir, 'goldens/new.png', 'new')
      return undefined
    },
  ],
  [
    'has the only copy of img/a.png',
    dir => {
      write(dir, 'img/a.png', 'recaptured')
      return undefined
    },
  ],
  [
    'has the only copy of goldens/same.png',
    (dir, root) => {
      write(root, 'goldens/same.png', 'old')
      write(dir, 'goldens/same.png', 'changed')
      return undefined
    },
  ],
  [
    'is locked',
    (dir, root) => {
      git(root, 'worktree', 'lock', dir)
      return undefined
    },
  ],
])('keeps one that %s', (reason, arrange) => {
  const { root, dir } = setup()
  const opts = arrange(dir, root)
  expect(sweep(root, opts)).toEqual([`kept w: ${reason}`])
  expect(existsSync(dir)).toBe(true)
  expect(git(root, 'branch', '--list', 'topic')).toContain('topic')
})

test('an ignored file the primary, the figure store or a site build has is no reason to keep one', () => {
  const { root, dir } = setup()
  write(root, 'goldens/same.png', 'same')
  write(dir, 'goldens/same.png', 'same')
  write(dir, 'img/a.png', 'published')
  // a card the site build crops from a figure
  write(dir, 'website/static/img/demo-figures/card.webp', 'crop')
  symlinkSync(path.join(root, 'goldens'), path.join(dir, 'media'))
  expect(sweep(root)[0]).toMatch(/^removed w/)
  expect(existsSync(path.join(root, 'goldens/same.png'))).toBe(true)
})

test('leaves the worktree it is told to keep, and any outside .claude/worktrees', () => {
  const { root, dir } = setup()
  const outside = `${root}-outside`
  git(root, 'worktree', 'add', '-q', '-b', 'release', outside)
  expect(sweep(root, { keep: [dir] })).toEqual([])
  expect(existsSync(dir) && existsSync(outside)).toBe(true)
})

function drop(root: string, target: string, opts = {}) {
  return dropWorktree({ root, target, cwd: root, live: [], ...opts })
}

function commit(dir: string, file: string) {
  write(dir, file, file)
  git(dir, 'add', file)
  git(dir, 'commit', '-qm', file)
  return git(dir, 'rev-parse', 'HEAD')
}

test('removes one whose commits are on main under other hashes', () => {
  const { root, dir } = setup()
  const sha = commit(dir, 'b')
  commit(root, 'c')
  git(root, 'cherry-pick', sha)
  // saved even so: git cherry calls a patch that differs in whitespace the same
  const ref = `refs/swept/w-${sha.slice(0, 10)}`
  expect(sweep(root)).toEqual([`removed w: its commits stay on ${ref}`])
  expect(git(root, 'rev-parse', ref)).toBe(sha)
  expect(git(root, 'branch', '--format=%(refname:short)')).toBe('main')
})

test('removes a quiet detached one and keeps the commit only it held', () => {
  const { root, dir } = setup()
  git(dir, 'checkout', '-q', '--detach')
  const sha = commit(dir, 'b')
  const ref = `refs/swept/w-${sha.slice(0, 10)}`
  expect(sweep(root)).toEqual([`removed w: its commits stay on ${ref}`])
  expect(git(root, 'rev-parse', ref)).toBe(sha)
})

test('drops an unlanded one just used, and the one inside it, keeping the branch', () => {
  const { root, dir } = setup()
  const sha = commit(dir, 'b')
  git(dir, 'worktree', 'add', '-q', '--detach', '.claude/worktrees/review')
  expect(drop(root, dir)).toEqual({
    ok: true,
    lines: [
      `removed w/.claude/worktrees/review: detached was at ${sha}`,
      'removed w: its commits stay on topic',
    ],
  })
  expect(existsSync(dir)).toBe(false)
  expect(git(root, 'rev-parse', 'topic')).toBe(sha)
})

test('drops nothing it would lose, and nothing it cannot find', () => {
  const { root, dir } = setup()
  write(dir, 'untracked', '')
  expect(drop(root, 'w')).toEqual({
    ok: false,
    lines: ['kept w: has uncommitted files'],
  })
  expect(drop(root, 'x').ok).toBe(false)
  expect(existsSync(dir)).toBe(true)
})

test('keeps one whose rebase stopped with edits autostashed', () => {
  const { root, dir } = setup()
  commit(dir, 'b')
  write(dir, 'b', 'edited')
  expect(() =>
    git(dir, 'rebase', '--autostash', '-x', 'false', 'HEAD~1'),
  ).toThrow()
  expect(git(dir, 'status', '--porcelain')).toBe('')
  const line = 'kept w: is partway through a rebase, merge or bisect'
  expect(sweep(root)).toEqual([line])
  expect(drop(root, 'w')).toEqual({ ok: false, lines: [line] })
})

test('a remote ref is no reason to leave a detached commit unsaved', () => {
  const { root, dir } = setup()
  git(dir, 'checkout', '-q', '--detach')
  const sha = commit(dir, 'b')
  git(root, 'update-ref', 'refs/remotes/origin/pr', sha)
  expect(sweep(root)[0]).toContain('refs/swept/w-')
})

test('a directory name git takes no ref by is still saved under one', () => {
  const { root } = setup()
  const dir = path.join(root, '.claude/worktrees/.a b..c')
  git(root, 'worktree', 'add', '-q', '--detach', dir)
  const sha = commit(dir, 'b')
  expect(drop(root, dir).ok).toBe(true)
  expect(
    git(root, 'for-each-ref', '--format=%(objectname)', 'refs/swept'),
  ).toBe(sha)
})

test.each(['--skip-worktree', '--assume-unchanged'])(
  'keeps one with an edit %s hides',
  flag => {
    const { root, dir } = setup()
    git(dir, 'update-index', flag, '.gitignore')
    write(dir, '.gitignore', 'edited')
    expect(drop(root, 'w').lines).toEqual([
      'kept w: tells git not to look at .gitignore',
    ])
  },
)

test('sees an untracked file a config hides', () => {
  const { root, dir } = setup()
  git(root, 'config', 'status.showUntrackedFiles', 'no')
  write(dir, 'new', '')
  expect(drop(root, 'w').lines).toEqual(['kept w: has uncommitted files'])
})

test('keeps the one a kept worktree is inside', () => {
  const { root, dir } = setup()
  write(root, '.git/info/exclude', 'build\n')
  const inner = path.join(dir, 'build/n')
  git(dir, 'worktree', 'add', '-q', '--detach', inner)
  write(inner, 'untracked', '')
  expect(sweep(root)).toEqual([
    'kept w/build/n: has uncommitted files',
    'kept w: holds the worktree build/n',
  ])
  expect(existsSync(path.join(inner, 'untracked'))).toBe(true)
})

test('drops only what is named, once, and not in use', () => {
  const { root, dir } = setup()
  git(root, 'worktree', 'add', '-q', '--detach', `${dir}/.claude/worktrees/n`)
  git(root, 'worktree', 'add', '-q', '--detach', `${root}/.claude/worktrees/n`)
  expect(drop(root, '', { cwd: dir }).ok).toBe(false)
  expect(drop(root, 'n', { cwd: dir }).lines[0]).toMatch(/give the path$/)
  expect(
    drop(root, dir, { live: [{ dir, who: 'session 1' }] }).lines,
  ).toContain('kept w: session 1 is in it')
  expect(existsSync(dir)).toBe(true)
  expect(existsSync(`${root}/.claude/worktrees/n`)).toBe(true)
})

test("reads a running session's latest directory from its transcript", () => {
  const home = mkdtempSync(path.join(tmpdir(), 'sweep-home-'))
  const session = (pid: number, id: string) => {
    write(
      home,
      `.claude2/sessions/${pid}.json`,
      JSON.stringify({ pid, sessionId: id, cwd: '/start' }),
    )
    write(
      home,
      `.claude2/projects/p/${id}.jsonl`,
      '{"cwd":"/repo"}\n{"cwd":"/repo/w"}\n{"type":"title"}\n',
    )
  }
  session(process.pid, 'live')
  // above the largest pid Linux gives out
  session(2 ** 22 + 1, 'ended')
  const agents = '.claude2/projects/p/live/subagents'
  write(home, `${agents}/agent-a.jsonl`, '{"cwd":"/repo/a"}\n')
  write(home, `${agents}/agent-old.jsonl`, '{"cwd":"/repo/old"}\n')
  const longAgo = Date.now() / 1000 - 7200
  utimesSync(path.join(home, agents, 'agent-old.jsonl'), longAgo, longAgo)
  expect(sessionDirs(home).map(s => s.dir)).toEqual([
    '/start',
    '/repo/w',
    '/repo/a',
  ])
  expect(sessionDirs(home, new Set([process.pid]))).toEqual([])
  write(home, '.claude2/sessions/1.json', '{"pid":')
  expect(() => sessionDirs(home)).toThrow()
})
