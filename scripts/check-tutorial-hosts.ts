// Asks each outside server the tutorials download from whether it answers, and
// writes the ones that do not to a status file. A tutorial shows a note once
// its server has missed three checks in a row
// (website/src/components/TutorialHostNotice.astro).
//
// links.yml's weekly sweep asks for every URL in the repo and is red most
// weeks. This asks one question per server and is red only when a server has
// been gone for a month, which is when to copy its files to jbrowse.org
// (mirror_tutorial_third_party_files.sh) or retire the page.
//
//   node scripts/check-tutorial-hosts.ts [--out status.json]
//
// .github/workflows/tutorial-hosts.yml runs it daily and uploads the file.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'

import {
  buildScripts,
  fences,
  longDown,
  nextStatus,
  tutorialHosts,
} from './tutorialHosts.ts'

import type { HostStatus } from './tutorialHosts.ts'

const STATUS_URL = 'https://jbrowse.org/demos/tutorial-status/hosts.json'
const GONE_DAYS = 30
const TRIES = 3
const { values } = parseArgs({ options: { out: { type: 'string' } } })

const repo = resolve(import.meta.dirname, '..')
const tutorials = join(repo, 'website/docs/tutorials')

function pageCode(markdown: string) {
  return [
    fences(markdown),
    ...buildScripts(markdown)
      .map(name => join(repo, 'scripts', name))
      .filter(file => existsSync(file))
      .map(file => readFileSync(file, 'utf8')),
  ].join('\n')
}

// Any reply below 500 is a server that is up: many refuse a script, or have no
// page at the address of a folder
async function answers(url: string) {
  try {
    const response = await fetch(url, {
      headers: { Range: 'bytes=0-0', 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(30_000),
    })
    await response.body?.cancel()
    return response.status < 500
  } catch {
    return false
  }
}

async function hostAnswers(host: string, urls: string[]) {
  const asked = urls.length ? urls.slice(0, TRIES) : [`https://${host}/`]
  for (let i = 0; i < TRIES; i++) {
    if (i > 0) {
      await sleep(10_000)
    }
    if (await answers(asked[i % asked.length]!)) {
      return true
    }
  }
  return false
}

async function readPrevious() {
  const response = await fetch(STATUS_URL, { cache: 'no-store' })
  if (response.ok) {
    return (await response.json()) as HostStatus
  }
  // the bucket answers 403 or 404 for a file that is not there yet
  if (response.status === 403 || response.status === 404) {
    return undefined
  }
  throw new Error(`${STATUS_URL} answered ${response.status}`)
}

const hosts = tutorialHosts(
  Object.fromEntries(
    readdirSync(tutorials)
      .filter(name => name.endsWith('.md') && name !== 'CLAUDE.md')
      .map(name => [
        `tutorials/${name.slice(0, -3)}`,
        pageCode(readFileSync(join(tutorials, name), 'utf8')),
      ]),
  ),
)
const [previous, results] = await Promise.all([
  readPrevious(),
  Promise.all(
    Object.entries(hosts).map(async ([host, { pages, urls }]) => ({
      host,
      pages,
      up: await hostAnswers(host, urls),
    })),
  ),
])
const down = results.filter(({ up }) => !up)
if (down.length > results.length / 2) {
  throw new Error(
    `${down.length} of ${results.length} servers did not answer, so this machine's network is at fault`,
  )
}
const status = nextStatus(
  previous,
  Object.fromEntries(down.map(({ host, pages }) => [host, pages])),
  new Date().toISOString(),
)
if (values.out) {
  writeFileSync(values.out, `${JSON.stringify(status, null, 2)}\n`)
}
console.log(
  `${results.length - down.length} of ${results.length} servers answer`,
)
for (const [host, { since, misses, pages }] of Object.entries(status.hosts)) {
  console.log(
    `${host}: no answer since ${since.slice(0, 10)} (${misses} checks)\n  ${pages.join('\n  ')}`,
  )
}
const gone = longDown(status, GONE_DAYS)
if (gone.length) {
  console.error(
    `\nGone for ${GONE_DAYS} days: ${gone.map(([host]) => host).join(', ')}. Copy the files their pages need to jbrowse.org, or retire the pages.`,
  )
  process.exitCode = 1
}
