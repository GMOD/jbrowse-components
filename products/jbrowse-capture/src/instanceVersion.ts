import { queryWhileOpen } from './poll.ts'
import { instanceUrl } from './url.ts'

import type { PageOrFrame } from './poll.ts'

// the first release to publish `[data-app-phase]` and its census
const MIN_MAJOR = 5

const VERSION_TIMEOUT_MS = 10000

function assertSupportedVersion(instance: string, served: string) {
  const version = served.trim()
  const major = /^(\d+)\.\d+\.\d+/.exec(version)?.[1]
  if (major !== undefined && Number(major) < MIN_MAJOR) {
    throw new Error(
      `${instance} serves JBrowse ${version}, and @jbrowse/capture needs v${MIN_MAJOR} or later: ` +
        'older builds publish no readiness marker to wait on. Point --instance at a ' +
        `v${MIN_MAJOR} build.`,
    )
  }
}

/**
 * Refuse a JBrowse Web instance older than v5, read off its `version.txt`. An
 * instance that serves no version passes, and the session gate judges it.
 */
export async function assertSupportedInstance(instance: string) {
  const text = await fetch(new URL('version.txt', instanceUrl(instance)), {
    signal: AbortSignal.timeout(VERSION_TIMEOUT_MS),
  })
    .then(res => (res.ok ? res.text() : ''))
    .catch(() => '')
  assertSupportedVersion(instance, text)
}

function readVersionInPage(timeoutMs: number) {
  return fetch(new URL('version.txt', document.baseURI), {
    signal: AbortSignal.timeout(timeoutMs),
  })
    .then(res => (res.ok ? res.text() : ''))
    .catch(() => '')
}

/**
 * `assertSupportedInstance` for a page already open, read from the page's own
 * origin: a caller who opened the page themselves, or an embedded frame, never
 * went through the instance check, and a v4 page would otherwise be polled for
 * a readiness marker it never publishes until the timeout.
 */
export async function assertSupportedPage(page: PageOrFrame) {
  const text = await queryWhileOpen(
    page,
    page.evaluate(readVersionInPage, VERSION_TIMEOUT_MS),
    '',
  )
  assertSupportedVersion(page.url(), text)
}
