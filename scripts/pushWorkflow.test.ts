import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const jobs = readFileSync(
  path.join(__dirname, '../.github/workflows/push.yml'),
  'utf8',
)
  .split('\njobs:\n')[1]!
  .split(/^(?= {2}[\w-]+:$)/m)
  .flatMap(text => {
    const name = /^ {2}([\w-]+):\n/.exec(text)?.[1]
    const needs: string = /^ {4}needs:(.*(?:\n {6}.*)*)/m.exec(text)?.[1] ?? ''
    return name
      ? [{ name, needs: [...needs.matchAll(/[\w-]*\w/g)].map(m => m[0]) }]
      : []
  })

// A job promote does not wait for can fail while main moves past it.
test('main moves only after every job that does not itself wait for promote', () => {
  const gates = jobs.filter(
    j => j.name !== 'promote' && !j.needs.includes('promote'),
  )
  expect(gates.length).toBeGreaterThan(15)
  expect(jobs.find(j => j.name === 'promote')!.needs.toSorted()).toEqual(
    gates.map(j => j.name).toSorted(),
  )
})

// Runs the release gate's script with a green Push run and one answer per poll
// for where the tagged commit sits against main. Each wait lasts an hour.
function runGate(compareStatuses: string[]) {
  const script = readFileSync(
    path.join(__dirname, '../.github/actions/require-push-ci/action.yml'),
    'utf8',
  ).split('      run: |\n')[1]!
  const bin = mkdtempSync(path.join(tmpdir(), 'require-push-ci-'))
  const stub = (name: string, body: string) => {
    writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 })
  }
  writeFileSync(path.join(bin, 'answers'), `${compareStatuses.join('\n')}\n`)
  writeFileSync(path.join(bin, 'waits'), '')
  stub('sleep', `echo >>${bin}/waits`)
  stub('date', `echo $(( $(wc -l <${bin}/waits) * 3600 ))`)
  stub(
    'gh',
    `case "$*" in
  *compare/main...abc*) sed -n "$(( $(wc -l <${bin}/waits) + 1 ))p" ${bin}/answers ;;
  *) echo 'true completed success' ;;
esac`,
  )
  const { status } = spawnSync('bash', ['-c', script], {
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      GH_REPO: 'o/r',
      SHA: 'abc',
      TAG: 'v1.0.0',
      TIMEOUT_MINUTES: '90',
    },
  })
  rmSync(bin, { recursive: true })
  return status
}

test('a tag is released only once its commit is on main, however green it is', () => {
  expect(runGate(['identical'])).toBe(0)
  expect(runGate(['behind'])).toBe(0)
  expect(runGate(['ahead', 'identical'])).toBe(0)
  expect(runGate(['ahead', 'ahead', 'ahead'])).toBe(1)
  expect(runGate([])).toBe(1)
})
