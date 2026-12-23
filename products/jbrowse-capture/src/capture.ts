import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

import { assertValidAnnotations } from './annotationSpec.ts'
import { drawAnnotations } from './annotations.ts'
import { isBrowserConsoleNoise, launchBrowser } from './browser.ts'
import { resolveAgainstConfig, sessionAgainstConfig } from './catalog.ts'
import { assertImagePath } from './imagePath.ts'
import { assertSupportedInstance } from './instanceVersion.ts'
import { withPageErrors } from './pageErrors.ts'
import { DEFAULT_TIMEOUT } from './poll.ts'
import { waitForFrame, waitForJBrowseReady } from './ready.ts'
import {
  assemblyFromSession,
  savedSnapshot,
  trackIdsFromSession,
} from './session.ts'
import { sessionOverflowInPage, unfitTracksInPage } from './sessionOverflow.ts'
import { sessionSummaryInPage } from './sessionSummary.ts'
import { PUBLIC_INSTANCE, jbrowseUrl, trackIdOf } from './url.ts'

import type { Annotation } from './annotationOverlay.ts'
import type { LaunchOptions } from './browser.ts'
import type { ReadyOptions, ReadyReport } from './ready.ts'
import type { JBrowseUrlOptions } from './url.ts'
import type { Browser, Page } from 'puppeteer'

export interface OpenOptions
  extends JBrowseUrlOptions, ReadyOptions, LaunchOptions {
  width?: number
  height?: number
  /** Device pixel ratio. Default 2, the density a figure usually wants. */
  dpr?: number
  /** Called with each page console message that is not known GPU noise, each uncaught page error, and each failed or HTTP 4xx/5xx request. */
  onConsole?: (text: string) => void
}

export interface OpenResult extends ReadyReport {
  browser: Browser
  page: Page
  url: string
}

async function prepareOpen(options: OpenOptions) {
  const {
    width = 1400,
    height = 900,
    dpr = 2,
    headless,
    executablePath,
    args,
    onConsole,
    timeout = DEFAULT_TIMEOUT,
    trackIds,
    ...given
  } = options
  const [urlOptions] = await Promise.all([
    resolveAgainstConfig(given),
    assertSupportedInstance(given.instance ?? PUBLIC_INSTANCE),
  ])
  // named, so the header carries no timestamp that differs on every capture
  const url = jbrowseUrl({
    ...urlOptions,
    sessionName: urlOptions.sessionName ?? 'Screenshot',
  })
  const { spec, session, assembly, genome, tracks } = urlOptions
  const opens = spec ?? (session && savedSnapshot(session))
  const expected = !opens
    ? { assembly: assembly ?? genome, trackIds: tracks?.map(trackIdOf) }
    : given.comparative
      ? {
          assembly: assemblyFromSession(opens),
          trackIds: trackIdsFromSession(opens),
        }
      : await sessionAgainstConfig(urlOptions, opens)
  return {
    url,
    viewport: { width, height, deviceScaleFactor: dpr },
    onConsole,
    timeout,
    ready: {
      ...options,
      assembly: expected.assembly,
      trackIds: trackIds ?? expected.trackIds,
    },
  }
}

async function openPage(
  browser: Browser,
  {
    url,
    viewport,
    onConsole,
    timeout,
    ready,
  }: Awaited<ReturnType<typeof prepareOpen>>,
) {
  // a window each: a tab behind another stops painting, and a batch has
  // several pages open
  const page = await browser.newPage({ type: 'window' })
  const contextLosses: string[] = []
  const pageErrors = new Set<string>()
  const ignoredSettings = new Set<string>()
  try {
    await page.setViewport(viewport)
    page.on('console', msg => {
      const text = msg.text()
      if (text.includes('context LOST')) {
        contextLosses.push(text)
      }
      // a setting the app does not know or cannot read, which it only logs
      if (/: loading (without|the default)/.test(text)) {
        ignoredSettings.add(text)
      }
      if (msg.type() === 'error' && !isBrowserConsoleNoise(text)) {
        pageErrors.add(text)
      }
      if (onConsole && !isBrowserConsoleNoise(text)) {
        onConsole(text)
      }
    })
    page.on('pageerror', error => {
      pageErrors.add(error instanceof Error ? error.message : String(error))
      onConsole?.(`uncaught ${error instanceof Error ? error.stack : error}`)
    })
    if (onConsole) {
      page.on('requestfailed', request => {
        const reason = request.failure()?.errorText
        if (reason !== 'net::ERR_ABORTED') {
          onConsole(`request failed: ${request.url()} (${reason})`)
        }
      })
      page.on('response', response => {
        if (response.status() >= 400) {
          onConsole(`HTTP ${response.status()}: ${response.url()}`)
        }
      })
    }
    // an app streaming track data may never reach networkidle; the session
    // gate is the signal that it is up
    const response = await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout,
    })
    // 304: a page after the first in a batch comes from the shared cache
    if (response && !response.ok() && response.status() !== 304) {
      throw new Error(
        `${url} answered HTTP ${response.status()}. Check --instance.`,
      )
    }
    const report = await waitForJBrowseReady(page, ready).catch(
      (error: unknown) => {
        throw withPageErrors(error, pageErrors)
      },
    )
    const lossesAtReady = contextLosses.length
    const contextLossesSinceReady = () =>
      contextLosses
        .slice(lossesAtReady)
        .map(text => `the page logged "${text}"`)
    return {
      page,
      url,
      report: { ...report, notices: [...report.notices, ...ignoredSettings] },
      contextLossesSinceReady,
    }
  } catch (error) {
    await page.close().catch(() => {})
    throw error
  }
}

/**
 * Launch a browser, open a JBrowse session, and wait until it has rendered.
 * The caller owns the returned browser and must close it. The assembly and
 * tracks asked for become the session gate's expectations unless `trackIds`
 * names others.
 */
export async function openJBrowse(
  options: OpenOptions = {},
): Promise<OpenResult> {
  const prepared = await prepareOpen(options)
  const browser = await launchBrowser(options)
  try {
    const { page, url, report } = await openPage(browser, prepared)
    return { browser, page, url, ...report }
  } catch (error) {
    await browser.close().catch(() => {})
    throw error
  }
}

export interface CaptureOptions extends OpenOptions {
  /**
   * Image path to write, `.png`, `.jpg`/`.jpeg` or `.webp`. Omit to get the PNG
   * buffer back and write it yourself.
   */
  out?: string
  /**
   * Capture every view rather than the viewport: the viewport grows by however
   * far the session runs past it, and the frame is waited for again.
   */
  fullPage?: boolean
  /**
   * Callouts drawn over the settled view before the screenshot, in the shape
   * the JBrowse docs figures use: arrows, boxes, labels and badges, each
   * anchored to a locus, a graph node, a dotplot cell or an element.
   */
  annotations?: Annotation[]
}

export interface CaptureResult extends ReadyReport {
  url: string
  image: Uint8Array
  /**
   * What `jb.sessionSummary()` answered just before the screenshot: each view
   * with its visible region and height, and each track with its display,
   * height and any phase, error or notice. Undefined on a page that publishes
   * no `window.jb`.
   */
  session: unknown
}

function assertCapturable({ out, annotations }: CaptureOptions) {
  if (annotations) {
    assertValidAnnotations(annotations)
  }
  if (out) {
    assertImagePath(out)
    mkdirSync(dirname(out), { recursive: true })
  }
}

async function shoot(
  {
    page,
    report: opened,
    contextLossesSinceReady,
  }: Awaited<ReturnType<typeof openPage>>,
  { out, fullPage = false, annotations, ...openOptions }: CaptureOptions,
) {
  let report = opened
  // the image grows to the tracks here, so they keep the heights they ask for
  if (fullPage && (await page.evaluate(unfitTracksInPage))) {
    report = await waitForFrame(page, openOptions)
  }
  const overflow = await page.evaluate(sessionOverflowInPage)
  const viewport = page.viewport()
  if (fullPage && viewport && overflow > 0) {
    await page.setViewport({
      ...viewport,
      height: viewport.height + overflow,
    })
    report = await waitForFrame(page, openOptions)
  }
  if (annotations?.length) {
    await drawAnnotations(page, annotations)
  }
  const session = await page.evaluate(sessionSummaryInPage)
  const image = await page.screenshot({ path: out })
  return {
    image,
    session,
    ...report,
    notices: [
      ...new Set([...opened.notices, ...report.notices]),
      ...(!fullPage && overflow > 0
        ? [
            `${overflow}px of the session is below the image: pass fullPage (--fullPage) or a greater height to show it`,
          ]
        : []),
      ...contextLossesSinceReady(),
    ],
  }
}

/**
 * Open a JBrowse session, wait for it to render, screenshot it, and close the
 * browser.
 */
export async function captureJBrowse(
  options: CaptureOptions = {},
): Promise<CaptureResult> {
  assertCapturable(options)
  const prepared = await prepareOpen(options)
  const browser = await launchBrowser(options)
  try {
    const opened = await openPage(browser, prepared)
    return { url: opened.url, ...(await shoot(opened, options)) }
  } finally {
    await browser.close().catch(() => {})
  }
}

export interface BatchOptions extends LaunchOptions {
  /** Pages open at once. Default 4. */
  concurrency?: number
  /** Called as each capture finishes, in completion order. */
  onResult?: (result: BatchResult, index: number) => void
}

export type BatchResult = { out?: string; ms: number } & (
  | ({ ok: true } & CaptureResult)
  | { ok: false; error: Error }
)

/**
 * Screenshot many sessions from one browser, each on a page of its own that is
 * closed after its screenshot. A failed capture is reported in its result and
 * the rest carry on; a browser that died is relaunched for the captures left.
 * Results come back in the order of `captures`.
 */
export async function captureBatch(
  captures: CaptureOptions[],
  { concurrency = 4, onResult, ...launch }: BatchOptions = {},
): Promise<BatchResult[]> {
  const outs = new Set<string>()
  for (const { out } of captures) {
    if (out) {
      const path = resolve(out)
      if (outs.has(path)) {
        throw new Error(`two captures write the same image, "${out}"`)
      }
      outs.add(path)
    }
  }
  for (const capture of captures) {
    assertCapturable(capture)
  }
  const results: BatchResult[] = []
  let browser: Promise<Browser> | undefined
  // chained, so workers that find no live browser share one launch
  const liveBrowser = () => {
    const launched = () => launchBrowser(launch)
    browser = browser
      ? browser.then(b => (b.connected ? b : launched()), launched)
      : launched()
    return browser
  }
  let next = 0
  const worker = async () => {
    while (next < captures.length) {
      const index = next++
      const capture = captures[index]!
      const start = performance.now()
      let result: BatchResult
      let page: Page | undefined
      try {
        const prepared = await prepareOpen(capture)
        const opened = await openPage(await liveBrowser(), prepared)
        page = opened.page
        result = {
          ok: true,
          out: capture.out,
          url: opened.url,
          ...(await shoot(opened, capture)),
          ms: performance.now() - start,
        }
      } catch (error) {
        result = {
          ok: false,
          out: capture.out,
          error: error instanceof Error ? error : new Error(String(error)),
          ms: performance.now() - start,
        }
      } finally {
        await page?.close().catch(() => {})
      }
      results[index] = result
      onResult?.(result, index)
    }
  }
  try {
    await Promise.all(
      Array.from({ length: Math.min(concurrency, captures.length) }, worker),
    )
  } finally {
    const launched = await browser?.catch(() => undefined)
    await launched?.close().catch(() => {})
  }
  return results
}
