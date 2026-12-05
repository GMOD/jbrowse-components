import { nativeImage } from 'electron'

import { createQueue } from '../util.ts'
import {
  SCREENSHOT_WAIT_MAX_MS,
  SCREENSHOT_WAIT_MS,
  relayBudget,
} from './budgets.ts'
import { resultFields } from './stdioServer.ts'

import type { BridgeToolResult } from './stdioServer.ts'
import type { BrowserWindow, Rectangle } from 'electron'

const PAINT_WAIT_MS = 10_000
const MEASURE_WAIT_MS = 30_000
const SCALE_MIN = 0.1
const SCALE_MAX = 4

type Relay = (
  tool: string,
  args: Record<string, unknown>,
  timeoutMs?: number,
) => Promise<BridgeToolResult>

// what the renderer's `measure` answers: the element's viewport box plus the
// page's scroll offset, so the box can be re-addressed in document space
export interface Measured extends Rectangle {
  scrollX: number
  scrollY: number
}

export function isRect(value: unknown): value is Rectangle {
  return (
    typeof value === 'object' &&
    value !== null &&
    ['x', 'y', 'width', 'height'].every(
      k => typeof (value as Record<string, unknown>)[k] === 'number',
    )
  )
}

export function isMeasured(value: unknown): value is Measured {
  return (
    isRect(value) &&
    typeof (value as Measured).scrollX === 'number' &&
    typeof (value as Measured).scrollY === 'number'
  )
}

export function documentRect(measured: Measured): Rectangle {
  return {
    x: measured.x + measured.scrollX,
    y: measured.y + measured.scrollY,
    width: measured.width,
    height: measured.height,
  }
}

/**
 * The crop box in integer coordinates inside the page — a CSS rect off the
 * renderer is fractional and may hang past the edge.
 *
 * A box that misses the page entirely is refused rather than clamped. Clamping
 * it produced a 1px sliver under a `cropped` field naming the box that was
 * asked for, so a stale rect answered with a picture of nothing and said
 * nothing about why.
 */
export function cropTo(
  rect: Rectangle,
  bounds: Rectangle,
): { rect?: Rectangle; error?: string } {
  const x = Math.max(0, Math.floor(rect.x))
  const y = Math.max(0, Math.floor(rect.y))
  const width = Math.min(Math.ceil(rect.width), bounds.width - x)
  const height = Math.min(Math.ceil(rect.height), bounds.height - y)
  return width < 1 || height < 1
    ? {
        error: `the crop box ${JSON.stringify(rect)} falls outside the ${bounds.width}x${bounds.height} page — a view's box comes from jb.sessionSummary() and a selector, and a scrolled page moves it`,
      }
    : { rect: { x, y, width, height } }
}

export function pngSize(png: Buffer) {
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) }
}

export function requestedScale(value: unknown) {
  return typeof value === 'number' && value > 0
    ? Math.min(Math.max(value, SCALE_MIN), SCALE_MAX)
    : 1
}

/**
 * The image resized to `scale` pixels per CSS pixel of the box captured.
 *
 * The two capture routes answer at different densities — `capturePage` in
 * device pixels, the devtools clip in CSS pixels — so one session screenshot at
 * two sizes on a 2x display, and the conformance check comparing the two
 * heights only passed because dev and CI run at 1x. Measured against the CSS
 * box that was asked for rather than trusted, so `scale` means the same thing
 * whatever the display does. Capping it at 1 by default also stops a retina
 * capture spending four times the bytes on detail every client resizes away.
 */
function atScale(png: Buffer, cssWidth: number, scale: number) {
  const wanted = Math.max(1, Math.round(cssWidth * scale))
  return pngSize(png).width === wanted
    ? png
    : nativeImage
        .createFromBuffer(png)
        .resize({ width: wanted, quality: 'best' })
        .toPNG()
}

// A selector measures where the element sits in the VIEWPORT; the full-page
// capture is addressed in document coordinates, so a scrolled page has the
// renderer's scroll offset added back.
async function cropRect(
  args: Record<string, unknown>,
  bounds: Rectangle,
  inDocument: boolean,
  relay: Relay,
): Promise<{ rect?: Rectangle; error?: string }> {
  const selector = typeof args.selector === 'string' ? args.selector : ''
  if (selector) {
    const measured = await relay('measure', { selector }, MEASURE_WAIT_MS)
    if (measured.error !== undefined) {
      return { error: measured.error }
    }
    if (!isMeasured(measured.result)) {
      return { error: 'the page did not report a rectangle for the selector' }
    }
    const rect = inDocument ? documentRect(measured.result) : measured.result
    return cropTo(rect, bounds)
  }
  return isRect(args.rect) ? cropTo(args.rect, bounds) : {}
}

interface CapturedImage {
  data: Buffer
  rect?: Rectangle
  page?: { width: number; height: number }
  warning?: string
  // the settle taken after the viewport grew to the document
  settle?: BridgeToolResult
}

// Each list is handed over once, so the settle a full-page capture takes after
// growing the viewport drains what arrived since the first one.
const DELIVERED_ONCE = ['notifications', 'pageErrors']

/**
 * The settle a full-page capture reports: the one taken after the viewport grew
 * describes the page as captured, so its state replaces the first's (an
 * `offscreen` the grown page no longer has included), and the lists each
 * settle delivers only once are joined from both, page errors folded.
 */
export function mergeSettles(
  first: BridgeToolResult,
  grown: BridgeToolResult | undefined,
): BridgeToolResult {
  if (!grown || grown.error !== undefined) {
    return first
  }
  if (first.error !== undefined) {
    return grown
  }
  const before = resultFields(first.result)
  const after = resultFields(grown.result)
  const joined = DELIVERED_ONCE.flatMap(key => {
    const list = [before[key], after[key]].flatMap(v =>
      Array.isArray(v) ? v : [],
    )
    return list.length
      ? [[key, key === 'pageErrors' ? foldPageErrors(list) : list] as const]
      : []
  })
  return { result: { ...after, ...Object.fromEntries(joined) } }
}

interface PageErrorEntry {
  source: string
  message: string
  count?: unknown
}

function isPageError(value: unknown): value is PageErrorEntry {
  return (
    typeof value === 'object' &&
    value !== null &&
    'source' in value &&
    typeof value.source === 'string' &&
    'message' in value &&
    typeof value.message === 'string'
  )
}

function isDropped(value: unknown) {
  return isPageError(value) && value.source === 'dropped'
}

function countOf(error: PageErrorEntry) {
  return typeof error.count === 'number' ? error.count : 1
}

// the renderer's own cap on one drain, MAX_ENTRIES in app-core's pageErrors.ts
const MAX_PAGE_ERRORS = 20

/**
 * Two settles' page errors as one drain would have answered them: one
 * `dropped` entry for both, a repeat folded into one entry at the end with its
 * later firing's age, and the newest entries kept up to the drain's cap.
 */
function foldPageErrors(entries: unknown[]) {
  const earlierDropped = entries
    .filter(isPageError)
    .filter(isDropped)
    .reduce((n, e) => n + (Number.parseInt(e.message, 10) || 1), 0)
  const folded: unknown[] = []
  for (const entry of entries.filter(e => !isDropped(e))) {
    const at = isPageError(entry)
      ? folded.findIndex(
          e =>
            isPageError(e) &&
            e.source === entry.source &&
            e.message === entry.message,
        )
      : -1
    const earlier = folded[at]
    if (isPageError(entry) && isPageError(earlier)) {
      folded.splice(at, 1)
      folded.push({ ...entry, count: countOf(earlier) + countOf(entry) })
    } else {
      folded.push(entry)
    }
  }
  const dropped = folded
    .slice(0, -MAX_PAGE_ERRORS)
    .reduce<number>(
      (n, e) => n + (isPageError(e) ? countOf(e) : 1),
      earlierDropped,
    )
  return [
    ...(dropped > 0
      ? [
          {
            source: 'dropped',
            message: `${dropped} earlier page error(s) dropped`,
          },
        ]
      : []),
    ...folded.slice(-MAX_PAGE_ERRORS),
  ]
}

/**
 * The answer for a screenshot that fails after its settle. The settle spent the
 * session's toasts and drained the page's errors, so the error carries them or
 * no answer ever does.
 */
export function errorAfterSettle(
  error: string,
  settled: BridgeToolResult,
): BridgeToolResult {
  const fields = resultFields(settled.result)
  const carried = DELIVERED_ONCE.flatMap(key => {
    const list = fields[key]
    return Array.isArray(list) && list.length > 0
      ? [`${key}: ${JSON.stringify(list)}`]
      : []
  })
  return { error: [error, ...carried].join('\n') }
}

// capturePage sees the viewport and nothing past it, and a session taller than
// the window is the common case in every filmed take. The document is no help:
// a column inside the app scrolls, so the document is always the window's
// height. So the viewport grows by `grow`, the session's own overflow as the
// settle measured it, for the one capture, and the app settles again at that
// size before the shot.
export async function captureFullPage(
  contents: BrowserWindow['webContents'],
  args: Record<string, unknown>,
  scale: number,
  relay: Relay,
  grow: number,
): Promise<CapturedImage | { error: string }> {
  const dbg = contents.debugger
  // DevTools is the attacher `screenshot` checks for by name, because it is the
  // one a user opens from the View menu and the one worth a remedy. Anything
  // else holding the slot throws here, and a raw "Another debugger is already
  // attached" says nothing about what to do with it.
  try {
    dbg.attach('1.3')
  } catch (e) {
    return {
      error: `fullPage needs the devtools protocol and something else is holding it (${e instanceof Error ? e.message : String(e)}) — close DevTools, or screenshot the viewport instead`,
    }
  }
  let grown = false
  let settle: BridgeToolResult | undefined
  try {
    if (grow > 0) {
      const { cssLayoutViewport } = (await dbg.sendCommand(
        'Page.getLayoutMetrics',
      )) as { cssLayoutViewport: { clientWidth: number; clientHeight: number } }
      await dbg.sendCommand('Emulation.setDeviceMetricsOverride', {
        width: cssLayoutViewport.clientWidth,
        height: cssLayoutViewport.clientHeight + grow,
        deviceScaleFactor: 0,
        mobile: false,
      })
      grown = true
      settle = await relay(
        'wait_ready',
        { timeoutMs: SCREENSHOT_WAIT_MS },
        relayBudget(SCREENSHOT_WAIT_MS),
      )
      await relay('paint', {}, PAINT_WAIT_MS)
    }
    const metrics = (await dbg.sendCommand('Page.getLayoutMetrics')) as {
      cssContentSize?: { width: number; height: number }
      contentSize: { width: number; height: number }
    }
    const content = metrics.cssContentSize ?? metrics.contentSize
    const bounds = { x: 0, y: 0, ...content }
    const crop = await cropRect(args, bounds, true, relay)
    if (crop.error !== undefined) {
      return { error: crop.error }
    }
    const clip = crop.rect ?? bounds
    const shot = (await dbg.sendCommand('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      clip: { ...clip, scale: 1 },
    })) as { data: string }
    return {
      rect: crop.rect,
      page: content,
      data: atScale(Buffer.from(shot.data, 'base64'), clip.width, scale),
      settle,
    }
  } finally {
    // detached even when the reset throws (a renderer gone mid-capture): an
    // attached debugger refuses every later fullPage capture
    try {
      if (grown) {
        await dbg.sendCommand('Emulation.clearDeviceMetricsOverride')
      }
    } finally {
      dbg.detach()
    }
  }
}

// A minimized window produces no frame, and capturePage then answers with an
// empty image, whose missing PNG header the size read threw a RangeError on.
// The crop box is CSS pixels and capturePage takes window units, which page
// zoom (View → Zoom In) sets apart.
async function captureViewport(
  contents: BrowserWindow['webContents'],
  rect: Rectangle | undefined,
  width: number,
  scale: number,
): Promise<CapturedImage | { error: string }> {
  const zoom = contents.getZoomFactor()
  const image = await contents.capturePage(
    rect && {
      x: Math.floor(rect.x * zoom),
      y: Math.floor(rect.y * zoom),
      width: Math.ceil(rect.width * zoom),
      height: Math.ceil(rect.height * zoom),
    },
  )
  return image.isEmpty()
    ? {
        error:
          'the window produced no image to capture, which a minimized JBrowse Desktop does; restore it and try again',
      }
    : { rect, data: atScale(image.toPNG(), rect?.width ?? width, scale) }
}

/**
 * How far the session runs below the window, in CSS pixels, from the
 * `offscreen` report the settle carries. Zero when the settle reported none.
 */
export function overflowOf(settled: BridgeToolResult) {
  const { offscreen } = resultFields(settled.result) as {
    offscreen?: { pageHeight?: number; windowHeight?: number }
  }
  return Math.max(
    0,
    Math.ceil((offscreen?.pageHeight ?? 0) - (offscreen?.windowHeight ?? 0)),
  )
}

export function createScreenshotTool({
  getWindow,
  relay,
}: {
  getWindow: () => BrowserWindow | null
  relay: Relay
}) {
  // The devtools protocol admits one debugger per webContents, so a second
  // full-page capture while the first holds it throws "Another debugger is
  // already attached". Serialized rather than refused: two clients both asked
  // for the document, and answering one of them with the viewport is the wrong
  // picture under a plausible result.
  const takeTurn = createQueue()

  return async function screenshot(
    args: Record<string, unknown>,
  ): Promise<BridgeToolResult> {
    // clamped under the relay timeout, which would otherwise fire first and
    // silently convert a long wait into a warning
    const timeoutMs = Math.min(
      typeof args.timeoutMs === 'number' ? args.timeoutMs : SCREENSHOT_WAIT_MS,
      SCREENSHOT_WAIT_MAX_MS,
    )
    // budget the relay against the wait actually requested: a timeoutMs: 0
    // screenshot must not be able to block for the default relay timeout
    const settled = await relay(
      'wait_ready',
      { timeoutMs },
      Math.max(relayBudget(timeoutMs), 30_000),
    )
    const win = getWindow()
    if (!win) {
      return errorAfterSettle('JBrowse Desktop has no window open', settled)
    }
    // a crashed page has no view to capture, and the settle already says why
    if (win.webContents.isCrashed()) {
      return {
        error:
          settled.error ??
          "the app's page crashed; use the open tool to reload it",
      }
    }
    const scale = requestedScale(args.scale)
    const zoom = win.webContents.getZoomFactor()
    const { width, height } = win.getContentBounds()
    // whole CSS pixels, so a crop box never reports a fractional size
    const viewport = {
      x: 0,
      y: 0,
      width: Math.floor(width / zoom),
      height: Math.floor(height / zoom),
    }
    // DevTools holds the only debugger slot a webContents has, so a full-page
    // capture with it open used to throw. The viewport is the honest fallback,
    // and it says which of the two it gave back.
    const devtools =
      args.fullPage === true && win.webContents.isDevToolsOpened()
    const fullPage = args.fullPage === true && !devtools
    const crop = fullPage ? {} : await cropRect(args, viewport, false, relay)
    if (crop.error !== undefined) {
      return errorAfterSettle(crop.error, settled)
    }
    // An occluded window composites nothing new, and capturePage then answers
    // with whatever frame it last had: three captures across two navigations
    // came back byte-identical, each under a settled: true. The bridge keeps
    // throttling off while a client is connected, which lets the hidden page
    // paint the settled DOM, and the renderer says when a frame was produced.
    const contents = win.webContents
    const painted = await relay('paint', {}, PAINT_WAIT_MS)
    const captured = fullPage
      ? await takeTurn(() =>
          captureFullPage(contents, args, scale, relay, overflowOf(settled)),
        )
      : await captureViewport(contents, crop.rect, viewport.width, scale)
    if ('error' in captured) {
      return errorAfterSettle(captured.error, settled)
    }
    const settle = mergeSettles(settled, captured.settle)
    const paint = (painted.result ?? {}) as {
      hidden?: boolean
      painted?: boolean
    }
    const stale =
      painted.error !== undefined || paint.painted === false
        ? `the window is hidden and produced no new frame before the capture, so the image may be stale — bring JBrowse Desktop to the front (${painted.error ?? 'paint timed out'})`
        : undefined
    const warnings = [
      settle.error,
      stale,
      devtools
        ? 'fullPage needs the devtools protocol, which DevTools itself is holding — this is the viewport instead; close DevTools for the whole document'
        : undefined,
    ].filter(w => w !== undefined)
    return {
      result: {
        ...(settle.error ? {} : resultFields(settle.result)),
        ...(warnings.length ? { warning: warnings.join('; ') } : {}),
        ...(captured.rect ? { cropped: captured.rect } : {}),
        ...(captured.page ? { page: captured.page } : {}),
        image: pngSize(captured.data),
      },
      image: {
        data: captured.data.toString('base64'),
        mimeType: 'image/png',
      },
    }
  }
}
