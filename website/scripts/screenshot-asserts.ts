// The gates a capture has to pass before its PNG is allowed to exist, plus the
// debug dump every one of them leaves behind on the way out.
//
// They are separate checks rather than one because they fail for different
// reasons and a run has to say which: a view that never launched, a view that
// launched and drew nothing, a view still showing a spinner or an error, and a
// document that was swapped out from under the capture. Each one here is a
// figure that shipped wrong before it existed.
import fs from 'node:fs'
import path from 'node:path'

import { displayCensusInPage } from '@jbrowse/browser-test-utils'

import { decodeSpecUrl } from '../src/lib/spec-recipe/decode.ts'
import { debugDir } from './paths.ts'

import type { BrowserScreenshotSpec } from './screenshot-specs.ts'
import type { Page } from 'puppeteer'

// The view tree a spec asks for, read back out of its own `session=spec-…`
// query. Nested `views` (a synteny/dotplot/breakpoint view's panels) are kept,
// because a parent that launches with no panels is the same failure one level
// down. Specs with no session spec (the landing pages) declare nothing.
interface DeclaredView {
  type: string
  views: DeclaredView[]
}

function declaredSubviews(views: unknown): DeclaredView[] {
  return Array.isArray(views)
    ? views.map(v => {
        const view = (typeof v === 'object' && v !== null ? v : {}) as {
          type?: unknown
          views?: unknown
        }
        return {
          type: typeof view.type === 'string' ? view.type : 'view',
          views: declaredSubviews(view.views),
        }
      })
    : []
}

// A share link, an encoded snapshot or a bare config declares no session.
export function declaredSession(spec: BrowserScreenshotSpec) {
  return spec.mode === 'url' ? decodeSpecUrl(spec.url)?.spec : undefined
}

function declaredViews(spec: BrowserScreenshotSpec): DeclaredView[] {
  return declaredSubviews(declaredSession(spec)?.views)
}

// The semantic counterpart to the per-symptom checks below: a spec that asks for
// N views and ends up with fewer is broken however the app reported it — an
// error snackbar, a silent no-op, or nothing at all. Compares the spec's own
// declared view tree against the live `window.JBrowseSession`, which is the same
// model the annotation anchors resolve through.
//
// A floor, not an equality: an `actions` chain can legitimately OPEN a view (and
// nothing in the suite closes one), so extra views are fine while a missing one
// is not. Runs even under `allowUnsettled` — that opts out of "still loading",
// not out of "the view never existed".
export async function assertViewsPresent(
  page: Page,
  spec: BrowserScreenshotSpec,
) {
  const declared = declaredViews(spec)
  if (declared.length > 0) {
    const problems = await page.evaluate((want: DeclaredView[]) => {
      interface LiveView {
        views?: LiveView[]
      }
      const session = (
        window as unknown as { JBrowseSession?: { views?: LiveView[] } }
      ).JBrowseSession
      const found: { path: string; declared: number; actual: number }[] = []
      const walk = (
        wanted: DeclaredView[],
        live: LiveView[] | undefined,
        path: string,
      ) => {
        const actual = live ?? []
        if (actual.length < wanted.length) {
          found.push({ path, declared: wanted.length, actual: actual.length })
        }
        wanted.forEach((w, i) => {
          const child = actual[i]
          if (child && w.views.length > 0) {
            walk(w.views, child.views, `${path} > ${w.type}[${i}]`)
          }
        })
      }
      walk(want, session?.views, 'session')
      return found
    }, declared)
    if (problems.length > 0) {
      await debugDump(page, spec.name)
      const detail = problems
        .map(p => `${p.path}: declared ${p.declared}, got ${p.actual}`)
        .join(' | ')
      throw new Error(
        `spec declares views that the session does not have: ${detail}. ` +
          `A view that fails to launch leaves the capture blank or half-built ` +
          `— check the session spec's shape (panels belong under \`views\`).`,
      )
    }
  }
}

// Guard against capturing a view that rendered no content. The ViewContainer
// always renders its header chrome, so a screenshot with header-but-empty-body
// (e.g. a render regression) still "succeeds" and slips through review. A
// healthy view — including an import form — fills its body, so an empty body
// uniquely signals a broken render.
export async function assertViewsRendered(page: Page, name: string) {
  const emptyViews = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-testid^="view-container-"]',
      ),
    )
      .filter(c => {
        const body = c.lastElementChild
        return !body || body.childElementCount === 0
      })
      .map(c => c.dataset.testid ?? '?'),
  )
  if (emptyViews.length > 0) {
    await debugDump(page, name)
    throw new Error(`view(s) rendered blank: ${emptyViews.join(', ')}`)
  }
}

// What a frame can still show after `waitForFrame` passed: a "too much data"
// banner, which the gate reports without failing over; a multi-way lane or gutter
// reading "Failed to load" in a display that drew the rest; and bare status text
// ("Loading...") that carries no `data-busy`, so the gate cannot see it. A page
// with no session has no gate at all, and this is its only check. Errors,
// overlays and unpainted displays are the gate's. Opt out with `allowUnsettled`
// when the state IS the subject.
export async function assertRenderSettled(
  page: Page,
  spec: BrowserScreenshotSpec,
) {
  const { tooLarge } = await page.evaluate(displayCensusInPage)
  const failedLanes = await page.$$eval(
    '[data-testid^="multiway-lane-failed-"][title], [data-testid="multiway-gutter-failed"]',
    lanes => lanes.map(lane => lane.getAttribute('title') ?? 'a lane pair'),
  )
  const statusTexts = await page.evaluate(() => {
    // the whole own text, so a menu row ("Rendering mode") cannot match
    const status =
      /^(loading|rendering|computing|aligning)([.…]{1,3}|\s+\d{1,3}%)?$/i
    const found = new Set<string>()
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    )
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim()
      if (
        status.test(text) &&
        n.parentElement?.checkVisibility({
          opacityProperty: true,
          visibilityProperty: true,
        })
      ) {
        found.add(text)
      }
    }
    return [...found]
  })
  const problems = [
    ...tooLarge.map(d => `"too much data" banner on ${d.name}`),
    ...failedLanes.map(why => `lane failed to load: ${why}`),
    ...statusTexts.map(text => `status text "${text}"`),
  ]
  if (problems.length > 0) {
    await debugDump(page, spec.name)
    throw new Error(
      `capture not settled: ${problems.join(' | ')}. ` +
        'If this state is the intended subject, set allowUnsettled: true on the spec.',
    )
  }
}

// What the page looked like when a wait gave up. Both halves report their own
// failure rather than swallowing it, because a dump that is merely absent is the
// single most misleading thing this pipeline can produce: it used to print the
// path unconditionally, so a run announced a frame that was never written and
// the reader went looking in the app for a fault that was in the machine. An
// empty `debug text` plus no file means the renderer was gone — nothing about
// the figure, and no timeout will fix it.
export async function debugDump(page: Page, name: string) {
  const bodyText = await page
    .evaluate(() => document.body.innerText.substring(0, 800))
    .catch(() => undefined)
  if (page.isClosed()) {
    return
  }
  console.error(
    bodyText === undefined
      ? `    [${name}] debug text: <page unreachable>`
      : `    [${name}] debug text: ${bodyText.replaceAll(/\s+/g, ' ').trim()}`,
  )
  const debugPath = path.join(debugDir, `${name.replaceAll('/', '_')}.png`)
  try {
    fs.mkdirSync(debugDir, { recursive: true })
    fs.writeFileSync(debugPath, await page.screenshot())
    console.error(`    [${name}] debug screenshot: ${debugPath}`)
  } catch (e) {
    console.error(
      `    [${name}] no debug screenshot: ${e instanceof Error ? e.message : String(e)}`,
    )
  }
}

// Liveness token for assertSamePageAsReady below. Set once the page is ready,
// checked immediately before every screenshot.
const ALIVE_TOKEN = '__jbShotAlive'

export function markPageAlive(page: Page) {
  return page.evaluate(token => {
    Object.assign(window, { [token]: true })
  }, ALIVE_TOKEN)
}

// Fail if the document we readied is not the document we are about to shoot.
// A renderer crash or an app reload gives Chrome a brand-new frame, and the
// readiness waits happily pass on it a second time, so the capture lands on a
// bare "Loading" panel — that is how a blank whole-genome TCGA cohort frame
// got committed over a good one. The post-reload page is briefly
// indistinguishable from a slow first paint, so no other check catches it.
//
// A `window` token rather than the `framenavigated` event on purpose: JBrowse
// rewrites its own URL through history.replaceState as the session changes,
// which fires that event on every spec and would fail all of them. A
// same-document rewrite leaves the token in place; only a real document swap
// clears it.
export async function assertSamePageAsReady(
  page: Page,
  spec: BrowserScreenshotSpec,
) {
  const alive = await page.evaluate(token => token in window, ALIVE_TOKEN)
  if (!alive) {
    throw new Error(
      `page reloaded between readiness and capture (${spec.name}) — the renderer ` +
        `most likely crashed, so the frame being captured is a fresh, still-loading ` +
        `document rather than the view that was waited on. Nothing was written.`,
    )
  }
}
