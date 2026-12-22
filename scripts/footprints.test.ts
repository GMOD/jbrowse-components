import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const repo = path.resolve(__dirname, '..')
const { readFootprints, writeFootprint } =
  require('../config/jest/footprints.cjs') as {
    readFootprints: (
      cacheDirectory: string,
      checkoutRoots: string[],
    ) => Map<string, { files: Set<string>; partial: boolean }>
    writeFootprint: (
      config: { rootDir: string; cacheDirectory: string },
      testPath: string,
      seen: string[],
      full: boolean,
    ) => void
  }

const first = "it('first', () => { require('./a.js') })\n"
const second = "it('second', () => { require('./b.js') })\n"
const red = "it('red', () => { throw new Error('red') })\n"

let checkout: string
let cacheDirectory: string

beforeEach(() => {
  checkout = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), 'footprints-')),
  )
  cacheDirectory = path.join(checkout, 'cache')
  write({ 'package.json': '{}', 'a.js': '', 'b.js': '' })
})
afterEach(() => {
  fs.rmSync(checkout, { recursive: true })
})

function write(files: Record<string, string>) {
  for (const [name, text] of Object.entries(files)) {
    fs.writeFileSync(path.join(checkout, name), text)
  }
}

// The real runner over plain-JS suites, so a jest upgrade that moves the state
// `ranInFull` reads fails here
function runJest(suites: Record<string, string>, ...args: string[]) {
  write(suites)
  const { stderr } = spawnSync(
    process.execPath,
    [
      path.join(repo, 'node_modules/jest/bin/jest.js'),
      '--config',
      JSON.stringify({
        rootDir: checkout,
        cacheDirectory,
        testEnvironment: 'node',
        transform: {},
        watchman: false,
        runtime: path.join(repo, 'config/jest/footprintRuntime.cjs'),
      }),
      ...args,
    ],
    { cwd: checkout, encoding: 'utf8' },
  )
  expect(stderr).toMatch(/^Tests: /m)
  return Object.fromEntries(
    [...readFootprints(cacheDirectory, [checkout])].map(
      ([test, { files, partial }]) => [
        test,
        {
          loads: ['a.js', 'b.js'].filter(f => files.has(f)).join(' '),
          partial,
        },
      ],
    ),
  )
}

test('only a run that finishes every test records in full', () => {
  expect(
    runJest({
      'green.test.js': `describe('nested', () => { ${first} })\n${second}`,
      'red.test.js': `${first}${red}`,
      'only.test.js': `${first.replace('it(', 'it.only(')}${second}`,
      'skip.test.js': `${first}${second.replace('it(', 'it.skip(')}`,
      'hook.test.js': `beforeAll(() => { throw new Error('hook') })\n${first}`,
      'crash.test.js': `require('./a.js')\nthrow new Error('crash')\n${second}`,
    }),
  ).toEqual({
    'green.test.js': { loads: 'a.js b.js', partial: false },
    'red.test.js': { loads: 'a.js', partial: true },
    'only.test.js': { loads: 'a.js', partial: true },
    'skip.test.js': { loads: 'a.js', partial: true },
    'hook.test.js': { loads: '', partial: true },
    'crash.test.js': { loads: 'a.js', partial: true },
  })
}, 60_000)

test('a partial run keeps what a full one recorded, and a full one narrows it', () => {
  const both = { 'x.test.js': `${first}${second}` }
  const full = { 'x.test.js': { loads: 'a.js b.js', partial: false } }
  expect(runJest(both)).toEqual(full)
  expect(runJest(both, '-t', 'first')).toEqual(full)
  expect(runJest({ 'x.test.js': `${first}${red}` })).toEqual(full)
  expect(runJest({ 'x.test.js': first })).toEqual({
    'x.test.js': { loads: 'a.js', partial: false },
  })
}, 60_000)

// The primary's record can predate an import the worktree's branch added
test('a worktree that ran a suite only in part does not take the primary at its word', () => {
  const [worktree, primary] = ['/worktree', '/primary']
  const record = (rootDir: string, file: string, full: boolean) => {
    writeFootprint(
      { rootDir, cacheDirectory },
      `${rootDir}/x.test.js`,
      [`${rootDir}/${file}`],
      full,
    )
  }
  const read = () =>
    readFootprints(cacheDirectory, [worktree, primary]).get('x.test.js')
  record(primary, 'a.js', true)
  expect(read()).toEqual({ files: new Set(['a.js']), partial: false })
  record(worktree, 'b.js', false)
  expect(read()).toEqual({ files: new Set(['a.js', 'b.js']), partial: true })
})
