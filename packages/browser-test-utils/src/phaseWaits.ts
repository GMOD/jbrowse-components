import type { Page } from 'puppeteer'

// Waits on the absence of one working signal. An app that has not started
// publishes none of them either, so each is meaningful only after something
// positive has passed, and none is a readiness gate on its own:
// `waitForJBrowseReady` / `waitForAppSettled` in @jbrowse/capture are.

interface WaitOptions {
  timeout?: number
}

export const LOADING_OVERLAY = '[data-testid="loading-overlay"]'

const LOADING_DISPLAYS = '[data-display-phase="loading"]'

function absent(page: Page, selector: string, timeout: number) {
  return page.waitForFunction(
    (s: string) => document.querySelector(s) === null,
    { timeout, polling: 'mutation' },
    selector,
  )
}

async function settled(work: Promise<unknown>) {
  try {
    await work
    return true
  } catch {
    return false
  }
}

/** Throws if the loading overlay is still up after `timeout`. */
export async function waitForLoadingComplete(
  page: Page,
  { timeout = 30000 }: WaitOptions = {},
) {
  await absent(page, LOADING_OVERLAY, timeout)
}

/** Wait until no display is fetching. False on timeout. */
export function waitForDisplayPhases(
  page: Page,
  { timeout = 30000 }: WaitOptions = {},
) {
  return settled(absent(page, LOADING_DISPLAYS, timeout))
}

/**
 * Throws unless every view has resolved its assembly and loaded its
 * component within `timeout`.
 */
export async function waitForViewPhases(
  page: Page,
  { timeout = 30000 }: WaitOptions = {},
) {
  await absent(
    page,
    '[data-view-phase="loading"], [data-view-component-pending]',
    timeout,
  )
}
