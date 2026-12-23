// Walks each in-app tour the way a reader would, against the local jbrowse-web
// build: acts where the app's own ring is, and expects the tour to move on.
// A renamed menu item or a control that lost its selector fails here by step,
// with no camera running.
//
//   node scripts/rehearse-tours.ts                      every tour
//   node scripts/rehearse-tours.ts --filter ui/         the ones whose name matches
//   node scripts/rehearse-tours.ts --shots /tmp/tours   a PNG of each step
//   node scripts/rehearse-tours.ts --port 3391
//   node scripts/rehearse-tours.ts --ci                 a tour that fetched from a
//                                                       server we do not run is
//                                                       reported, never failed
//
// --ci is what keeps this off somebody else's uptime: a tour over a hosted UCSC
// hub pulls from hgdownload, which stalls often enough to fail a step that is
// not broken. Such a tour still runs and still reports, and it starts gating
// the day its data is mirrored onto jbrowse.org.
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'

import { parseTour } from '../../products/jbrowse-web/src/tour/tour.ts'
import {
  videoFrames,
  videoLiveRefs,
  videoTours,
} from '../src/lib/liveLinks.generated.ts'
import { withHarness } from './dev-harness.ts'
import { thirdPartyHost } from './our-hosts.ts'

import type { TourStep } from '../../products/jbrowse-web/src/tour/tour.ts'
import type { KeyInput, Page } from 'puppeteer'

declare global {
  interface Window {
    jb?: { waitReady: (timeoutMs: number) => Promise<unknown> }
  }
}

const { values } = parseArgs({
  options: {
    filter: { type: 'string' },
    shots: { type: 'string' },
    port: { type: 'string', default: '3391' },
    ci: { type: 'boolean', default: false },
  },
})
const port = Number(values.port)
const STEP_TIMEOUT = 60000
// A hosted config's page analytics: third-party, and no tour's step waits on it.
const ANALYTICS = new Set([
  'www.google-analytics.com',
  'www.googletagmanager.com',
])
const CARD = '[data-testid="tour-card"]'
const RING = '[data-testid="tour-ring"]'

const ringCentres = (page: Page) =>
  page.$$eval(RING, rings =>
    rings.map(ring => {
      const r = ring.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    }),
  )

const atStep = (page: Page, step: string) =>
  page.waitForFunction(
    (card, want) =>
      document.querySelector<HTMLElement>(card)?.dataset.tourStep === want,
    { timeout: STEP_TIMEOUT },
    CARD,
    step,
  )

async function act(page: Page, step: TourStep) {
  if (step.type === 'press') {
    await page.keyboard.press(step.key as KeyInput)
  } else {
    const wanted = step.type === 'drag' ? 2 : 1
    await page.waitForFunction(
      (ring, n) => document.querySelectorAll(ring).length === n,
      { timeout: STEP_TIMEOUT },
      RING,
      wanted,
    )
    const [at, to] = await ringCentres(page)
    if (!at) {
      throw new Error('the ring went away before it could be acted on')
    } else if (step.type === 'drag') {
      await page.mouse.move(at.x, at.y)
      await page.mouse.down()
      await page.mouse.move(to?.x ?? at.x, to?.y ?? at.y, { steps: 12 })
      await page.mouse.up()
    } else if (step.type === 'hover') {
      await page.mouse.move(at.x, at.y)
    } else if (step.type === 'type') {
      await page.mouse.click(at.x, at.y)
      await page.keyboard.down('Control')
      await page.keyboard.press('a')
      await page.keyboard.up('Control')
      // a tab or a newline typed as a key leaves the field or submits it
      await (/[\t\n]/.test(step.value)
        ? page.keyboard.sendCharacter(step.value)
        : page.keyboard.type(step.value))
    } else {
      await page.mouse.click(at.x, at.y, {
        button: step.type === 'rightclick' ? 'right' : 'left',
      })
    }
  }
}

async function rehearse(name: string, json: string, outside: Set<string>) {
  const tour = parseTour(json)
  if (!tour) {
    throw new Error('the app cannot read this tour')
  }
  const frame = videoFrames[name] ?? { width: 1500, height: 800 }
  const shotDir = values.shots
    ? path.join(values.shots, name.replaceAll('/', '_'))
    : undefined
  if (shotDir) {
    mkdirSync(shotDir, { recursive: true })
  }
  const shot = async (page: Page, label: string) => {
    if (shotDir) {
      await page.screenshot({ path: path.join(shotDir, `${label}.png`) })
    }
  }
  return withHarness(
    { port, viewport: { ...frame, deviceScaleFactor: 1 } },
    async ({ page }) => {
      page.on('request', request => {
        // `hostname`, since the local server's port is not part of who runs it
        const { hostname, pathname } = new URL(request.url())
        const other = request.url().startsWith('http')
          ? thirdPartyHost(hostname, pathname)
          : undefined
        if (other && !ANALYTICS.has(other)) {
          outside.add(other)
        }
      })
      await page.goto(
        `http://localhost:${port}/${videoLiveRefs[name]}&tour=${encodeURIComponent(json)}`,
      )
      for (const [i, step] of tour.steps.entries()) {
        const where = `step ${i + 1} of ${tour.steps.length} (${step.type} ${
          'text' in step && step.text
            ? step.text
            : 'selector' in step && step.selector
              ? step.selector
              : ''
        })`
        try {
          await atStep(page, String(i))
          // a patient reader: the video waits for the app before each step too
          await page.evaluate(() => window.jb?.waitReady(120_000))
          if (step.type !== 'press') {
            await page.waitForSelector(RING, { timeout: STEP_TIMEOUT })
          }
          await shot(page, String(i + 1).padStart(2, '0'))
          await act(page, step)
          await atStep(page, i + 1 < tour.steps.length ? String(i + 1) : 'done')
        } catch (error) {
          await shot(page, `${String(i + 1).padStart(2, '0')}-stuck`)
          const seen = await page.evaluate(
            (card, selector) => ({
              card: document.querySelector(card)?.textContent,
              matches: selector
                ? [...document.querySelectorAll(selector)].map(el => {
                    const r = el.getBoundingClientRect()
                    return `${Math.round(r.width)}x${Math.round(r.height)}`
                  })
                : undefined,
            }),
            CARD,
            'selector' in step && !step.selector?.includes('::')
              ? step.selector
              : undefined,
          )
          throw new Error(`${where}: ${error} ${JSON.stringify(seen)}`, {
            cause: error,
          })
        }
      }
      if (shotDir) {
        // the last step can start a fetch or a clustering run
        await page.evaluate(() => window.jb?.waitReady(120_000))
      }
      await shot(page, 'done')
    },
  )
}

const tours = Object.entries(videoTours).filter(
  ([name]) => !values.filter || name.includes(values.filter),
)
// One more try for a tour that only talks to our own hosts, since a loaded
// runner can miss a step's timeout once without the tour being wrong.
async function walks(name: string, json: string, outside: Set<string>) {
  try {
    await rehearse(name, json, outside)
    return undefined
  } catch (first) {
    if (outside.size > 0) {
      return first
    }
    try {
      await rehearse(name, json, outside)
      return undefined
    } catch (second) {
      return second
    }
  }
}

const failures: string[] = []
const ungated: string[] = []
for (const [name, json] of tours) {
  const outside = new Set<string>()
  const error = await walks(name, json, outside)
  if (!error) {
    console.log(`✓ ${name}`)
  } else if (values.ci && outside.size > 0) {
    ungated.push(name)
    console.log(
      `~ ${name}: not gated, it fetches from ${[...outside].sort().join(', ')}: ${error}`,
    )
  } else {
    failures.push(name)
    console.log(`✗ ${name}: ${error}`)
  }
}
console.log(
  `\n${tours.length - failures.length - ungated.length} of ${tours.length} tours walk${
    ungated.length > 0
      ? `, ${ungated.length} failed on data from a server we do not run`
      : ''
  }`,
)
process.exit(failures.length > 0 ? 1 : 0)
