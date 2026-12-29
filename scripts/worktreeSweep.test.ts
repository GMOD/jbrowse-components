import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { quietHours, sessionDirs, sweepWorktrees } from './worktreeSweep.ts'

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
  return sweepWorktrees({ root, liveDirs: [], now: later, ...opts })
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
    'a running process or Claude session is in it',
    dir => ({ liveDirs: [path.join(dir, 'website')] }),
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
  expect(sessionDirs(home)).toEqual(['/start', '/repo/w'])
})
