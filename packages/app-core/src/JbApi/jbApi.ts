import { fileNameOf, stemFor } from '@jbrowse/add-track-core'
import {
  isReExportRegistryComplete,
  setReExportRegistry,
} from '@jbrowse/core/ReExports/registry'
import {
  contigLengthMismatchMessage,
  refNameMismatchMessage,
} from '@jbrowse/core/assemblyManager/assembly'
import {
  getConf,
  getConfigurationSchemaDefinition,
  getConfigurationSchemaMetadata,
  hydrateTrackConfig,
  isSlotDefinitionEntry,
  readConfObject,
  shorthandTargets,
} from '@jbrowse/core/configuration'
import { withAdapterSession } from '@jbrowse/core/data_adapters/adapterSessionRefcount'
import { adapterByteLimit } from '@jbrowse/core/rpc/byteBudget'
import {
  assertStartsOnSequence,
  isElectron,
  isSessionWithAddSessionTrack,
  objectHash,
  parseLocString,
  sum,
} from '@jbrowse/core/util'
import { scaleBandHeights } from '@jbrowse/core/util/bandHeight'
import {
  openTracks,
  openViews,
  viewAndNested,
} from '@jbrowse/core/util/openViews'
import {
  getConfAssemblyNamesOrNone,
  getConfRpcSessionId,
  guessTrackConfForLocation,
  isSameAssemblyName,
  onAssemblies,
} from '@jbrowse/core/util/tracks'
// eslint-disable-next-line no-restricted-imports -- jb.mst hands scripts the whole MST namespace
import * as mst from '@jbrowse/mobx-state-tree'
import { getSnapshot, getType, isStateTreeNode } from '@jbrowse/mobx-state-tree'
import * as mobx from 'mobx'

// relative, not '@jbrowse/app-core': a package self-import would make this
// module depend on the barrel that exports it
import {
  launchSpecView,
  launchableSpecView,
  loadSessionSpec,
  viewTypeProblem,
} from '../SessionSpec/index.ts'
import { drawnViews, fitReport } from './fitReport.ts'
import { JB_HELP, jbDocs } from './jbDocs.ts'

import type { ViewSpec } from '../SessionSpec/index.ts'
import type { PageError } from './pageErrors.ts'
import type { ReExportRegistryLoader } from '@jbrowse/core/PluginLoader'
import type PluginManager from '@jbrowse/core/PluginManager'
import type {
  ContigLengthMismatch,
  RefNameMismatch,
} from '@jbrowse/core/assemblyManager/assembly'
import type {
  AnyConfigurationModel,
  AnyTrackConfig,
  ShorthandForm,
} from '@jbrowse/core/configuration'
import type {
  AbstractSessionModel,
  AbstractViewModel,
  FileLocation,
} from '@jbrowse/core/util/types'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

// Matches BaseTrackModel's DEFAULT_EXPORT_BYTE_LIMIT: both bound a fetch
// someone asked for by name rather than one a view scrolled into, so they
// should refuse at the same size.
const DEFAULT_AGENT_BYTE_LIMIT = 5_000_000

/**
 * What jb.getFeatures may pull before it refuses. An explicit request wins so
 * an agent can mean it; otherwise the adapter's own declared limit, so this
 * does not disagree with the size the track's display already refuses to
 * render; otherwise the default.
 */
export function agentByteLimit(
  declaredFetchSizeLimit: unknown,
  requested?: number,
) {
  return (
    requested ??
    adapterByteLimit(declaredFetchSizeLimit, DEFAULT_AGENT_BYTE_LIMIT)
  )
}

// What the handlers ask of a view, duck-typed the way loadSessionSpec
// duck-types the session: the concrete view models live in plugins this module
// must not import, so members are optional and presence is the capability
// check.
interface DisplaySelf {
  type: string
  configuration: AnyConfigurationModel
  displayPhase?: string
  regionTooLargeReason?: string
  height?: number
  error?: unknown
  // its own volatile, and the term that outranks every other in
  // computeDisplayPhase — so a display whose renderer threw reports
  // phase: 'renderError' and, without this, nothing to act on
  renderError?: unknown
  // what the display drew around rather than refused: a config it loaded and
  // cannot draw as written raises no snackbar and leaves the phase ready
  notices?: readonly string[]
}

interface TrackSelf extends IStateTreeNode {
  type: string
  configuration: AnyConfigurationModel & { trackId: string }
  activeDisplay?: Record<string, unknown> & DisplaySelf
  // a minimized track draws as its label bar whatever its display's height
  minimized?: boolean
  refNameMismatch?: RefNameMismatch
  contigLengthMismatch?: ContigLengthMismatch
}

interface ViewSelf {
  id: string
  type: string
  displayName?: string
  assemblyNames?: string[]
  coarseVisibleLocStrings?: string
  height?: number
  initialized?: boolean
  // the launch blob the view is still applying, if any — see viewState
  pendingLaunch?: unknown
  // a view's own loading term, the one a plugin view has; see viewPhase
  showLoading?: boolean
  showImportForm?: boolean
  error?: unknown
  // what failed and left the view working, as a display's notices are: a
  // plugin view's banner raises no snackbar either
  notices?: readonly unknown[]
  problems?: readonly { message: string }[]
  visibleRegions?: {
    refName: string
    start: number
    end: number
    assemblyName: string
  }[]
}

function viewSelf(view: AbstractViewModel) {
  return view as unknown as ViewSelf
}

// The census helpers over the views' own `ownViews`/`ownTracks`, so this module
// carries no copy of the view nesting: a synteny stack's rows and per-band
// containers, a breakpoint split view's panels, and any depth of nesting all
// arrive through each view declaring what it holds.
function viewTracks(view: AbstractViewModel): TrackSelf[] {
  return view.ownTracks as unknown as TrackSelf[]
}

function allTracks(session: AbstractSessionModel): TrackSelf[] {
  return openTracks(session) as unknown as TrackSelf[]
}

// What the track label's warning triangle says
function mismatchNotices(
  { refNameMismatch, contigLengthMismatch }: TrackSelf,
  session: AbstractSessionModel,
) {
  return [
    ...(refNameMismatch
      ? [
          refNameMismatchMessage(
            refNameMismatch,
            session.canEditAssembly?.(refNameMismatch.assemblyName),
          ),
        ]
      : []),
    ...(contigLengthMismatch
      ? [contigLengthMismatchMessage(contigLengthMismatch)]
      : []),
  ]
}

// The drawn display's on-screen state. `displayPhase` is the tree's own
// single-sourced vocabulary (render-core/displayPhase.ts) and the same one
// AppReadyMarker reads; `tooLarge` and `renderError` replace the display
// subtree rather than raising a snackbar, so a settle reporting only
// notifications calls them ready.
function displayState(track: TrackSelf, session: AbstractSessionModel) {
  const display = track.activeDisplay
  if (!display) {
    return {}
  }
  try {
    const phase = display.displayPhase
    const notices = [
      ...(display.notices ?? []),
      ...mismatchNotices(track, session),
    ]
    return {
      display: display.type,
      // "make it all fit in the window" is a normal thing to be asked, and
      // without this the only way to answer it is measuring DOM rectangles
      ...(typeof display.height === 'number' ? { height: display.height } : {}),
      ...(phase === undefined || phase === 'ready' ? {} : { phase }),
      ...(phase === 'tooLarge' && display.regionTooLargeReason
        ? { reason: display.regionTooLargeReason }
        : {}),
      ...(display.error ? { error: String(display.error) } : {}),
      ...(display.renderError
        ? { renderError: String(display.renderError) }
        : {}),
      ...(notices.length ? { notices } : {}),
    }
  } catch (e) {
    return { display: display.type, error: String(e) }
  }
}

// What the session has standing over or beside the views, duck-typed like the
// rest: these getters live on mixins this module must not import.
interface SessionChrome {
  drawerVisible?: boolean
  drawerWidth?: number
  effectiveDrawerWidth?: number
  visibleWidget?: { type?: string }
  DialogComponent?: unknown
  views?: PickerView[]
}

interface PickerView {
  id?: string
  searchPicker?: { query: string; rows: { location: string }[] }
  ownViews?: PickerView[]
}

// A gene name that hits several places opens a picker and leaves the view
// where it was, with navToLocString resolving false: the places are what the
// caller needs to pick one itself
function searchPickers(views: PickerView[] = []): {
  viewId?: string
  query: string
  places: string[]
}[] {
  return views.flatMap(view => [
    ...(view.searchPicker
      ? [
          {
            viewId: view.id,
            query: view.searchPicker.query,
            places: view.searchPicker.rows.map(r => r.location),
          },
        ]
      : []),
    ...searchPickers(view.ownViews),
  ])
}

/**
 * The drawer and any modal, for the same reason `fit` is reported: both
 * are on top of the views in a screenshot that otherwise looks right.
 *
 * The drawer takes a column off every view rather than covering them, so a
 * figure framed with the track selector open is narrower than the one asked
 * for — which every filmed take worked around by telling the agent in its
 * system prompt to close it. A modal covers the app outright.
 */
function sessionChrome(session: AbstractSessionModel) {
  const s = session as unknown as SessionChrome
  const width = s.effectiveDrawerWidth ?? s.drawerWidth
  const drawer =
    s.drawerVisible && s.visibleWidget
      ? {
          drawer: {
            widget: s.visibleWidget.type,
            ...(width === undefined ? {} : { width }),
            note: 'the drawer takes this width off every view; jb.session.hideAllWidgets() closes it',
          },
        }
      : {}
  const pickers = searchPickers(s.views)
  const dialog =
    s.DialogComponent || pickers.length
      ? {
          dialog: {
            note: 'a modal dialog is open over the app, so a screenshot is of the dialog',
            ...(pickers.length
              ? {
                  searchPicker: pickers,
                  pick: 'the search found several places and the view did not move: navToLocString one of places on that view, or view.closeSearchPicker()',
                }
              : {}),
          },
        }
      : {}
  return { ...drawer, ...dialog }
}

export function sessionOf(pluginManager: PluginManager | undefined) {
  return (
    pluginManager?.rootModel as { session?: AbstractSessionModel } | undefined
  )?.session
}

// A view whose init failed (its assembly was never found) paints the error in
// place of a genome and raises no toast, and stays uninitialized: without
// this, a spec with "volvix" for "volvox" settled false with nothing said.
/**
 * Why a view is not finished, or nothing if it is.
 *
 * The three terms are AppReadyMarker's, and they have to be: the marker decides
 * whether the settle ends, this decides what it says when it doesn't, and a
 * term in one and not the other is a settle that answers `false` with an empty
 * `notReady`, or one that names a view the marker was content with. `launching`
 * is the one that was missing — `initialized` goes true the moment a linear
 * view's regions land, while the same apply pass still has the spec's tracks to
 * attach, so a spec load timing out there reported no reason at all.
 *
 * `showImportForm` excuses `initializing` on the same terms the marker gives
 * it: a comparative view reads uninitialized for as long as its form is up, and
 * the form is waiting on a person.
 */
function isInitializing(v: ViewSelf) {
  return (
    v.error === undefined &&
    v.initialized === false &&
    v.showImportForm !== true
  )
}

const INITIALIZING_REASON =
  "the view waits for a measured width and its assembly's regions, and a tab not showing or a hidden or minimized window never measures one"

function viewPhase(v: ViewSelf) {
  if (v.error !== undefined) {
    return { error: String(v.error) }
  }
  if (isInitializing(v)) {
    return { phase: 'initializing', reason: INITIALIZING_REASON }
  }
  if (v.pendingLaunch !== undefined) {
    return {
      phase: 'launching',
      reason:
        'the view is still applying what it was launched with (navigation, tracks)',
    }
  }
  return v.showLoading === true
    ? { phase: 'loading', reason: 'the view reports it is still loading' }
    : {}
}

// `notified` holds the messages this same answer already carries as
// notifications, every view problem having been raised as a toast too
function viewState(v: ViewSelf, notified: ReadonlySet<string> = new Set()) {
  const problems = (v.problems ?? [])
    .map(p => p.message)
    .filter(message => !notified.has(message))
  return {
    ...viewPhase(v),
    ...(v.notices?.length ? { notices: v.notices.map(String) } : {}),
    ...(problems.length ? { problems } : {}),
  }
}

function viewSummary(
  view: AbstractViewModel,
  session: AbstractSessionModel,
): Record<string, unknown> {
  const v = viewSelf(view)
  return {
    id: v.id,
    type: v.type,
    ...viewState(v),
    ...(v.displayName ? { displayName: v.displayName } : {}),
    ...(v.assemblyNames?.length ? { assemblyNames: v.assemblyNames } : {}),
    ...(v.coarseVisibleLocStrings
      ? { visibleRegion: v.coarseVisibleLocStrings }
      : {}),
    // the stack's own height, beside each track's below it: "does this all fit
    // on screen" is then arithmetic rather than three rounds of screenshotting
    ...(typeof v.height === 'number' ? { height: v.height } : {}),
    ...(viewTracks(view).length
      ? {
          tracks: viewTracks(view).map(t => ({
            trackId: t.configuration.trackId,
            trackType: t.type,
            ...displayState(t, session),
          })),
        }
      : {}),
    ...(view.ownViews.length
      ? { views: view.ownViews.map(sub => viewSummary(sub, session)) }
      : {}),
  }
}

function sessionSummary(session: AbstractSessionModel) {
  return {
    name: session.name,
    assemblyNames: session.assemblyNames,
    ...sessionChrome(session),
    views: session.views.map(v => viewSummary(v, session)),
  }
}

function isMap(v: object): v is Map<unknown, unknown> {
  return v instanceof Map
}

function isSet(v: object): v is Set<unknown> {
  return v instanceof Set
}

function isTypedArray(v: object): v is ArrayLike<number | bigint> {
  return ArrayBuffer.isView(v) && !(v instanceof DataView)
}

function plainForm(v: object) {
  return isMap(v)
    ? [...v]
    : isSet(v)
      ? [...v]
      : v instanceof Error
        ? {
            name: v.name,
            message: v.message,
            ...(v.cause === undefined ? {} : { cause: v.cause }),
          }
        : isTypedArray(v)
          ? Array.from(v)
          : v
}

// MST nodes serialize as their snapshot (toJSON), so the live-model walk below
// can stringify whatever it lands on; the replacer guards what a snapshot
// cannot contain but a getter's return can.
export function safeJson(value: unknown) {
  // the ANCESTOR chain, not every object seen: MST snapshots are cached and
  // structurally shared, so the same frozen object legitimately appears at two
  // paths, and a visited-set reports the second one as a cycle that is not
  // there. `this` is the holder JSON.stringify is currently walking, which is
  // what lets the chain unwind on the way back up — so this must stay a
  // `function`, not an arrow. A Map, Set, Error or typed array is walked as
  // its plain form, so each link keeps the object it stands for.
  const chain: { holder: unknown; source: unknown }[] = []
  // typed by hand: JSON.stringify's declared return is string, but a bare
  // Symbol/undefined at the top level really does yield undefined at runtime
  const json = JSON.stringify(
    isStateTreeNode(value) ? getSnapshot(value) : value,
    function (_key, v: unknown) {
      while (chain.length > 0 && chain.at(-1)!.holder !== this) {
        chain.pop()
      }
      if (typeof v === 'function') {
        return '[function]'
      }
      if (typeof v === 'bigint') {
        return `${v}`
      }
      if (v !== null && typeof v === 'object') {
        if (chain.some(link => link.source === v)) {
          return '[circular]'
        }
        const plain = plainForm(v)
        chain.push({ holder: plain, source: v })
        return plain
      }
      return v
    },
  ) as string | undefined
  return json === undefined ? '"[unserializable]"' : json
}

function describeBrief(value: unknown): string {
  if (Array.isArray(value)) {
    return `array(${value.length})`
  }
  if (value !== null && typeof value === 'object') {
    const json = safeJson(value)
    return json.length > 120 ? `object(~${json.length} bytes)` : json
  }
  const json = safeJson(value)
  return json.length > 120 ? `${json.slice(0, 117)}...` : json
}

const delay = (ms: number) =>
  new Promise<void>(resolve => {
    setTimeout(resolve, ms)
  })

// The readiness contract is AppReadyMarker's, not this file's: it publishes
// data-app-phase from the session (ready = no view resolving an assembly, no
// display fetching), and says so in its own comment.
//
// The hold is why the number is a second: `ready` has to survive past the
// ~600ms FetchVisibleRegions debounce, or one sample taken right after a
// navigation reads the pre-navigation frame as finished. Same reasoning and
// same constant as `waitForAppSettled` in products/jbrowse-capture/src/waits.ts
// (APP_SETTLED_HOLD_MS) — reached independently there, and measured.
const READY_HOLD_MS = 1000

interface SnackbarEntry {
  message: string
  level?: string
  actions?: unknown[]
}

// An error toast stays up until a human dismisses it, and an info toast leaves
// on its own — so "the last five messages" repeated one stale error in every
// settle result for the rest of a run and named no level for the rest. Each
// toast is delivered to the caller once, by identity: the mobx array keeps the
// object it was pushed as, and removeSnackbarEntry relies on that too.
const deliveredNotifications = new WeakMap<object, WeakSet<object>>()

function snackbarEntries(session: AbstractSessionModel) {
  return 'snackbarMessages' in session
    ? (session.snackbarMessages as SnackbarEntry[])
    : []
}

export function undeliveredNotifications(
  session: AbstractSessionModel,
  entries: Iterable<SnackbarEntry> = snackbarEntries(session),
) {
  const known = deliveredNotifications.get(session)
  const delivered = known ?? new WeakSet<object>()
  if (!known) {
    deliveredNotifications.set(session, delivered)
  }
  // The snackbar replaces a repeated plain or error toast with a new entry, so
  // those are one by what they say; it stacks a repeat with an action of its own
  const fresh = new Map<unknown, { level: string; message: string }>()
  for (const m of entries) {
    if (!delivered.has(m)) {
      delivered.add(m)
      const level = m.level ?? 'info'
      const stacks = level !== 'error' && !!m.actions?.length
      fresh.set(stacks ? m : `${level} ${m.message}`, {
        level,
        message: m.message,
      })
    }
  }
  return [...fresh.values()]
}

interface SettleScope {
  // scoped rather than document-wide because @jbrowse/react-app2 embeds this
  // app in a host page: two mounted apps publish two ready markers, and a
  // document-wide query answers for whichever is first in document order
  root?: ParentNode
  signal?: AbortSignal
}

export async function waitReady(
  timeoutMs: number,
  session?: AbstractSessionModel,
  { root = document, signal }: SettleScope = {},
) {
  const deadline = Date.now() + Math.max(timeoutMs, READY_HOLD_MS + 200)
  let readySince: number | undefined
  let outcome
  // gathered on every poll, since an info toast leaves the snackbar after 5 s,
  // and delivered only by a settle that answers
  const toasts = new Set<SnackbarEntry>()
  while (outcome === undefined) {
    signal?.throwIfAborted()
    for (const entry of session ? snackbarEntries(session) : []) {
      toasts.add(entry)
    }
    const ready =
      root.querySelector('[data-app-phase="ready"]') !== null &&
      root.querySelector('[data-testid="loading-overlay"]') === null &&
      root.querySelector('[data-display-animating="true"]') === null
    readySince = ready ? (readySince ?? Date.now()) : undefined
    if (readySince !== undefined && Date.now() - readySince >= READY_HOLD_MS) {
      outcome = { settled: true }
    } else if (Date.now() >= deadline) {
      outcome = { settled: false }
    } else {
      await delay(200)
    }
  }
  const messages = session ? undeliveredNotifications(session, toasts) : []
  const notified = new Set(messages.map(m => m.message))
  // A display that refuses to draw — over the fetch-size gate, or errored —
  // replaces its own subtree instead of raising a snackbar, so notifications
  // alone report a clean settle over a browser with a blank track in it.
  const notReady = session
    ? [
        ...openViews(session)
          .map(v => ({
            viewId: v.id,
            type: v.type,
            ...viewState(viewSelf(v), notified),
          }))
          .filter(
            v =>
              'phase' in v || 'error' in v || 'notices' in v || 'problems' in v,
          ),
        ...allTracks(session)
          .map(t => ({
            trackId: t.configuration.trackId,
            ...displayState(t, session),
          }))
          .filter(t => 'phase' in t || 'error' in t || 'notices' in t),
      ]
    : []
  const fit = session ? fitOf(session, root) : undefined
  return {
    ...outcome,
    ...(outcome.settled ? {} : { note: unsettledNote(session) }),
    ...(messages.length ? { notifications: messages } : {}),
    ...(notReady.length ? { notReady } : {}),
    ...(fit ? { fit } : {}),
    ...(session ? sessionChrome(session) : {}),
  }
}

function unsettledNote(session: AbstractSessionModel | undefined) {
  const initializing = session
    ? session.views
        .filter(v => !session.isViewHidden?.(v.id))
        .flatMap(v => viewAndNested(v))
        .filter(v => isInitializing(viewSelf(v)))
        .map(v => v.id)
    : []
  return initializing.length
    ? `view ${initializing.join(', ')} is still initializing: ${INITIALIZING_REASON}`
    : 'rendering had not settled by the timeout; tracks may still be loading'
}

// A session taller than the window scrolls, and a screenshot of the viewport
// then shows a plausible browser with the bottom view cut off or the top one
// scrolled away: every filmed take spent turns shrinking tracks after a
// picture, and one found its genome view at y = -267. Reported from the DOM
// the views are laid out in, so the agent knows before it looks — and, beside
// it, what scrolls inside a track or was left out, which no screenshot shows.
// `fitReport.ts` assembles it; this measures.
function fitOf(
  session: AbstractSessionModel,
  root: ParentNode,
  { cannotFit = false } = {},
) {
  const win = root.ownerDocument?.defaultView ?? window
  const windowHeight = win.innerHeight
  const measured = overflow(root, modelHeights(session))
  const containers = new Map(
    [
      ...root.querySelectorAll<HTMLElement>('[data-testid^="view-container-"]'),
    ].map(el => [el.dataset.testid!.slice('view-container-'.length), el]),
  )
  // Only a view with no tracks of its own, a plugin view, is scanned: a
  // linear view's tracks scroll virtually and its model says so, while its
  // native boxes (the pinned-tracks block, a floating legend) are chrome.
  // It also keeps the scan off the largest DOM trees in the app.
  const pluginViewIds = new Set(
    session.views
      .filter(
        v =>
          !v.minimized &&
          typeof (v as { getTrack?: unknown }).getTrack !== 'function',
      )
      .map(v => v.id),
  )
  const clipped = openViews(session).flatMap(view => {
    const rect = containers.get(view.id)?.getBoundingClientRect()
    return rect && (rect.top < 0 || rect.bottom > windowHeight)
      ? [
          {
            viewId: view.id,
            top: rect.top,
            bottom: rect.bottom,
            windowPx: windowHeight,
          },
        ]
      : []
  })
  return fitReport(session.views, {
    port:
      measured.pageHeight > measured.windowHeight
        ? {
            windowPx: Math.round(measured.windowHeight),
            contentPx: Math.ceil(measured.pageHeight),
          }
        : undefined,
    clipped,
    scrollBoxes: [...containers].flatMap(([viewId, el]) => {
      const box = pluginViewIds.has(viewId) ? innerScrollBox(el) : undefined
      return box ? [{ viewId, ...box }] : []
    }),
    shownViewIds: containers.size ? new Set(containers.keys()) : undefined,
    cannotFit,
  })
}

// A plugin view's own native scroll box, the deepest-hidden one
function innerScrollBox(container: HTMLElement) {
  const win = container.ownerDocument.defaultView ?? window
  let best: { shownPx: number; contentPx: number } | undefined
  for (const el of container.querySelectorAll<HTMLElement>('*')) {
    // the size test first: a computed style per node of a large view is the
    // cost, and few nodes overflow at all
    const hiddenPx = el.scrollHeight - el.clientHeight
    if (
      hiddenPx > 1 &&
      hiddenPx > (best ? best.contentPx - best.shownPx : 0) &&
      /auto|scroll/.test(win.getComputedStyle(el).overflowY)
    ) {
      best = { shownPx: el.clientHeight, contentPx: el.scrollHeight }
    }
  }
  return best
}

// Neither app scrolls the document: a column inside the app scrolls, so the
// document's scrollHeight equals the window's height with a view running 700
// px past it. The overflow is the scrolling ancestor's, when one exists.
function scrollerOf(container: Element) {
  const win = container.ownerDocument.defaultView ?? window
  for (let el = container.parentElement; el; el = el.parentElement) {
    const { overflowY } = win.getComputedStyle(el)
    // a column holding an off-screen view's spacer is the port even while
    // the spacer's short height lets it read as fitting: the model heights
    // placeholderDeficit adds are what overflow it
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      (el.scrollHeight > el.clientHeight ||
        el.querySelector('[data-view-placeholder="true"]'))
    ) {
      return el
    }
  }
  return undefined
}

// The view ids each scrolling box holds, `undefined` keying the document. A
// workspace scrolls every panel on its own, so one panel fitting says nothing
// about the one beside it, and a view in a tab nobody is showing has no
// container and nothing to fit.
function scrollPorts(root: ParentNode) {
  const ports = new Map<Element | undefined, Set<string>>()
  for (const el of root.querySelectorAll<HTMLElement>(
    '[data-testid^="view-container-"]',
  )) {
    const scroller = scrollerOf(el)
    const ids = ports.get(scroller) ?? new Set<string>()
    ids.add(el.dataset.testid!.slice('view-container-'.length))
    ports.set(scroller, ids)
  }
  return ports
}

// The trailing overscroll ViewStack renders below the last view, which exists so
// a newly-added view can scroll to the middle of the port. It is room, not
// content, and it is up to 300px of a scrollHeight, so a shrink that charges it
// to the views leaves them that much short of the window — the E. coli take's
// dotplot was cut to 312px of the 600 that fit.
function overscrollHeight(scroller: Element) {
  const spacer = scroller.querySelector('[data-testid="view-stack-overscroll"]')
  return spacer ? Math.round(spacer.getBoundingClientRect().height) : 0
}

interface Measured {
  pageHeight: number
  windowHeight: number
}

// Each open top-level view's model height, which a view off screen does not
// draw at: see placeholderDeficit
type ModelHeights = ReadonlyMap<string, number>

function modelHeights(session: AbstractSessionModel): ModelHeights {
  return new Map(
    session.views.flatMap(view => {
      const { height } = viewSelf(view)
      return !view.minimized && typeof height === 'number'
        ? [[view.id, height] as const]
        : []
    }),
  )
}

/**
 * The px the views off screen in a port are short of their model heights.
 *
 * A view that has not been on screen mounts no body, only a spacer
 * (ViewContainer, useViewVisibility) at a height it remembered or estimated,
 * and that spacer is what the port's scrollHeight counts. A long session read
 * a fraction of its real overflow: three linear views of twelve tracks
 * measured 734 px over where their models needed about 2,976, so the fit cut
 * a quarter of what it had to and nine tracks stayed below the window.
 */
function placeholderDeficit(
  root: ParentNode,
  scroller: Element | undefined,
  heights: ModelHeights,
) {
  let deficit = 0
  for (const spacer of root.querySelectorAll<HTMLElement>(
    '[data-view-placeholder="true"]',
  )) {
    const container = spacer.closest<HTMLElement>(
      '[data-testid^="view-container-"]',
    )
    const id = container?.dataset.testid?.slice('view-container-'.length)
    const height = id === undefined ? undefined : heights.get(id)
    if (height !== undefined && scrollerOf(container!) === scroller) {
      deficit += Math.max(0, height - spacer.getBoundingClientRect().height)
    }
  }
  return Math.round(deficit)
}

function overflowOf(
  root: ParentNode,
  scroller: Element | undefined,
  heights: ModelHeights = new Map(),
): Measured {
  const deficit = heights.size ? placeholderDeficit(root, scroller, heights) : 0
  if (scroller) {
    return {
      pageHeight: scroller.scrollHeight - overscrollHeight(scroller) + deficit,
      windowHeight: scroller.clientHeight,
    }
  }
  const win = root.ownerDocument?.defaultView ?? window
  return {
    pageHeight: win.document.documentElement.scrollHeight + deficit,
    windowHeight: win.innerHeight,
  }
}

function excessOf(measured: Measured) {
  return measured.pageHeight - measured.windowHeight
}

// The port that overflows most, which is what a single answer reports
function overflow(root: ParentNode, heights?: ModelHeights) {
  return [...scrollPorts(root).keys()]
    .map(scroller => overflowOf(root, scroller, heights))
    .reduce(
      (worst, m) => (excessOf(m) > excessOf(worst) ? m : worst),
      overflowOf(root, undefined, heights),
    )
}

// What a shrink can leave a display, a synteny band or a dotplot at: enough to
// still read a track's name and see that it drew.
const MIN_HEIGHT_PX = 40

interface Shrinkable {
  what: string
  height: number
  setHeight: (px: number) => void
  // the height after a setHeight, which is not always the one asked for: a
  // view clamps to its own floor (SvInspector 400, Dotplot 120, ProteinView
  // 100), and a variant track to its chips plus a band
  read: () => number
  // the top-level view whose container the cut should shrink
  viewId: string
}

interface HeightSelf {
  id: string
  height?: unknown
  setHeight?: (px: number) => void
  levels?: { height?: unknown; setHeight?: (px: number) => void }[]
}

// Everything on screen whose height is its own state: each shown track's
// display, each synteny band, and a view whose height is a declared property
// rather than the sum of its tracks (a dotplot). A linear view's `height` is a
// getter over its tracks, so shrinking it is shrinking them.
function shrinkables(views: AbstractViewModel[]): Shrinkable[] {
  // a minimized view draws its header bar only, so nothing in it frees room
  return views
    .flatMap(top => drawnViews(top).map(view => ({ view, viewId: top.id })))
    .flatMap(({ view, viewId }) => {
      const v = view as unknown as HeightSelf
      const declared =
        isStateTreeNode(view) &&
        (getType(view) as { properties?: Record<string, unknown> }).properties
          ?.height !== undefined
      const own: Shrinkable[] =
        declared && typeof v.height === 'number' && v.setHeight
          ? [
              {
                what: `view ${v.id}`,
                height: v.height,
                setHeight: v.setHeight,
                read: () => v.height as number,
                viewId,
              },
            ]
          : []
      const bands = (v.levels ?? []).flatMap((level, i) =>
        typeof level.height === 'number' && level.setHeight
          ? [
              {
                what: `view ${v.id} band ${i}`,
                height: level.height,
                setHeight: level.setHeight,
                read: () => level.height as number,
                viewId,
              },
            ]
          : [],
      )
      // A minimized track draws its label bar at whatever its display's height
      // is, so cutting that height frees nothing on screen, and charging it a
      // share left the tracks that do draw short of the window (LGV's own
      // resizeTracks skips them for the same reason)
      const displays = viewTracks(view).flatMap(track => {
        if (track.minimized) {
          return []
        }
        // resizeHeight where the display has it: in grow mode it is the call
        // that leaves grow, where setHeight writes a slot nothing reads
        const d = track.activeDisplay as
          | (Record<string, unknown> & {
              setHeight?: (px: number) => void
              resizeHeight?: (distance: number) => void
            })
          | undefined
        const { setHeight, resizeHeight } = d ?? {}
        return d && typeof d.height === 'number' && (resizeHeight || setHeight)
          ? [
              {
                what: track.configuration.trackId,
                height: d.height,
                setHeight: (px: number) => {
                  if (resizeHeight) {
                    resizeHeight(px - (d.height as number))
                  } else {
                    setHeight?.(px)
                  }
                },
                read: () => d.height as number,
                viewId,
              },
            ]
          : []
      })
      return [...own, ...bands, ...displays]
    })
}

// Each laid-out view container's height, by view id. One that measures 0 is not
// laid out (a hidden tab, or jsdom), and one holding a spacer for a body off
// screen is not drawing the view: neither says anything about a cut.
function containerHeights(root: ParentNode) {
  return new Map(
    [...root.querySelectorAll<HTMLElement>('[data-testid^="view-container-"]')]
      .filter(el => !el.querySelector('[data-view-placeholder="true"]'))
      .map(el => [
        el.dataset.testid!.slice('view-container-'.length),
        el.getBoundingClientRect().height,
      ]),
  )
}

/**
 * The views whose container shrank by less than the px cut from them.
 *
 * A view's own height is not always its box's: ProteinView's `height` is only
 * its Mol* canvas, under a header that sizes itself, and a plugin view can hold
 * its box at a size of its own while what it draws scrolls inside. Either way a
 * cut can be reported that freed nothing on screen. The box is measured on
 * both sides of the cut, so any view whose model height and drawn height part
 * ways is caught, not ProteinView alone.
 */
function unshrunkViews(
  shrunk: { viewId: string; cut: { from: number; to: number } }[],
  before: Map<string, number>,
  after: Map<string, number>,
) {
  const cutBy = new Map<string, number>()
  for (const { viewId, cut } of shrunk) {
    cutBy.set(viewId, (cutBy.get(viewId) ?? 0) + cut.from - cut.to)
  }
  return [...cutBy].flatMap(([viewId, cutPx]) => {
    const from = before.get(viewId) ?? 0
    const to = after.get(viewId)
    if (!from || to === undefined) {
      return []
    }
    const shrankPx = Math.round(from - to)
    return cutPx - shrankPx > 2 ? [{ viewId, cutPx, shrankPx }] : []
  })
}

/**
 * Shrink what is open until the session fits the window, and say what moved.
 *
 * Every filmed take spent two to five screenshot rounds on this by hand: the
 * settle reported the session past the window, the agent guessed which
 * heights to cut and by how much, and looked again. The overflow is arithmetic
 * the settle already does; this spends it across every display, band and
 * dotplot in proportion to the headroom each has above the floor, so tall
 * tracks give up the most and nothing goes below readable.
 */
async function fitToWindow(
  session: AbstractSessionModel,
  settleMs: number,
  { root = document, signal }: SettleScope = {},
) {
  const viewHeights = () => modelHeights(session)
  const before = overflow(root, viewHeights())
  const excess = excessOf(before)
  if (excess <= 0) {
    return { fits: true, ...before }
  }
  // each port spends only its own overflow, on its own views; a host that
  // renders no view containers is one port, the document
  const ports = scrollPorts(root)
  const groups = ports.size
    ? [...ports].map(([scroller, ids]) => ({
        scroller,
        views: session.views.filter(v => ids.has(v.id)),
      }))
    : [{ scroller: undefined, views: session.views }]
  const boxesBefore = containerHeights(root)
  const cuts = groups.map(({ scroller, views }) => {
    const portExcess = excessOf(overflowOf(root, scroller, viewHeights()))
    if (portExcess <= 0) {
      return { scroller, atFloor: false, shrunk: [] }
    }
    const items = shrinkables(views)
    const heights = items.map(i => i.height)
    const next = scaleBandHeights(heights, -portExcess, MIN_HEIGHT_PX)
    const shrunk = items.flatMap((item, i) => {
      const asked = next[i]!
      if (asked >= item.height) {
        return []
      }
      item.setHeight(asked)
      // Reported as taken, not as asked: a view that clamped to its own floor
      // was reported cut to a height it never drew at, and the fit then read
      // the shortfall as the settle's to wait out
      const to = Math.round(item.read())
      return [
        {
          viewId: item.viewId,
          cut: {
            what: item.what,
            from: item.height,
            to,
            ...(to === asked ? {} : { asked }),
          },
        },
      ]
    })
    const freed = sum(shrunk.map(c => c.cut.from - c.cut.to))
    return { scroller, atFloor: freed < portExcess, shrunk }
  })
  const settle = await waitReady(settleMs, session, { root, signal })
  // each panel measured again on its own box, since one that now fits is no
  // longer a scroller for `overflow` to find
  const remaining = cuts.map(c => ({
    atFloor: c.atFloor,
    left: excessOf(overflowOf(root, c.scroller, viewHeights())),
  }))
  const left = Math.max(
    excessOf(overflowOf(root, undefined, viewHeights())),
    ...remaining.map(r => r.left),
  )
  const atFloor = left > 0 && remaining.some(r => r.left > 0 && r.atFloor)
  const unshrunk = unshrunkViews(
    cuts.flatMap(c => c.shrunk),
    boxesBefore,
    containerHeights(root),
  )
  return {
    fits: left <= 0 && unshrunk.length === 0,
    overflowBefore: excess,
    overflowAfter: Math.max(0, left),
    shrunk: cuts.flatMap(c => c.shrunk.map(s => s.cut)),
    ...(unshrunk.length ? { unshrunk } : {}),
    ...(left <= 0 && unshrunk.length
      ? {
          note: "a view's box shrank by less than what was cut from it, so something in it fitToWindow cannot size (a header, a panel) keeps the room, and what it draws may now be cut off inside the box",
        }
      : {}),
    ...(left > 0
      ? {
          note: atFloor
            ? `everything shrinkable is at its floor (${MIN_HEIGHT_PX} px, or a view's own where it keeps more) — hide a track or a view, or screenshot with fullPage: true`
            : 'still taller than the window after the settle — call jb.fitToWindow() again',
        }
      : {}),
    ...settle,
    // the settle's report, told that shrinking further is not the way
    ...(atFloor ? { fit: fitOf(session, root, { cannotFit: true }) } : {}),
  }
}

// A synteny view's rows count as open views (they are what shows a region and
// a track), and an agent looking at one synteny view read "3 views are open"
// with nothing saying two of them were its rows.
function parentView(session: AbstractSessionModel, view: AbstractViewModel) {
  return openViews(session).find(v => v.ownViews.includes(view))
}

function describeView(session: AbstractSessionModel, view: AbstractViewModel) {
  const v = viewSelf(view)
  const on = v.assemblyNames?.length ? ` on ${v.assemblyNames.join(', ')}` : ''
  const at = v.coarseVisibleLocStrings ? ` at ${v.coarseVisibleLocStrings}` : ''
  const parent = parentView(session, view)
  const row = parent ? `, a row of ${parent.id}` : ''
  return `${v.id} (${v.type}${on}${at}${row})`
}

function onlyView(
  session: AbstractSessionModel,
  candidates: AbstractViewModel[],
  relation: string,
  viewId?: string,
) {
  const named = candidates.find(v => v.id === viewId)
  if (named) {
    return named
  }
  const [first, ...rest] = candidates
  if (!first) {
    throw new Error('No open view')
  }
  if (rest.length) {
    throw new Error(
      `${candidates.length} views ${relation}: ${candidates.map(v => describeView(session, v)).join('; ')} — pass viewId to say which`,
    )
  }
  return first
}

function viewById(session: AbstractSessionModel, viewId?: string) {
  const candidates = openViews(session)
  if (viewId !== undefined) {
    const named = candidates.find(v => v.id === viewId)
    if (!named) {
      throw new Error(
        `No view with id "${viewId}". Open views: ${candidates.map(v => describeView(session, v)).join('; ') || 'none'}`,
      )
    }
    return named
  }
  if (!candidates.length) {
    throw new Error('No view is open — jb.loadSessionSpec can open one')
  }
  return onlyView(session, candidates, 'are open')
}

function inScope(viewId?: string) {
  return viewId === undefined ? 'open view' : `view in ${viewId}`
}

function viewScope(session: AbstractSessionModel, viewId?: string) {
  return viewId === undefined
    ? openViews(session)
    : viewAndNested(viewById(session, viewId))
}

interface JbRegion {
  refName: string
  start: number
  end: number
  assemblyName: string
}

/**
 * One place, as `loc` takes it: a locstring, or the object shape every other
 * region on this surface has — `view.visibleRegions`, a feature's own
 * coordinates — which used to reach `parseLocString` and die there with
 * "endsWith is not a function". Several places are `regions`. Extra keys pass,
 * since a feature or a `view.visibleRegions` entry goes in as it is, so a
 * misspelled `stop` reads to the end of the sequence.
 */
export type JbLoc =
  | string
  | { refName: string; start?: number; end?: number; assemblyName?: string }

function isRegionLoc(loc: unknown): loc is Exclude<JbLoc, string> {
  return (
    !!loc &&
    typeof loc === 'object' &&
    typeof (loc as { refName?: unknown }).refName === 'string' &&
    ['start', 'end'].every(key =>
      ['number', 'undefined'].includes(
        typeof (loc as Record<string, unknown>)[key],
      ),
    )
  )
}

interface GetFeaturesOptions {
  trackId: string
  loc?: JbLoc
  assembly?: string
  regions?: Exclude<JbLoc, string>[]
  viewId?: string
  byteLimit?: number
}

interface AddTrackOptions {
  location?: string | string[]
  index?: string
  assembly?: string
  name?: string
}

interface Kind {
  what: string
  is: (value: unknown) => boolean
}

type Takes<T> = { [K in keyof Required<T>]: Kind }

const aString: Kind = { what: 'a string', is: v => typeof v === 'string' }
const aNumber: Kind = {
  what: 'a number',
  is: v => typeof v === 'number' && !Number.isNaN(v),
}

function isSettings(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

const GET_FEATURES_TAKES: Takes<GetFeaturesOptions> = {
  trackId: aString,
  loc: {
    what: 'ONE place — a locstring ("ctgA:1-100") or a region object ({ refName, start, end }, start and end numbers); several regions go in regions: [...]',
    is: v => typeof v === 'string' || isRegionLoc(v),
  },
  regions: {
    what: 'a list of region objects ({ refName, start, end }, start and end numbers)',
    is: v => Array.isArray(v) && v.every(isRegionLoc),
  },
  assembly: aString,
  viewId: aString,
  byteLimit: aNumber,
}

const ADD_TRACK_TAKES: Takes<AddTrackOptions> = {
  location: {
    what: 'a URL or an absolute path, or a list of them',
    is: v =>
      typeof v === 'string' ||
      (Array.isArray(v) && v.every(l => typeof l === 'string')),
  },
  index: aString,
  assembly: aString,
  name: aString,
}

function shown(value: unknown) {
  const text =
    typeof value === 'number' || value === undefined
      ? String(value)
      : safeJson(value)
  return text.length > 200 ? `${text.slice(0, 200)}…` : text
}

function refuseUntaken(
  helper: string,
  options: unknown,
  takes: Record<string, Kind | undefined>,
  form: string,
) {
  const taken = Object.keys(takes).join(', ')
  if (!isSettings(options)) {
    throw new Error(
      `${helper} takes one object, as ${form}, of ${taken} — got ${shown(options)}`,
    )
  }
  const untaken = Object.keys(options).filter(key => !Object.hasOwn(takes, key))
  if (untaken.length) {
    throw new Error(
      `${helper} does not take ${untaken.join(', ')} — it takes ${taken}`,
    )
  }
  const wrong = Object.entries(options).flatMap(([key, value]) => {
    const kind = takes[key]
    return value !== undefined && kind && !kind.is(value)
      ? [`${key} as ${kind.what} — got ${shown(value)}`]
      : []
  })
  if (wrong.length) {
    throw new Error(`${helper} takes ${wrong.join('; ')}`)
  }
}

async function trackAssembly(
  session: AbstractSessionModel,
  conf: AnyTrackConfig,
  requested: string | undefined,
) {
  // getConfAssemblyNamesOrNone, not the assemblyNames slot: an assembly's own
  // sequence track has no such slot and answers through the assembly holding
  // it, which a session's detached copy of it finds by trackId
  const trackAssemblies = getConfAssemblyNamesOrNone(
    conf,
    session.assemblyManager,
  )
  const assemblyName = requested ?? trackAssemblies[0]
  if (assemblyName === undefined) {
    throw new Error('The track names no assembly; pass assembly explicitly')
  }
  // a named assembly the track is not on renames the region against the wrong
  // alias set and answers with the wrong assembly's coordinates, or nothing
  if (
    requested !== undefined &&
    trackAssemblies.length &&
    !trackAssemblies.some(name =>
      isSameAssemblyName(name, requested, session.assemblyManager),
    )
  ) {
    throw new Error(
      `Track "${conf.trackId}" is on ${trackAssemblies.join(', ')}, not "${requested}"`,
    )
  }
  const assembly = await session.assemblyManager.requireAssembly(assemblyName)
  return { assembly, assemblyName }
}

// the "{hg38}" a locstring may lead with, spaces dropped as parseLocString does
function locAssembly(loc: JbLoc) {
  return typeof loc === 'string'
    ? /^\{([^}]+)\}/.exec(loc.replaceAll(/\s/g, ''))?.[1]
    : loc.assemblyName
}

async function locToRegion(
  session: AbstractSessionModel,
  conf: AnyTrackConfig,
  loc: JbLoc,
  assemblyArg: string | undefined,
): Promise<JbRegion> {
  const locNames = locAssembly(loc)
  if (
    assemblyArg !== undefined &&
    locNames !== undefined &&
    !isSameAssemblyName(assemblyArg, locNames, session.assemblyManager)
  ) {
    throw new Error(
      `the region is on "${locNames}" and assembly is "${assemblyArg}" — pass one of them`,
    )
  }
  const { assembly, assemblyName } = await trackAssembly(
    session,
    conf,
    assemblyArg ?? locNames,
  )
  const parsed =
    typeof loc === 'string'
      ? parseLocString(loc, refName => assembly.isValidRefName(refName))
      : loc
  const refName = assembly.getCanonicalRefName(parsed.refName) ?? parsed.refName
  // parseLocString asks this for the string form. A region object skipping it
  // read empty on a name the assembly does not have, which is the answer this
  // surface exists to turn into an error.
  if (!assembly.isValidRefName(refName)) {
    throw new Error(
      `"${parsed.refName}" is not a sequence in ${assemblyName} — jb.sessionSummary() names what is there`,
    )
  }
  const bounds = assembly.getRegionForRefName(refName)
  if (bounds) {
    assertStartsOnSequence(parsed, bounds)
  }
  return {
    assemblyName,
    refName,
    start: parsed.start ?? bounds?.start ?? 0,
    end: parsed.end ?? bounds?.end ?? Number.MAX_SAFE_INTEGER,
  }
}

async function visibleRegionsOf(
  session: AbstractSessionModel,
  viewId: string | undefined,
  {
    preferTrackId,
    trackAssemblies = [],
    signal,
  }: {
    preferTrackId?: string
    trackAssemblies?: string[]
    signal?: AbortSignal
  } = {},
): Promise<JbRegion[]> {
  // `in`, not evaluation: visibleRegions is a getter that THROWS ("width
  // undefined") until the view's component mounts and sets a width — a
  // freshly spec-loaded view stays in that state briefly even after the
  // app-phase marker reads ready, since a view with no width has no display
  // fetching anything.
  const regionBearing = viewScope(session, viewId).filter(
    v => 'visibleRegions' in v,
  )
  if (!regionBearing.length) {
    throw new Error(
      `No ${inScope(viewId)} shows a region — pass loc, or open a linear view`,
    )
  }
  // a view on another assembly than the track would hand its region to a file
  // that has no such sequence, which answers nothing, silently
  const onTrack = onAssemblies(trackAssemblies, session.assemblyManager)
  const candidates = regionBearing.filter(v => {
    const { assemblyNames } = viewSelf(v)
    return !assemblyNames?.length || assemblyNames.some(onTrack)
  })
  if (!candidates.length) {
    throw new Error(
      `No ${inScope(viewId)} is on ${trackAssemblies.join(', ')}, only ${regionBearing.map(v => describeView(session, v)).join('; ')} — pass loc, or a view on that assembly`,
    )
  }
  // among region-bearing views, the ones actually showing the track — two
  // views on two assemblies would otherwise send the first view's namespace to
  // the second view's file, which answers nothing, silently
  const showing = candidates.filter(v =>
    viewTracks(v).some(t => t.configuration.trackId === preferTrackId),
  )
  const chosen = onlyView(
    session,
    showing.length ? showing : candidates,
    showing.length ? `show "${preferTrackId}"` : 'show a region',
    viewId,
  )
  const view = viewSelf(chosen)
  const deadline = Date.now() + 10_000
  let visible: NonNullable<ViewSelf['visibleRegions']> | undefined
  while (visible === undefined) {
    signal?.throwIfAborted()
    if (view.error !== undefined) {
      throw new Error(
        `View ${view.id} failed to initialize: ${String(view.error)} — pass loc with assembly, or open a view that loads`,
      )
    }
    if (view.initialized !== false) {
      try {
        visible = view.visibleRegions
      } catch {
        // not mounted yet
      }
    }
    if (visible?.length) {
      break
    }
    visible = undefined
    if (Date.now() >= deadline) {
      const phase = viewPhase(view)
      throw new Error(
        'reason' in phase
          ? `View ${describeView(session, chosen)} shows no region after 10 s, still ${phase.phase}: ${phase.reason}`
          : `View ${describeView(session, chosen)} shows no region — navigate with view.navToLocString, or pass loc`,
      )
    }
    await delay(250)
  }
  // the view may show another genome beside the track's
  const own = visible.filter(r => onTrack(r.assemblyName))
  if (!own.length) {
    throw new Error(
      `View ${describeView(session, chosen)} shows nothing of ${trackAssemblies.join(', ')} — navigate with view.navToLocString, or pass loc`,
    )
  }
  // whole bases: a block edge is a fractional bp, and 30000.000000000004
  // reads as a bug in every answer that echoes it
  return own.map(({ refName, start, end, assemblyName }) => ({
    refName,
    start: Math.floor(start),
    end: Math.ceil(end),
    assemblyName,
  }))
}

// The same RPCs the track's display issues, under the track's own session id
// (getConfRpcSessionId), so a shown track's parsed index and chunk cache are
// reused. Retained and released like a track does, so an un-shown track's
// worker cache is dropped once this read is done. Regions are renamed to the
// file's own refNames during serialization (RpcMethodTypeWithRenameRegions),
// and the features come back rebuilt as SimpleFeature. What crosses the worker
// boundary is bounded by the byte gate that runs first.
async function fetchFeatures(
  pluginManager: PluginManager,
  session: AbstractSessionModel,
  entry: AnyTrackConfig,
  regions: JbRegion[],
  requestedByteLimit?: number,
  callSignal?: AbortSignal,
) {
  const { trackId } = entry
  // the node a shown track reads: its adapter is in the hydrated form, which is
  // what the shown track's session id hashes
  const conf = isStateTreeNode(entry)
    ? entry
    : hydrateTrackConfig(pluginManager, entry)
  if (!conf) {
    throw new Error(
      `Track "${trackId}" cannot be read: no plugin here takes its config, of type "${String(entry.type)}"`,
    )
  }
  const adapterConfig = readConfObject(conf, 'adapter')
  const sessionId = getConfRpcSessionId(conf)
  // The adapter's own declared limit where it has one, so this does not quietly
  // disagree with the size the track's display already refuses to render —
  // the reasoning BaseTrackModel.exportByteLimit spells out for "Save track
  // data", which is the other path that fetches because someone asked rather
  // than because a view scrolled.
  const byteLimit = agentByteLimit(
    readConfObject(conf, ['adapter', 'fetchSizeLimit']),
    requestedByteLimit,
  )
  const { rpcManager } = session
  const controller = new AbortController()
  const signal = AbortSignal.any([
    controller.signal,
    ...(callSignal ? [callSignal] : []),
  ])
  // desktop's MCP relay gives up at 150s, so the read must not outlive it —
  // and an agent-triggered read of a dense region wants a ceiling either way
  const stopTimer = setTimeout(() => {
    controller.abort()
  }, 120_000)
  try {
    return await withAdapterSession(rpcManager, sessionId, async () => {
      // The agent's "region too large". A display refuses to fetch over its own
      // gate and paints the reason; this path has no display, so without the
      // same question asked here an agent that names a whole chromosome pulls it
      // — over someone else's data host, into the page it is about to
      // screenshot. Same index-only estimate the gated RPC takes first, and a
      // refusal rather than a truncation: a short answer that looked like the
      // whole answer is the failure this surface exists to prevent.
      const bytes = await rpcManager.call(
        sessionId,
        'CoreGetRegionByteEstimate',
        // eslint-disable-next-line no-restricted-syntax -- reports nothing: an agent awaits the returned features and no display or dialog exists to show a phase label or bar
        { adapterConfig, regions, scope: 'largestRegion', signal },
      )
      if (bytes !== undefined && bytes > byteLimit) {
        throw new Error(
          `region too large for jb.getFeatures: the largest region is ~${bytes} bytes against a limit of ${byteLimit}. Narrow the region, or pass an explicit byteLimit if you mean to pull this much.`,
        )
      }
      // eslint-disable-next-line no-restricted-syntax -- reports nothing: see the estimate above
      return await rpcManager.call(sessionId, 'CoreGetFeatures', {
        adapterConfig,
        regions,
        signal,
      })
    })
  } catch (e) {
    if (controller.signal.aborted) {
      throw new Error(
        `jb.getFeatures gave up on track "${trackId}" after 120s. Narrow the region, or check that its data host is answering.`,
        { cause: e },
      )
    }
    callSignal?.throwIfAborted()
    throw e
  } finally {
    clearTimeout(stopTimer)
  }
}

// A LocalPathLocation only reads under Electron: in a browser openLocation
// throws "can't use local files in the browser" at the FIRST READ, not here, so
// accepting one would report a track added and then fail inside the display
// where the agent is least likely to connect it to what it asked for.
const URL_TEXT = /^https?:\/\//
const ABSOLUTE_PATH = /^(?:\/|[a-zA-Z]:[\\/]|\\\\)/

function isFileLocationText(spec: string) {
  return URL_TEXT.test(spec) || ABSOLUTE_PATH.test(spec)
}

function fileLocation(spec: string): FileLocation {
  if (URL_TEXT.test(spec)) {
    return { uri: spec, locationType: 'UriLocation' }
  }
  // The app's working directory is not the agent's, and a relative path
  // resolves against the app's: under a packaged app that is "/", so the read
  // fails at the first fetch and reports through the display, not here.
  if (!ABSOLUTE_PATH.test(spec)) {
    throw new Error(
      `jb.addTrack needs an absolute local path or a URL: "${spec}" is relative and would resolve against the app's working directory, not yours; a track the catalog holds is shown with view.launchTrack(trackId), and jb.session.trackCatalog lists them.`,
    )
  }
  if (!isElectron) {
    throw new Error(
      `jb.addTrack needs a URL in a browser, and "${spec}" is a local path. JBrowse Web cannot read local files except through the Add track file picker, which needs a real file chosen by hand.`,
    )
  }
  return { localPath: spec, locationType: 'LocalPathLocation' }
}

// A stacked set of bigWigs is one track over a MultiWiggleAdapter, which the
// per-file guesser cannot express — the web take hand-wrote the config. The
// subadapters form rather than the `bigWigs` shorthand: that one takes
// absolute URLs only, and desktop's locations are paths.
// the file's name without its bigWig extension, or undefined for any other file
function bigWigStem(location: string) {
  return stemFor(fileNameOf(location), 'BigWigAdapter')
}

function multiWiggleTrackConf(locations: string[], assemblyName: string) {
  const stems = locations.map(l => bigWigStem(l))
  const notBigWig = locations.filter((_, i) => stems[i] === undefined)
  if (notBigWig.length) {
    throw new Error(
      `jb.addTrack takes a list of locations only for bigWigs (one stacked MultiQuantitativeTrack); not bigWig: ${notBigWig.join(', ')}. Add other formats one at a time.`,
    )
  }
  const adapter = {
    type: 'MultiWiggleAdapter',
    subadapters: locations.map((l, i) => ({
      type: 'BigWigAdapter',
      name: stems[i],
      bigWigLocation: fileLocation(l),
    })),
  }
  return {
    trackId: `multiwiggle-${objectHash(adapter).slice(0, 8)}`,
    type: 'MultiQuantitativeTrack',
    name: stems.join(', '),
    assemblyNames: [assemblyName],
    adapter,
  }
}

interface SlotDescription {
  type: string
  description?: string
  defaultValue?: unknown
  /** a nested object's own slots, and the slot a bare string or number lifts into */
  slots?: Record<string, SlotDescription>
  shorthand?: Partial<Record<ShorthandForm, string>>
  /** a list's entry: one object's slots, or under `oneOf` each `type` a union list takes */
  items?: SlotDescription
  oneOf?: Record<string, SlotDescription>
}

function describeSchema(type: mst.IAnyType): SlotDescription | undefined {
  const meta = getConfigurationSchemaMetadata(type)
  if (meta) {
    const shorthand = shorthandTargets(meta)
    return {
      type: meta.name,
      slots: slotTree(type),
      ...(Object.keys(shorthand).length > 0 ? { shorthand } : {}),
    }
  }
  const bare = mst.unwrapType(type)
  const array = mst.asArrayType(bare)
  if (array) {
    const items = describeSchema(array.getChildType())
    return items ? { type: 'array', items } : undefined
  }
  if (mst.isUnionType(bare)) {
    const members = [bare.getSubTypes()]
      .flat()
      .flatMap(sub =>
        sub && typeof sub === 'object' ? [describeSchema(sub)] : [],
      )
      .filter(d => d !== undefined)
    return members.length > 0
      ? {
          type: 'union',
          oneOf: Object.fromEntries(members.map(m => [m.type, m])),
        }
      : undefined
  }
  return undefined
}

// Vocabulary introspection: every config slot a config node's schema defines,
// read off the schema rather than the live node, so code never has to guess
// which settings keys exist — an unknown key is not an error, only an entry in
// applyDisplaySettings' `unapplied` list. A nested object (`facet`, `encoding`)
// lists its own slots and the slot its string shorthand lifts into, and a list
// of them (`marks`, `transform`) its entry's.
function slotTree(
  confOrType: AnyConfigurationModel | mst.IAnyType,
): Record<string, SlotDescription> {
  const definition = getConfigurationSchemaDefinition(confOrType) ?? {}
  return Object.fromEntries(
    Object.entries(definition).flatMap(
      ([name, def]): [string, SlotDescription][] => {
        if (isSlotDefinitionEntry(def)) {
          return [
            [
              name,
              {
                type: def.type,
                ...(def.description ? { description: def.description } : {}),
                defaultValue: def.defaultValue,
              },
            ],
          ]
        }
        const described = mst.isType(def) ? describeSchema(def) : undefined
        return described ? [[name, described]] : []
      },
    ),
  )
}

// A browser agent's tool clips a result at 1,000 characters, and a whole
// display's slot tree runs past 30,000, so the answer is one line per slot and
// a path asks for the rest.
const SLOTS_ANSWER_CHARS = 900

function membersOf(d: SlotDescription) {
  return d.slots ?? d.items?.slots
}

function variantsOf(d: SlotDescription) {
  return d.oneOf ?? d.items?.oneOf
}

function slotBrief(d: SlotDescription, whole: boolean) {
  const members = membersOf(d)
  const variants = Object.keys(variantsOf(d) ?? {})
  const type = variants.length
    ? whole
      ? variants.join(' | ')
      : `one of ${variants.length} types`
    : (d.items?.type ?? d.type)
  const shape = d.items ? `[${type}]` : type
  return members && whole && !d.items
    ? `${shape} { ${Object.keys(members).join(', ')} }`
    : shape
}

function briefSlots(tree: Record<string, SlotDescription>) {
  const brief = (whole: boolean) =>
    Object.fromEntries(
      Object.entries(tree).map(([name, d]) => [name, slotBrief(d, whole)]),
    )
  const whole = brief(true)
  return JSON.stringify(whole).length <= SLOTS_ANSWER_CHARS
    ? whole
    : brief(false)
}

function slotAt(
  tree: Record<string, SlotDescription>,
  path: string,
): SlotDescription {
  const [head = '', ...rest] = path.split('.')
  const found = Object.hasOwn(tree, head) ? tree[head] : undefined
  if (!found) {
    throw new Error(
      `No slot "${head}" here — it has ${Object.keys(tree).join(', ') || 'none'}`,
    )
  }
  const inner = rest.length
    ? (membersOf(found) ?? variantsOf(found))
    : undefined
  if (rest.length && !inner) {
    throw new Error(`"${head}" is a ${found.type}, with no members`)
  }
  return inner ? slotAt(inner, rest.join('.')) : found
}

function variantList(path: string, names: string[]) {
  return JSON.stringify(names).length <= SLOTS_ANSWER_CHARS / 2
    ? names
    : `${names.length} types, ${names.slice(0, 3).join(', ')}, …: describe one by path, as '${path}.${names[0]}'`
}

function slotAnswer(path: string, d: SlotDescription) {
  const members = membersOf(d)
  const variants = variantsOf(d)
  const defaultJson = 'defaultValue' in d ? safeJson(d.defaultValue) : ''
  return {
    path,
    type: d.items ? `[${d.items.type}]` : d.type,
    ...(d.description ? { description: d.description } : {}),
    ...('defaultValue' in d
      ? {
          defaultValue:
            defaultJson.length > 200
              ? describeBrief(d.defaultValue)
              : d.defaultValue,
        }
      : {}),
    ...(d.shorthand ? { shorthand: d.shorthand } : {}),
    ...(members ? { slots: briefSlots(members) } : {}),
    ...(variants ? { oneOf: variantList(path, Object.keys(variants)) } : {}),
  }
}

/**
 * A config's slots, one line each: a slot's type, an object slot's members,
 * a list's entry type. `path` ('rows', 'rows.sort', 'marks.encoding',
 * 'transform.bin') describes one slot: its description, default, shorthand
 * and members.
 */
function describeSlots(
  confOrType: AnyConfigurationModel | mst.IAnyType,
): Record<string, string>
function describeSlots(
  confOrType: AnyConfigurationModel | mst.IAnyType,
  path: string,
): ReturnType<typeof slotAnswer>
function describeSlots(
  confOrType: AnyConfigurationModel | mst.IAnyType,
  path?: string,
) {
  const tree = slotTree(confOrType)
  return path === undefined
    ? briefSlots(tree)
    : slotAnswer(path, slotAt(tree, path))
}

// The raw primitive under all of the above: Claude-authored code against the
// live model graph. The renderer already runs with nodeIntegration and the
// bridge socket is user-only, so this grants what the surface as a whole
// already grants — expressed directly instead of through a curated verb.
// The re-export registry is what pluginManager.jbrequire serves, the modules
// external plugins link against. It stays empty until a runtime plugin loads,
// and a loaded plugin fills it with the product's map, which serves
// display-kit, display-ui and render-core beside core — so this fills only an
// empty registry, and a product that can name its own map passes it.
export async function ensureReExports(
  load: ReExportRegistryLoader = () =>
    import('@jbrowse/core/ReExports/modules'),
) {
  if (!hasReExports()) {
    setReExportRegistry((await load()).default)
  }
}

function hasReExports() {
  return isReExportRegistryComplete()
}

export interface JbApiOptions {
  /**
   * Told about every notification a settle inside this object consumed.
   *
   * A toast is delivered to a caller once, by identity, so a settle is a
   * CONSUMER: `await jb.waitReady(...)` followed by `return 'ok'` used to drop
   * whatever fired during the call, while the MCP envelope goes on promising
   * that every result carries the session's notifications. Desktop passes a
   * sink and merges what it collects into the envelope; jbrowse-web passes
   * none, because in a browser the settle result IS where an agent reads them.
   */
  onNotifications?: (
    notifications: { level: string; message: string }[],
  ) => void
  /** Stops every wait and read this object runs, throwing its reason. */
  signal?: AbortSignal
  /** The product's module map, which `jb.ensureRequire` fills an empty registry with. */
  reExports?: ReExportRegistryLoader
  /** Drained into every settle. */
  pageErrors?: () => PageError[]
}

// The helper library an agent drives the app through. Built from the plugin
// manager alone, so one of these serves a whole app rather than one session —
// which is what lets jbrowse-web hand the same object to every caller for the
// life of a plugin manager.
export function createJbApi(
  pluginManager: PluginManager,
  options: JbApiOptions = {},
) {
  const { signal } = options
  // Resolved per call, never captured: jb.loadSessionSpec REPLACES the session,
  // and a helper bound to the old one keeps answering from a detached tree —
  // which reads as stale data rather than throwing, so the agent is told about
  // a session that no longer exists. `jb.session` is how code re-reads it after
  // a spec load.
  const live = () => {
    const current = sessionOf(pluginManager)
    if (!current) {
      throw new Error(
        'No session is open, so there is nothing for this helper to read. Build one with jb.loadSessionSpec({ views: [...] }), which needs no session of its own, or load a config with the open tool.',
      )
    }
    return current
  }
  // Every settle an agent can reach goes through here, so a notification
  // cannot be consumed by one of these helpers without the caller hearing
  // about it. A call that skipped its settle (settleMs: 0) leaves the page
  // errors buffered for the jb.waitReady that batches it.
  // a declaration, not a generic arrow: `<T>(x: T) => …` in a .ts file is a
  // JSX tag to babel, which is what jest parses these with
  function reported<T extends object>(settle: T) {
    const messages = (settle as { notifications?: unknown }).notifications
    if (Array.isArray(messages) && messages.length > 0) {
      options.onNotifications?.(
        messages as { level: string; message: string }[],
      )
    }
    const pageErrors = 'settled' in settle ? (options.pageErrors?.() ?? []) : []
    return pageErrors.length > 0 ? { ...settle, pageErrors } : settle
  }
  const jb = {
    help: JB_HELP,
    docs: (topic?: string) => jbDocs(topic),
    get session() {
      return live()
    },
    get rootModel() {
      return pluginManager.rootModel
    },
    get pluginManager() {
      return pluginManager
    },
    require: (lib: Parameters<PluginManager['jbrequire']>[0]): unknown => {
      if (typeof lib === 'string' && !hasReExports()) {
        throw new Error(
          `jb.require('${lib}') has no module registry to read yet — await jb.ensureRequire() once first; jb.require stays synchronous after that`,
        )
      }
      return pluginManager.jbrequire(lib)
    },
    ensureRequire: () => ensureReExports(options.reExports),
    mst,
    mobx,
    readConfObject,
    getConf,
    describeSlots,
    // a default because an omitted number made the deadline NaN, and a view
    // that never readied then held the call open to the relay's own timeout
    waitReady: async (timeoutMs = 30_000) =>
      reported(await waitReady(timeoutMs, live(), { signal })),
    sessionSummary: () => sessionSummary(live()),
    loadSessionSpec: async (spec: Record<string, unknown>, settleMs?: number) =>
      reported(await loadSpec(pluginManager, { spec, settleMs, signal })),
    addView: async (spec: ViewSpec, settleMs = SPEC_SETTLE_DEFAULT_MS) =>
      reported(await addView(pluginManager, live(), spec, settleMs, signal)),
    fitToWindow: async (settleMs = 30_000) =>
      reported(await fitToWindow(live(), settleMs, { signal })),
    addTrack: async (opts: AddTrackOptions) =>
      reported(addTrack(pluginManager, live(), opts)),
    getFeatures: async (fetchArgs: GetFeaturesOptions, ...extra: never[]) => {
      refuseUntaken(
        'jb.getFeatures',
        fetchArgs,
        GET_FEATURES_TAKES,
        "jb.getFeatures({ trackId, loc: 'ctgA:1-100' })",
      )
      if (extra.length) {
        throw new Error(
          `jb.getFeatures takes one object, as jb.getFeatures({ trackId, loc: 'ctgA:1-100' }): loc and the other options go inside it, and ${extra.length} more argument${extra.length > 1 ? 's' : ''} came after it`,
        )
      }
      if (fetchArgs.loc !== undefined && fetchArgs.regions !== undefined) {
        throw new Error(
          'jb.getFeatures takes loc or regions, not both — loc is one place, regions several',
        )
      }
      const session = live()
      const conf = session.getTrackById(fetchArgs.trackId)
      if (!conf) {
        throw new Error(
          `No track with trackId "${fetchArgs.trackId}" — jb.session.trackCatalog lists what is available`,
        )
      }
      // `regions` entries go through locToRegion as `loc` does. Passed
      // straight to the fetch they skipped the canonical rename, and an entry
      // carrying no assemblyName reached renameRegionsIfNeeded with nothing to
      // rename against — an alias spelling then read empty and said nothing.
      const regions = fetchArgs.regions
        ? await Promise.all(
            fetchArgs.regions.map(region =>
              locToRegion(session, conf, region, fetchArgs.assembly),
            ),
          )
        : fetchArgs.loc !== undefined
          ? [
              await locToRegion(
                session,
                conf,
                fetchArgs.loc,
                fetchArgs.assembly,
              ),
            ]
          : await visibleRegionsOf(session, fetchArgs.viewId, {
              preferTrackId: conf.trackId,
              trackAssemblies:
                fetchArgs.assembly === undefined
                  ? getConfAssemblyNamesOrNone(conf, session.assemblyManager)
                  : [
                      (await trackAssembly(session, conf, fetchArgs.assembly))
                        .assemblyName,
                    ],
              signal,
            })
      return fetchFeatures(
        pluginManager,
        session,
        conf,
        regions,
        fetchArgs.byteLimit,
        signal,
      )
    },
  }
  return jb
}

export type JbApi = ReturnType<typeof createJbApi>

const SHOW_ROUTE =
  'show it, or any catalog track, with await view.launchTrack(trackId, { settings }), or view.launchTrack(trackId, { level: i, settings }) for band i of a synteny view'

// what jb.addTrack took when it also showed the track
const SHOWING_KEYS = ['trackId', 'settings', 'show', 'viewId', 'settleMs']

/**
 * A file added to the session's tracks, its config guessed from the file's
 * name, and shown nowhere: showing is view.launchTrack, as for any track.
 */
function addTrack(
  pluginManager: PluginManager,
  session: AbstractSessionModel,
  args: AddTrackOptions,
) {
  const showing = isSettings(args)
    ? SHOWING_KEYS.filter(key => Object.hasOwn(args, key))
    : []
  if (showing.length) {
    throw new Error(
      `jb.addTrack adds a file to the session's tracks and shows nothing, so it does not take ${showing.join(', ')}: ${SHOW_ROUTE}`,
    )
  }
  refuseUntaken(
    'jb.addTrack',
    args,
    ADD_TRACK_TAKES,
    'jb.addTrack({ location })',
  )
  if (
    typeof args.location === 'string' &&
    !isFileLocationText(args.location) &&
    session.getTrackById(args.location)
  ) {
    throw new Error(
      `"${args.location}" is a trackId the catalog holds, and location takes a URL or an absolute path: ${SHOW_ROUTE}`,
    )
  }
  if (!isSessionWithAddSessionTrack(session)) {
    throw new Error('This session cannot add tracks')
  }
  const location = args.location ?? ''
  if (!location.length) {
    throw new Error(
      `jb.addTrack needs a location, an absolute local path or a URL, to add a file; a track the catalog already holds needs no adding: ${SHOW_ROUTE}`,
    )
  }
  const requested = args.assembly ?? session.assemblyNames[0]
  if (requested === undefined) {
    throw new Error('The session has no assemblies to attach the track to')
  }
  // resolved to the session's own spelling: an alias ("vvx" for "volvox",
  // "GRCh38" for "hg38") names the assembly and would otherwise be refused
  const assembly = session.assemblyNames.find(name =>
    isSameAssemblyName(name, requested, session.assemblyManager),
  )
  if (assembly === undefined) {
    throw new Error(
      `Assembly "${requested}" is not in this session (has: ${session.assemblyNames.join(', ')})`,
    )
  }
  const conf = Array.isArray(location)
    ? multiWiggleTrackConf(location, assembly)
    : guessTrackConfForLocation(
        fileLocation(location),
        args.index === undefined ? undefined : fileLocation(args.index),
        pluginManager,
        assembly,
      )
  session.addSessionTrackConf({
    ...conf,
    ...(args.name === undefined ? {} : { name: args.name }),
  })
  return {
    trackId: conf.trackId,
    trackType: conf.type,
    assembly,
    adapterType: conf.adapter.type,
  }
}

/**
 * One view from one spec entry, into the open session, through the same
 * launcher extension point `jb.loadSessionSpec` takes for each of its views —
 * so the entry means the same thing in both places, a ProteinView's
 * `connectedView` included. `session.launchView` is the other route and does
 * not: it is `addView` with a snapshot, so it never runs a view's launcher.
 *
 * A key the view does not take throws before anything opens. A spec has no
 * return channel and launches anyway with an error toast; an awaited call has
 * one, and a view that opened without the setting the agent typed is the
 * quietly-wrong answer this surface exists to refuse.
 */
async function addView(
  pluginManager: PluginManager,
  session: AbstractSessionModel,
  spec: ViewSpec,
  settleMs: number,
  signal?: AbortSignal,
) {
  if (typeof spec !== 'object' || typeof spec.type !== 'string') {
    throw new Error(
      'jb.addView takes one view spec — an entry of a session spec\'s "views" array, e.g. { type: "LinearGenomeView", assembly, loc, tracks } (docs topic "session-spec")',
    )
  }
  const unlaunchable = viewTypeProblem(pluginManager, spec.type)
  if (unlaunchable) {
    throw new Error(unlaunchable)
  }
  const { view: entry, problem } = await launchableSpecView(pluginManager, spec)
  if (problem) {
    throw new Error(
      `${problem} — nothing was opened. docs topic "session-spec" lists the keys ${entry.type} takes`,
    )
  }
  const { created, view, failure } = await launchSpecView(
    session,
    pluginManager,
    entry,
  )
  if (failure) {
    throw new Error(failure.message, { cause: failure.cause })
  }
  if (!view) {
    throw new Error(`${entry.type} opened no view`)
  }
  const summary = {
    viewId: view.id,
    ...(created.length > 1 ? { created: created.map(v => v.id) } : {}),
  }
  return settleMs > 0
    ? { ...summary, ...(await waitReady(settleMs, session, { signal })) }
    : summary
}

// Under the 45 s one evaluation gets from the Claude in Chrome extension: a
// cold hosted config settling for the full minute answered nothing there,
// while the settle result already names what is still not ready
const SPEC_SETTLE_DEFAULT_MS = 30_000

async function loadSpec(
  pluginManager: PluginManager,
  args: { spec: unknown; settleMs?: number; signal?: AbortSignal },
) {
  const spec = args.spec
  const valid =
    typeof spec === 'object' &&
    spec !== null &&
    Array.isArray((spec as { views?: unknown }).views)
  if (!valid) {
    throw new Error('loadSessionSpec needs a spec object with a views array')
  }
  await loadSessionSpec(
    spec as Parameters<typeof loadSessionSpec>[0],
    pluginManager,
  )
  // the session was REPLACED by the spec load — settle against the new one
  const session = sessionOf(pluginManager)
  const settleMs = args.settleMs ?? SPEC_SETTLE_DEFAULT_MS
  const settle =
    settleMs > 0
      ? await waitReady(settleMs, session, { signal: args.signal })
      : {}
  return {
    ...settle,
    ...(session ? { session: sessionSummary(session) } : {}),
  }
}
