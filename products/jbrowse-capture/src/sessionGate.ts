import { DEFAULT_TIMEOUT, holdTrue, queryWhileOpen } from './poll.ts'

import type { PageOrFrame } from './poll.ts'

export interface SessionExpectations {
  /** Assembly that must be open on some view. */
  assembly?: string
  /**
   * trackIds that must all be open. Exact ids rather than a count, since a
   * config's default session may already hold others.
   */
  trackIds?: string[]
  /** The fewest open views that count. Default 1; 0 accepts none. */
  minViews?: number
  /**
   * View types that must each be open, nested views included, such as a
   * plugin's `ProteinView`. The way to wait for a view a click or a script
   * just asked for: the app reads ready from before the launch until the view
   * is added.
   */
  viewTypes?: string[]
}

export interface SessionCensus {
  views: number
  /** Undefined on a build older than the view-type census. */
  viewTypes?: string[]
  assemblies: string[]
  trackIds: string[]
}

/**
 * The load failure the app shows in place of itself, the census
 * `AppReadyMarker` publishes beside its phase, and any snackbar up — which is
 * where a location that did not resolve says so. Serialized into the page.
 */
export function readSessionInPage(): {
  failure?: string
  census?: SessionCensus
  notices: string[]
} {
  const failure =
    document.querySelector<HTMLElement>('[data-app-error]')?.dataset.appError
  const notices = [
    ...document.querySelectorAll<HTMLElement>('[data-testid^="snackbar-"]'),
  ].map(el => el.textContent.trim())
  const marker = document.querySelector<HTMLElement>('[data-app-tracks]')
  if (!marker) {
    return { failure, notices }
  }
  try {
    return {
      failure,
      notices,
      census: {
        views: Number(marker.dataset.appViews) || 0,
        viewTypes:
          marker.dataset.appViewTypes === undefined
            ? undefined
            : (JSON.parse(marker.dataset.appViewTypes) as string[]),
        assemblies: JSON.parse(
          marker.dataset.appAssemblies ?? '[]',
        ) as string[],
        trackIds: JSON.parse(marker.dataset.appTracks ?? '[]') as string[],
      },
    }
  } catch {
    return { failure, notices }
  }
}

/**
 * Wait until the census shows the assembly and tracks that were asked for.
 * Throws at once with the app's message if it could not load, and on timeout
 * with what the census held instead.
 */
export async function waitForSession(
  page: PageOrFrame,
  {
    assembly,
    trackIds = [],
    minViews = 1,
    viewTypes = [],
    timeout = DEFAULT_TIMEOUT,
  }: SessionExpectations & { timeout?: number } = {},
) {
  let last: SessionCensus | undefined
  const notices = new Set<string>()
  const reached = await holdTrue(
    async () => {
      const read = await queryWhileOpen(
        page,
        page.evaluate(readSessionInPage),
        undefined,
      )
      if (read?.failure) {
        throw new Error(`JBrowse could not load: ${read.failure}`)
      }
      for (const notice of read?.notices ?? []) {
        notices.add(notice)
      }
      const census = read?.census
      last = census
      return (
        !!census &&
        census.views >= minViews &&
        viewTypes.every(type => census.viewTypes?.includes(type)) &&
        (assembly === undefined || census.assemblies.includes(assembly)) &&
        trackIds.every(id => census.trackIds.includes(id))
      )
    },
    { holdMs: 0, timeout, pollMs: 250 },
  )
  if (!reached) {
    const census = last
    const types = census?.viewTypes
      ? `view types [${census.viewTypes.join(', ')}]`
      : 'no view types, which this build does not publish'
    const found = census
      ? `${census.views} view(s), ${viewTypes.length ? `${types}, ` : ''}assemblies [${census.assemblies.join(', ')}], tracks [${census.trackIds.join(', ')}]`
      : 'no census on the page at all, so either this is not a JBrowse app or ' +
        'it is older than v5, the first release to publish one'
    const missing = trackIds.filter(id => !census?.trackIds.includes(id))
    const absent = viewTypes.filter(type => !census?.viewTypes?.includes(type))
    const wanted = [
      absent.length ? `view type(s) [${absent.join(', ')}]` : undefined,
      assembly ? `assembly "${assembly}"` : undefined,
      missing.length ? `track(s) [${missing.join(', ')}]` : undefined,
    ]
      .filter(Boolean)
      .join(' and ')
    const said = notices.size
      ? `The app said: ${[...notices].join(' | ')}.`
      : 'A trackId the config does not define, or an assembly name that does not match the config, looks like this.'
    throw new Error(
      `the session never reached the requested state after ${timeout}ms. Wanted ${wanted || (minViews > 0 ? 'an open view' : 'a session')}; found ${found}. ${said}`,
    )
  }
}

/** One display and the phase it publishes. */
export interface DisplayState {
  /** The display type, or its id where a banner has replaced the display. */
  name: string
  id?: string
  phase?: string
}

/**
 * Displays that are not showing their data. `pending`: unpainted, canceled,
 * or showing an error, each failing a capture — `loading` is still fetching,
 * `error` and `renderError` show a banner, `canceled` lasts until Retry, and
 * `ready` is a display that says it finished without painting. `tooLarge`:
 * showing "too much data", which is the app working as designed. Serialized
 * into the page.
 *
 * `error` is selected by phase as well as by paint: an LGV display that failed
 * its fetch counts as painted, so its banner publishes `drawn="true"`.
 */
export function displayCensusInPage() {
  const pending: DisplayState[] = []
  const tooLarge: DisplayState[] = []
  for (const el of document.querySelectorAll<HTMLElement>(
    '[data-display-drawn="false"], [data-display-phase="error"], [data-display-phase="canceled"], [data-display-phase="renderError"], [data-display-phase="tooLarge"]',
  )) {
    const phase = el.dataset.displayPhase
    ;(phase === 'tooLarge' ? tooLarge : pending).push({
      name: el.dataset.testid ?? el.dataset.displayId ?? 'unnamed display',
      id: el.dataset.displayId,
      phase,
    })
  }
  return { pending, tooLarge }
}

/**
 * What the app says on screen beside its displays. `errors`: the toast
 * `notifyError` raises, as a track whose config fails to load does, and the
 * box `ErrorMessage` renders; a track that never opened leaves nothing in
 * {@link displayCensusInPage}. `warnings`: the warning toasts, which stay up
 * until dismissed, as a location search that matched nothing raises.
 * Serialized into the page.
 */
export function messagesShownInPage() {
  const texts = (selector: string) =>
    [...document.querySelectorAll<HTMLElement>(selector)].map(el =>
      (el.innerText || el.textContent || '').trim().slice(0, 300),
    )
  return {
    errors: texts(
      '[data-testid="snackbar-error"], [data-testid="error-message-box"]',
    ),
    warnings: texts('[data-testid="snackbar-warning"]'),
  }
}

/** Displays as one clause for a message. */
export function describeDisplays(displays: DisplayState[]) {
  return displays
    .map(
      d =>
        `${d.name}${d.id && d.id !== d.name ? ` (${d.id})` : ''} is ${d.phase ?? 'in an unpublished phase'}`,
    )
    .join('; ')
}
