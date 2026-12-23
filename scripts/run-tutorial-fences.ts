// Runs the commands a tutorial prints in its body, each fence as printed, on
// small real inputs. run-tutorial-builds.ts covers "Reproduce it end to end";
// this covers the steps above it, which a reader runs on their own data.
//
// A page's test is scripts/tutorial-fences/<page>.sh: `check_*` functions that
// make a fence's inputs, run it and assert what it wrote (tutorial-fences/
// lib.sh). They run at once, each in its own directory. A bash or python fence
// no check runs or skips with a reason fails the page, so a new command needs a
// test. Network-bound, so it runs on ada.
//
// Run: node scripts/run-tutorial-fences.ts [--only page,page] [--env <prefix>]
//        [--out dir] [--timeout 20]
//
// `--env` is the tool environment scripts/tutorial-tools-env.ts builds.

import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'

import { runnableFences } from './tutorialFences.ts'

const repo = path.resolve(import.meta.dirname, '..')
const testsDir = path.join(repo, 'scripts', 'tutorial-fences')

const { values } = parseArgs({
  options: {
    only: { type: 'string' },
    env: { type: 'string' },
    out: {
      type: 'string',
      default: path.join(os.tmpdir(), 'jbrowse-tutorial-fences'),
    },
    timeout: { type: 'string', default: '20' },
  },
})

const pages = readdirSync(testsDir)
  .filter(f => f.endsWith('.sh') && f !== 'lib.sh')
  .map(f => f.replace(/\.sh$/, ''))
const only = values.only?.split(',')
const unknown = only?.filter(page => !pages.includes(page)) ?? []
if (unknown.length > 0) {
  throw new Error(
    `no scripts/tutorial-fences/<page>.sh for ${unknown.join(', ')}`,
  )
}

function readLines(file: string) {
  return existsSync(file)
    ? readFileSync(file, 'utf8').split('\n').filter(Boolean)
    : []
}

function runPage(page: string) {
  const fences = runnableFences(
    readFileSync(
      path.join(repo, 'website', 'docs', 'tutorials', `${page}.md`),
      'utf8',
    ),
  )
  const runDir = path.join(path.resolve(values.out), page)
  const fenceDir = path.join(runDir, 'fences')
  rmSync(runDir, { recursive: true, force: true })
  mkdirSync(fenceDir, { recursive: true })
  for (const { id, code, output } of fences) {
    writeFileSync(path.join(fenceDir, id), code)
    if (output !== undefined) {
      writeFileSync(path.join(fenceDir, `${id}.expected`), output)
    }
  }
  const started = Date.now()
  // timeout(1) stops the tools a check started too; spawnSync's own option stops
  // only the shell
  const { status, error } = spawnSync(
    'timeout',
    [
      `${values.timeout}m`,
      'bash',
      path.join(testsDir, 'lib.sh'),
      path.join(testsDir, `${page}.sh`),
    ],
    {
      cwd: runDir,
      stdio: 'inherit',
      env: {
        ...process.env,
        PATH: `${values.env ? `${path.resolve(values.env)}/bin:` : ''}${process.env.PATH}`,
        FENCE_DIR: fenceDir,
        REPO: repo,
      },
    },
  )
  const used = new Set(readLines(path.join(runDir, 'used')))
  const untested = fences.filter(f => !used.has(f.id))
  for (const { line, code } of untested) {
    console.error(`untested: ${page}.md:${line} ${code.split('\n')[0]}`)
  }
  for (const skipped of readLines(path.join(runDir, 'skipped'))) {
    console.log(`skipped: ${skipped}`)
  }
  const ok = status === 0 && untested.length === 0
  console.log(
    `${ok ? 'pass' : 'FAIL'} ${page}: ${fences.length} fences, ${Math.round((Date.now() - started) / 1000)}s${status === 124 ? ', timed out' : ''}${error ? `, ${error.message}` : ''} (${runDir})`,
  )
  return ok
}

const failed = (only ?? pages).filter(page => !runPage(page))
process.exitCode = failed.length > 0 ? 1 : 0
