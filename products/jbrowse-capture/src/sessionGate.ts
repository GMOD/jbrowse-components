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

interface Toast {
  level?: string
  text: string
}

interface SessionRead {
  failure?: string
  ready: boolean
  census?: SessionCensus
  toasts: Toast[]
}

/**
 * The load failure the app shows in place of itself, the phase and census
 * `AppReadyMarker` publishes, and any snackbar up — which is where a location
 * that did not resolve says so. Serialized into the page.
 */
export function readSessionInPage(): SessionRead {
  const failure =
    document.querySelector<HTMLElement>('[data-app-error]')?.dataset.appError
  const ready = document.querySelector('[data-app-phase="ready"]') !== null
  // the session's own queue, since the toast shows only its newest message
  const queue = (
    window as unknown as {
      JBrowseSession?: {
        snackbarMessages?: { level?: string; message: string }[]
      }
    }
  ).JBrowseSession?.snackbarMessages
  const toasts = queue
    ? queue.map(m => ({
        // a toast with no level draws as a warning
        level: m.level ?? 'warning',
        text: m.message.slice(0, 300),
      }))
    : [
        ...document.querySelectorAll<HTMLElement>('[data-testid^="snackbar-"]'),
      ].map(el => ({
        level: el.dataset.testid?.slice('snackbar-'.length),
        text: el.textContent.trim().slice(0, 300),
      }))
  const marker = document.querySelector<HTMLElement>('[data-app-tracks]')
  if (!marker) {
    return { failure, ready, toasts }
  }
  try {
    return {
      failure,
      ready,
      toasts,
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
    return { failure, ready, toasts }
  }
}

// how long the app holds ready, with the toast up, before its word is final
const REFUSED_HOLD_MS = 1000

// loadSessionSpec's two messages for a view type it will not launch
const VIEW_TYPE_REFUSED =
  /^Unknown view type\(s\)|^View type\(s\) .* cannot be launched/

/**
 * The toasts saying why what is missing will never open, once the app has
 * finished: a location that did not resolve leaves its view without an
 * assembly and warns or errors, and a track that failed to open errors. A
 * warning over a missing track may be about something else. With no view open
 * only a view type's own error counts: a spec's views wait on its connections,
 * and the app reads ready meanwhile, over errors about the rest of the spec.
 */
function refusals(
  { ready, census, toasts }: SessionRead,
  {
    assembly,
    trackIds,
    viewTypes,
  }: { assembly?: string; trackIds: string[]; viewTypes: string[] },
) {
  // a view still to come may bring the assembly and tracks with it, and the
  // toast may be from before it was asked for
  if (
    !ready ||
    !census ||
    viewTypes.some(type => !census.viewTypes?.includes(type))
  ) {
    return []
  }
  if (census.views === 0) {
    return toasts
      .filter(
        ({ level, text }) => level === 'error' && VIEW_TYPE_REFUSED.test(text),
      )
      .map(({ text }) => text)
  }
  const noAssembly =
    assembly !== undefined && !census.assemblies.includes(assembly)
  const noTrack = trackIds.some(id => !census.trackIds.includes(id))
  return toasts
    .filter(
      ({ level }) =>
        (level === 'error' && (noAssembly || noTrack)) ||
        (level === 'warning' && noAssembly),
    )
    .map(({ text }) => text)
}

/**
 * Wait until the census shows the assembly and tracks that were asked for.
 * Throws with the app's message at once if it could not load, and within a
 * second or so if it finished without opening them and said why; on timeout,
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
  let refusedSince: number | undefined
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
      for (const { text } of read?.toasts ?? []) {
        notices.add(text)
      }
      const census = read?.census
      last = census
      const refused = read
        ? refusals(read, { assembly, trackIds, viewTypes })
        : []
      refusedSince = refused.length ? (refusedSince ?? Date.now()) : undefined
      if (
        refusedSince !== undefined &&
        Date.now() - refusedSince >= REFUSED_HOLD_MS
      ) {
        const unopened = trackIds.filter(id => !census?.trackIds.includes(id))
        throw new Error(
          `JBrowse could not open what was asked for: ${refused.join(' | ')}${
            unopened.length ? ` (not open: ${unopened.join(', ')})` : ''
          }.`,
        )
      }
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
 * until dismissed, as a location search that matched nothing raises. Toasts
 * under the one showing count.
 * Serialized into the page.
 */
export function messagesShownInPage() {
  const texts = (selector: string) =>
    [...document.querySelectorAll<HTMLElement>(selector)].map(el =>
      (el.innerText || el.textContent || '').trim().slice(0, 300),
    )
  // the session's own queue, since the toast shows only its newest message
  const queue = (
    window as unknown as {
      JBrowseSession?: {
        snackbarMessages?: { level?: string; message: string }[]
      }
    }
  ).JBrowseSession?.snackbarMessages
  const toasts = (level: string) =>
    queue
      ? queue
          .filter(m => (m.level ?? 'warning') === level)
          .map(m => m.message.trim().slice(0, 300))
      : texts(`[data-testid="snackbar-${level}"]`)
  return {
    errors: [...toasts('error'), ...texts('[data-testid="error-message-box"]')],
    warnings: toasts('warning'),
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
