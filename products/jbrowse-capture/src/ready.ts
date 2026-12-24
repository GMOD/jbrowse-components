import { assertSupportedPage } from './instanceVersion.ts'
import { DEFAULT_TIMEOUT, queryWhileOpen } from './poll.ts'
import {
  describeDisplays,
  displayCensusInPage,
  messagesShownInPage,
  waitForSession,
} from './sessionGate.ts'
import { appSettledBlocker } from './waits.ts'

import type { PageOrFrame } from './poll.ts'
import type { DisplayState, SessionExpectations } from './sessionGate.ts'

export interface ReadyOptions extends SessionExpectations {
  /** Budget for each wait stage. */
  timeout?: number
  /**
   * Return the report instead of throwing when a stage times out or a display
   * is not showing its data.
   */
  allowUnsettled?: boolean
}

export interface ReadyReport {
  /** Displays unpainted, canceled or showing an error, each with its phase. */
  pending: DisplayState[]
  /** Displays showing "too much data" in place of their features. Not a failure. */
  tooLarge: DisplayState[]
  /** What did not settle. Empty unless `allowUnsettled`. */
  unsettled: string[]
  /**
   * The app's standing warnings, such as a location search that matched
   * nothing or a track setting its display lacks; the image shows the newest
   * over the view. A capture adds each setting the app loaded without, each
   * view's and track's own notices, such as a file from another genome build,
   * how much of the session is below the image, and each WebGL context loss
   * the page logged after it was ready and up to the screenshot. Not a failure.
   */
  notices: string[]
}

/**
 * Wait until the session holds the assembly and tracks asked for, the app has
 * held itself ready, every display has painted, and no error is on screen.
 * Throws at once on a page that serves a version older than v5.
 */
export async function waitForJBrowseReady(
  page: PageOrFrame,
  options: ReadyOptions = {},
): Promise<ReadyReport> {
  await assertSupportedPage(page)
  await waitForSession(page, options)
  return waitForFrame(page, options)
}

/**
 * `waitForJBrowseReady` without the session gate, for a frame that changed
 * while the session did not, such as after a viewport resize.
 */
export async function waitForFrame(
  page: PageOrFrame,
  {
    timeout = DEFAULT_TIMEOUT,
    allowUnsettled = false,
  }: Omit<ReadyOptions, keyof SessionExpectations> = {},
): Promise<ReadyReport> {
  const unsettled: string[] = []
  const blocker = await appSettledBlocker(page, { timeout })
  const timedOut = blocker !== undefined
  if (timedOut) {
    unsettled.push(
      `the app never held itself ready (last blocked by ${blocker})`,
    )
  }

  const census = await queryWhileOpen(
    page,
    page.evaluate(displayCensusInPage),
    undefined,
  )
  const shown = await queryWhileOpen(
    page,
    page.evaluate(messagesShownInPage),
    undefined,
  )
  if (!census || !shown) {
    unsettled.push('the page navigated while its displays were being read')
  }
  const { pending, tooLarge } = census ?? { pending: [], tooLarge: [] }
  const isFailed = (d: DisplayState) =>
    d.phase === 'error' || d.phase === 'renderError'
  const isCanceled = (d: DisplayState) => d.phase === 'canceled'
  const failed = pending.filter(isFailed)
  const canceled = pending.filter(isCanceled)
  const unpainted = pending.filter(d => !isFailed(d) && !isCanceled(d))
  if (failed.length > 0) {
    unsettled.push(`display(s) showing an error: ${describeDisplays(failed)}`)
  }
  if (unpainted.length > 0) {
    unsettled.push(`display(s) never painted: ${describeDisplays(unpainted)}`)
  }
  if (canceled.length > 0) {
    unsettled.push(
      `display(s) canceled, which lasts until Retry: ${describeDisplays(canceled)}`,
    )
  }
  const { errors, warnings } = shown ?? { errors: [], warnings: [] }
  if (errors.length > 0) {
    unsettled.push(`error(s) on screen: ${errors.join('; ')}`)
  }
  if (!allowUnsettled && unsettled.length > 0) {
    const stillLoading = pending.some(
      d => d.phase === undefined || d.phase === 'loading',
    )
    const advice =
      timedOut || stillLoading
        ? 'Raise the timeout, or pass'
        : 'No timeout changes that; pass'
    throw new Error(
      `${timedOut ? `gave up waiting after ${timeout}ms: ` : ''}${unsettled.join('; ')}. ${advice} allowUnsettled (--allowUnsettled) to capture the frame as it stands.`,
    )
  }
  return { pending, tooLarge, unsettled, notices: warnings }
}
