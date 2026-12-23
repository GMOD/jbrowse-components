// Checks every fixture claim against a jbrowse-web build, in the page, the way
// `scripts/agent-evals/selfCheck.ts` grades a task: one headless Chromium, the
// bridge in `scripts/agent-evals/pageBridge.ts`, and `jb.getFeatures` for the
// data.
//
// Every verdict prints every number behind it, confirmations included: a
// confirmation is worth only as much as what it was derived from, which is why
// there is no quiet mode.
//
// Prereqs: `pnpm --filter @jbrowse/web build`. The hosted fixtures read
// jbrowse.org.
//
// Usage: node scripts/claim-check/run.ts [--build dir] [--filter id]

import path from 'node:path'
import { fileURLToPath } from 'node:url'

import puppeteer from 'puppeteer'

import { servePageBridge } from '../agent-evals/pageBridge.ts'
import { FIXTURES } from './fixtures.ts'
import { claimCheckBody, claimCheckBundle } from './pageBody.ts'

import type { Verdict } from './claim.ts'

function flag(name: string) {
  const at = process.argv.indexOf(name)
  return at === -1 ? undefined : process.argv[at + 1]
}

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')
const build = flag('--build') ?? path.join(root, 'products/jbrowse-web/build')
const filter = flag('--filter') ?? ''
const fixtures = FIXTURES.filter(f => f.claim.id.includes(filter))
if (fixtures.length === 0) {
  throw new Error(`no claim fixture has "${filter}" in its id`)
}

const bundle = await claimCheckBundle()
const bridge = await servePageBridge(build)
const browser = await puppeteer.launch({
  headless: true,
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
  args: ['--no-sandbox'],
})
const page = await browser.newPage()
await page.setViewport({ width: 1200, height: 800 })

const run = async (code: string) =>
  bridge.evaluate(code, {
    timeoutMs: 300_000,
    page: await bridge.waitForPage(120_000),
  })

// Fresh per fixture rather than per config: a setup writes a session track, and
// a later claim must not read one an earlier fixture left behind.
async function fresh(config: string, setup?: string) {
  await page.goto(`${bridge.url}?config=${encodeURIComponent(config)}`)
  await run(
    `for (let i = 0; i < 480 && !window.jb; i++) { await new Promise(r => setTimeout(r, 250)) }
     if (!window.jb) { throw new Error('the page never published window.jb') }
     return true`,
  )
  if (setup) {
    await run(setup)
  }
}

function lines(label: string, said: readonly string[]) {
  return said.map(text => `      ${label}: ${text}`)
}

let wrong = 0
try {
  for (const fixture of fixtures) {
    const { claim, expect } = fixture
    let answer: (Verdict & { id: string }) | undefined
    let failure: string | undefined
    try {
      await fresh(fixture.config, fixture.setup)
      answer = (await run(claimCheckBody(claim, bundle))) as Verdict & {
        id: string
      }
    } catch (e) {
      failure = String(e).slice(0, 600)
    }
    const got = answer?.verdict
    const ok = got === expect && !failure
    wrong += ok ? 0 : 1
    console.log(
      `${ok ? 'ok ' : 'BAD'} ${claim.id} ${got ?? 'threw'}${
        ok ? '' : ` (wanted ${expect})`
      }`,
    )
    console.log(`      says: ${claim.says}`)
    console.log(`      from: ${fixture.from}`)
    if (fixture.note) {
      console.log(`      note: ${fixture.note}`)
    }
    if (failure) {
      console.log(`      threw: ${failure}`)
    }
    for (const line of [
      ...lines('because', answer?.because ?? []),
      ...lines('cannot say', answer?.caveats ?? []),
      ...lines('rests on', answer?.assumes ?? []),
    ]) {
      console.log(line)
    }
    if (answer?.derived) {
      console.log(`      derived: ${JSON.stringify(answer.derived)}`)
    }
  }
} finally {
  await browser.close()
  bridge.close()
}
console.log(
  `${fixtures.length - wrong}/${fixtures.length} claims answered as expected`,
)
process.exitCode = wrong ? 1 : 0
