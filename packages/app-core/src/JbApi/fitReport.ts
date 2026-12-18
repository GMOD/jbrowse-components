import { getSnapshot, isStateTreeNode } from '@jbrowse/mobx-state-tree'

import type { AbstractViewModel } from '@jbrowse/core/util/types'

/**
 * The settle's `fit` report: what a viewport screenshot of the session does not
 * show. An agent checks its work by screenshot, and a screenshot cannot see a
 * view below the window, rows scrolled inside a track, or features a layout
 * left out — each looks like a browser that drew everything it had.
 *
 * Assembled here from the live models and a handful of DOM measurements taken
 * by the caller (`jbApi.ts`), so the per-family rules are testable on stub
 * sessions. Track scroll is virtual — a canvas painted at `-scrollTop` — so
 * no DOM box shows it, and every track rule reads its display's model.
 */

export type FitVerdict = 'hides' | 'overflows' | 'cannotFit'

export interface HiddenItem {
  viewId: string
  trackId?: string
  // clipped and deep: the px on screen and the px there are
  shownPx?: number
  contentPx?: number
  // cut: how many of `unit` were left out
  count?: number
  unit?: string
  why: 'clipped' | 'deep' | 'cut'
  pinned?: true
  do?: string
}

export interface FitReport {
  verdict?: FitVerdict
  port?: { windowPx: number; contentPx: number }
  hidden?: HiddenItem[]
  more?: number
  overplotted?: { trackId: string; rowsPerPx: number }[]
  do?: string
}

/** What the caller measured off the DOM. */
export interface FitMeasure {
  // the worst scroll port, present only when its content runs past it
  port?: { windowPx: number; contentPx: number }
  // view containers running past the window, in window coordinates
  clipped: { viewId: string; top: number; bottom: number; windowPx: number }[]
  // native scroll boxes inside a view container: a plugin view's own scroll
  scrollBoxes: { viewId: string; shownPx: number; contentPx: number }[]
  // the top-level views with a laid-out container; undefined is all of them
  shownViewIds?: ReadonlySet<string>
  // set by jb.fitToWindow when everything left is at its floor
  cannotFit?: boolean
}

// A result the browser tool returns whole: Claude in Chrome clips at 1,000
// characters, and the settle carries more than this beside it
const REPORT_BUDGET = 600
const MAX_HIDDEN = 5
const MAX_OVERPLOTTED = 3

// A px item is reported once this much of it is hidden: a few px of a deep
// stack is the bottom edge of a row, not content a reader misses
function hidesEnough(hiddenPx: number, contentPx: number) {
  return hiddenPx >= Math.max(24, 0.15 * contentPx)
}

type Display = Record<string, unknown> & {
  type?: string
  configuration?: unknown
}

interface TrackLike {
  configuration: { trackId: string }
  activeDisplay?: Display
  minimized?: boolean
}

interface ViewLike {
  id: string
  minimized?: boolean
  type?: string
  height?: unknown
  setHeight?: unknown
  views?: unknown[]
  getTrack?: unknown
  ownTracks?: TrackLike[]
}

/**
 * A view and the views nested in it, less any minimized one and what it
 * holds: a minimized view draws its header bar only, so nothing in it is
 * on screen to hide or to give up room.
 */
export function drawnViews(view: AbstractViewModel): AbstractViewModel[] {
  // optional because a view plugin built against an older core lacks it
  const v = view as { minimized?: boolean; ownViews?: AbstractViewModel[] }
  return v.minimized ? [] : [view, ...(v.ownViews ?? []).flatMap(drawnViews)]
}

const num = (v: unknown) => (typeof v === 'number' && v > 0 ? v : 0)

// `jb.session.views[0].views[1]`: an index path, since a lookup by id needs
// `=` and Claude in Chrome refuses a result that reads as a query string
function viewPaths(views: AbstractViewModel[]) {
  const paths = new Map<string, string>()
  const walk = (view: ViewLike, path: string) => {
    paths.set(view.id, path)
    for (const [i, sub] of (view.views ?? []).entries()) {
      if (sub && typeof (sub as ViewLike).id === 'string') {
        walk(sub as ViewLike, `${path}.views[${i}]`)
      }
    }
  }
  for (const [i, view] of views.entries()) {
    walk(view, `jb.session.views[${i}]`)
  }
  return paths
}

// A height someone chose: the display config's own slot (a snapshot leaves a
// slot at its default out), which a drag, a spec or a config writes, or a px
// row step. jb.fitToWindow writes the slot too, so a fitted track reads
// pinned until the batch that sizes views takes the fit over.
function isPinned(d: Display) {
  const conf = d.configuration as Record<string, unknown> | undefined
  const snap: Record<string, unknown> | undefined =
    conf && isStateTreeNode(conf) ? getSnapshot(conf) : conf
  return snap?.height !== undefined || typeof d.rowStep === 'number'
}

type Family =
  | 'features'
  | 'variants'
  | 'marks'
  | 'wiggle'
  | 'maf'
  | 'multiway'
  | undefined

function familyOf(d: Display): Family {
  const type = d.type ?? ''
  // Alignments are out: their scrollableHeight counts reads off screen, since
  // the loaded region spans the visible span plus half a screen each side —
  // 100 reads at ctgA:1000-5000 seen from ctgA:7001-10000 read 695 px
  // scrollable with no read on screen. In once depth counts on-screen reads.
  // Hi-C and LD clip on purpose (a triangle cut at the track's foot), and a
  // synteny or dotplot display has no rows to hide.
  if (/Alignments|Hic|^LD|Synteny|Dotplot/.test(type)) {
    return type === 'MultiWaySyntenyDisplay' ? 'multiway' : undefined
  }
  if (type === 'LinearMafDisplay') {
    return 'maf'
  }
  if (type === 'LinearMarkDisplay' || type === 'LinearManhattanDisplay') {
    return 'marks'
  }
  if ('recordsHiddenCount' in d) {
    return 'variants'
  }
  if ('truncatedFeatureCount' in d) {
    return 'features'
  }
  if ('isDensityMode' in d && 'numRows' in d) {
    return 'wiggle'
  }
  return undefined
}

function rowsPerPx(rowHeight: unknown, rows: unknown) {
  const h = num(rowHeight)
  return h && h < 1 && num(rows) > 1 ? Math.round(10 / h) / 10 : undefined
}

interface Probe {
  hidden: Omit<HiddenItem, 'viewId' | 'trackId'>[]
  rowsPerPx?: number
}

const FIT_ROWS = "applyDisplaySettings({ rows: { step: 'fit' } })"

function deepRows(d: Display, track: string | undefined, settle: string) {
  const shownPx = num(d.height)
  const hiddenPx = num(d.scrollableHeight)
  return hidesEnough(hiddenPx, shownPx + hiddenPx)
    ? [
        {
          why: 'deep' as const,
          shownPx: Math.round(shownPx),
          contentPx: Math.round(shownPx + hiddenPx),
          ...(track ? { do: `${track}.${settle}` } : {}),
        },
      ]
    : []
}

// What one display hides, by its family's own signal
function probe(d: Display, track: string | undefined): Probe {
  const display = track ? `${track}.activeDisplay` : undefined
  switch (familyOf(d)) {
    case 'features': {
      const shownPx = num(d.height)
      const hiddenPx = num(d.scrollableHeight)
      const truncated = num(d.truncatedFeatureCount)
      // Fixed and grow scroll, and any px of a feature stack is a real row of
      // features. Fit, the default, gives up labels and squeezes first, which
      // is the summary the guidance asks for, not content hidden: reported, it
      // called every ordinary gene track "hides", and its own `do` led back
      return {
        hidden: [
          ...(d.heightMode !== 'fit' && hiddenPx > 0
            ? [
                {
                  why: 'deep' as const,
                  shownPx: Math.round(shownPx),
                  contentPx: Math.round(shownPx + hiddenPx),
                  ...(track
                    ? {
                        do: `${track}.applyDisplaySettings({ heightMode: 'fit' })`,
                      }
                    : {}),
                },
              ]
            : []),
          ...(truncated
            ? [{ why: 'cut' as const, count: truncated, unit: 'features' }]
            : []),
        ],
      }
    }
    case 'variants': {
      const records = num(d.recordsHiddenCount)
      return {
        hidden: [
          ...deepRows(d, track, FIT_ROWS),
          ...(records
            ? [
                {
                  why: 'cut' as const,
                  count: records,
                  unit: 'records',
                  ...(display ? { do: `${display}.showAllRecordRows()` } : {}),
                },
              ]
            : []),
        ],
        rowsPerPx: rowsPerPx(d.effectiveRowHeight, d.nrow),
      }
    }
    case 'marks':
      return {
        hidden: deepRows(d, track, FIT_ROWS),
        rowsPerPx:
          d.drawnRowStep === 'fit'
            ? rowsPerPx(d.effectiveRowHeight, d.rowCount)
            : undefined,
      }
    case 'wiggle':
      // WiggleHint's rule: sub-pixel rows outside an overlay and density,
      // where a thousand-sample stack is the intended cohort view
      return {
        hidden: [],
        rowsPerPx:
          d.isOverlay || d.isDensityMode
            ? undefined
            : rowsPerPx(d.effectiveRowHeight, d.numRows),
      }
    case 'maf':
      return { hidden: [], rowsPerPx: rowsPerPx(d.effectiveRowHeight, d.nrow) }
    case 'multiway': {
      const lanes = num(d.lanesPastCapacity)
      const height = num(d.height)
      const grow = `setHeight(${Math.round(height + num(d.scrollableHeight))})`
      return {
        hidden: [
          ...deepRows(d, display, grow),
          ...(lanes
            ? [{ why: 'cut' as const, count: lanes, unit: 'lanes' }]
            : []),
        ],
      }
    }
    default:
      return { hidden: [] }
  }
}

const RANK = { clipped: 0, deep: 1, cut: 2 }

function weight(item: HiddenItem) {
  return item.why === 'cut'
    ? (item.count ?? 0)
    : (item.contentPx ?? 0) - (item.shownPx ?? 0)
}

function tracksHidden(views: AbstractViewModel[], shown?: ReadonlySet<string>) {
  const paths = viewPaths(views)
  const hidden: HiddenItem[] = []
  const overplotted: { trackId: string; rowsPerPx: number }[] = []
  const tracks: { viewId: string; path?: string; t: TrackLike }[] = []
  for (const top of views) {
    if (shown && !shown.has(top.id)) {
      continue
    }
    for (const view of drawnViews(top) as unknown as ViewLike[]) {
      const path =
        typeof view.getTrack === 'function' ? paths.get(view.id) : undefined
      for (const t of view.ownTracks ?? []) {
        tracks.push({ viewId: view.id, path, t })
      }
    }
  }
  for (const { viewId, path, t } of tracks) {
    const d = t.activeDisplay
    if (!d || t.minimized) {
      continue
    }
    const { trackId } = t.configuration
    const track = path ? `${path}.getTrack('${trackId}')` : undefined
    let found: Probe
    let pinned: boolean
    try {
      found = probe(d, track)
      pinned = isPinned(d)
    } catch {
      // a getter that throws before the display has a width hides nothing
      // a settle can name
      continue
    }
    for (const { do: call, ...item } of found.hidden) {
      // a pinned height is someone's choice: its `do` may summarize, never
      // resize on its own
      const resizes = call !== undefined && /setHeight|showAll/.test(call)
      hidden.push({
        viewId,
        trackId,
        ...item,
        ...(pinned ? { pinned: true as const } : {}),
        ...(call && !(pinned && resizes) ? { do: call } : {}),
      })
    }
    if (found.rowsPerPx !== undefined) {
      overplotted.push({ trackId, rowsPerPx: found.rowsPerPx })
    }
  }
  return { hidden, overplotted, paths }
}

// The tallest shown track, the one collapsing frees the most
function collapseCall(views: AbstractViewModel[], paths: Map<string, string>) {
  let best: { call: string; height: number } | undefined
  for (const view of views.flatMap(drawnViews) as unknown as ViewLike[]) {
    const path = paths.get(view.id)
    if (!path || typeof view.getTrack !== 'function') {
      continue
    }
    for (const t of view.ownTracks ?? []) {
      const height = t.minimized ? 0 : num(t.activeDisplay?.height)
      if (height > (best?.height ?? 0)) {
        best = {
          call: `${path}.getTrack('${t.configuration.trackId}').setMinimized(true)`,
          height,
        }
      }
    }
  }
  return best?.call
}

function clippedItems(measure: FitMeasure): HiddenItem[] {
  return measure.clipped.map(({ viewId, top, bottom, windowPx }) => ({
    viewId,
    why: 'clipped' as const,
    shownPx: Math.max(
      0,
      Math.round(Math.min(bottom, windowPx) - Math.max(top, 0)),
    ),
    contentPx: Math.round(bottom - top),
  }))
}

function scrollBoxItems(
  measure: FitMeasure,
  views: AbstractViewModel[],
  paths: Map<string, string>,
): HiddenItem[] {
  const byId = new Map(
    views.map(v => [v.id, v as unknown as ViewLike] as const),
  )
  return measure.scrollBoxes
    .filter(b => hidesEnough(b.contentPx - b.shownPx, b.contentPx))
    .map(({ viewId, shownPx, contentPx }) => {
      const view = byId.get(viewId)
      const height = num(view?.height)
      const path = paths.get(viewId)
      return {
        viewId,
        why: 'deep' as const,
        shownPx: Math.round(shownPx),
        contentPx: Math.round(contentPx),
        ...(path && height && typeof view?.setHeight === 'function'
          ? {
              do: `${path}.setHeight(${Math.round(height + contentPx - shownPx)})`,
            }
          : {}),
      }
    })
}

/**
 * The `fit` report, or undefined when a screenshot of the viewport shows all
 * there is. `overplotted` is information, not hidden content: rows below a px
 * drew, as a smear, and nothing an agent pastes makes them readable without
 * a choice (fewer rows, a heatmap), so it carries no `do` and no verdict.
 */
export function fitReport(
  views: AbstractViewModel[],
  measure: FitMeasure,
): FitReport | undefined {
  const {
    hidden: inTracks,
    overplotted,
    paths,
  } = tracksHidden(views, measure.shownViewIds)
  const hidden = [
    ...clippedItems(measure),
    ...scrollBoxItems(measure, views, paths),
    ...inTracks,
  ].sort((a, b) => RANK[a.why] - RANK[b.why] || weight(b) - weight(a))
  const overflows = measure.port !== undefined || measure.clipped.length > 0
  if (!overflows && !hidden.length && !overplotted.length) {
    return undefined
  }
  const verdict: FitVerdict | undefined = measure.cannotFit
    ? 'cannotFit'
    : overflows
      ? 'overflows'
      : hidden.length
        ? 'hides'
        : undefined
  // fit first, then summarize, and a full-page capture last: it shows a view
  // below the window but never what scrolls inside a track
  const next =
    verdict === 'overflows'
      ? 'await jb.fitToWindow()'
      : verdict === 'cannotFit'
        ? // a summarizing setting frees no height; collapsing does
          collapseCall(views, paths)
        : hidden.find(h => h.do)?.do
  const fits = (draft: FitReport) =>
    JSON.stringify(draft).length <= REPORT_BUDGET
  const base: FitReport = {
    ...(verdict ? { verdict } : {}),
    ...(measure.port ? { port: measure.port } : {}),
  }
  // a call too long for the budget on its own is dropped, not cut: half a
  // call pastes as a syntax error
  const report: FitReport =
    next && fits({ ...base, do: next }) ? { ...base, do: next } : base
  // Entries go in by rank while the whole stays inside the budget; `more`
  // counts the rest, so a long list is never cut mid-entry. An entry's own
  // `do` is left off where it repeats the report's.
  const kept: HiddenItem[] = []
  for (const { do: call, ...rest } of hidden) {
    const item: HiddenItem =
      call && call !== report.do ? { ...rest, do: call } : rest
    if (
      kept.length >= MAX_HIDDEN ||
      !fits({ ...report, hidden: [...kept, item], more: 0 })
    ) {
      break
    }
    kept.push(item)
  }
  const plotted: typeof overplotted = []
  for (const row of overplotted) {
    if (
      plotted.length >= MAX_OVERPLOTTED ||
      !fits({
        ...report,
        hidden: kept,
        more: 0,
        overplotted: [...plotted, row],
      })
    ) {
      break
    }
    plotted.push(row)
  }
  const more = hidden.length - kept.length
  return {
    ...report,
    ...(kept.length ? { hidden: kept } : {}),
    ...(more ? { more } : {}),
    ...(plotted.length ? { overplotted: plotted } : {}),
  }
}
