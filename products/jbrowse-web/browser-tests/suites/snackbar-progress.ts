import { navigateToApp } from '../helpers.ts'

import type { TestSuite } from '../types.ts'
import type { Page } from 'puppeteer'

// `SnackbarContents.test.tsx` renders the toast in jsdom, which catches the
// wiring but not the CSS: a `color-mix()` track, a `scaleX` transform on the
// fill, and a keyframe sweep that exists only when there is no fraction.
// Desktop indexing is the producer, but every session's snackbar takes one.

interface Progress {
  fraction?: number
  detail?: string
}

interface SessionWithProgress {
  notifyProgress: (message: string) => object
  setSnackbarProgress: (entry: object, progress: Progress) => void
}

interface ProgressWindow {
  JBrowseSession: SessionWithProgress
  progressToast?: object
}

const BAR = '[data-testid="snackbar-info"] [role="progressbar"]'

async function showProgress(page: Page, progress: Progress) {
  await page.evaluate((p: Progress) => {
    const w = window as unknown as ProgressWindow
    const session = w.JBrowseSession
    w.progressToast = session.notifyProgress('Indexing volvox names')
    session.setSnackbarProgress(w.progressToast, p)
  }, progress)
  await page.waitForSelector(BAR)
}

function barState(page: Page) {
  return page.evaluate((selector: string) => {
    // scoped to the toast: a display's loading overlay is a progressbar too
    const track = document.querySelector(selector)
    if (!track?.firstElementChild) {
      throw new Error('no progress bar on the page')
    }
    const fill = getComputedStyle(track.firstElementChild)
    return {
      valueNow: track.getAttribute('aria-valuenow'),
      transform: fill.transform,
      animationName: fill.animationName,
      trackBackground: getComputedStyle(track).backgroundColor,
    }
  }, BAR)
}

const suite: TestSuite = {
  name: 'SnackbarProgress',
  tests: [
    {
      name: 'a determinate toast draws a filled bar',
      fn: async page => {
        await navigateToApp(page)
        await showProgress(page, {
          fraction: 0.42,
          detail: 'Indexing files: 4.2 MB / 10 MB',
        })
        const bar = await barState(page)

        if (bar.valueNow !== '42') {
          throw new Error(`aria-valuenow was ${bar.valueNow}, wanted 42`)
        }
        // scaled rather than sized: matrix(0.42, 0, 0, 1, 0, 0)
        if (!bar.transform.startsWith('matrix(0.42,')) {
          throw new Error(`fill transform was ${bar.transform}`)
        }
        if (bar.animationName !== 'none') {
          throw new Error(
            `a determinate bar is animating (${bar.animationName}); the sweep is for the other branch`,
          )
        }
        // `color-mix(in srgb, <accent> 26%, transparent)`. jsdom keeps the
        // declaration as written, so this is the only place it is known to
        // resolve rather than leaving the track invisible. Chrome reports it
        // back in the `color(srgb …)` form rather than `rgba()`, so the
        // assertion is "resolved and not transparent", not a spelling.
        if (
          bar.trackBackground.includes('color-mix') ||
          bar.trackBackground === 'transparent' ||
          bar.trackBackground === 'rgba(0, 0, 0, 0)'
        ) {
          throw new Error(
            `track background did not resolve to a visible color: ${bar.trackBackground}`,
          )
        }
        const text = await page.evaluate(() => document.body.innerText)
        if (!text.includes('4.2 MB / 10 MB')) {
          throw new Error('the byte counts are not on the toast')
        }
      },
    },
    {
      name: 'a toast with no fraction sweeps instead of sitting at zero',
      fn: async page => {
        await navigateToApp(page)
        await showProgress(page, {})
        const bar = await barState(page)

        if (bar.valueNow !== null) {
          throw new Error(
            `an indeterminate bar announced ${bar.valueNow}; it should announce nothing`,
          )
        }
        if (bar.animationName === 'none') {
          throw new Error('the indeterminate sweep is not running')
        }
      },
    },
    {
      name: 'the bar follows the work, not the render that created it',
      fn: async page => {
        await navigateToApp(page)
        await showProgress(page, { fraction: 0.97 })

        // the ixIxx tail: the record stream ends, the phase changes and the
        // fraction goes away. The bar has to let go of 97%.
        await page.evaluate(() => {
          const w = window as unknown as ProgressWindow
          w.JBrowseSession.setSnackbarProgress(w.progressToast!, {
            detail: 'Sorting and writing index',
          })
        })
        await page.waitForFunction(
          (selector: string) =>
            !document.querySelector(selector)?.hasAttribute('aria-valuenow'),
          { timeout: 5000 },
          BAR,
        )

        const bar = await barState(page)
        if (bar.animationName === 'none') {
          throw new Error('the bar went blank rather than indeterminate')
        }
      },
    },
  ],
}

export default suite
