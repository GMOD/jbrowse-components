import {
  bpToPx,
  getLayoutHighlightCoords,
} from '@jbrowse/core/util/Base1DUtils'

import type { ReadSource } from './readChains.ts'
import type { LayoutRecord, OverlayKind, OverlayLevel } from './types.ts'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { Feature, FeatureWidgetTypeRef } from '@jbrowse/core/util'
import type { ViewLayout } from '@jbrowse/core/util/Base1DUtils'
import type { AbortRotation } from '@jbrowse/core/util/createAbortRotation'
import type { JunctionSource } from '@jbrowse/core/util/svAlt'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

export function overlayKind(trackType: string): OverlayKind | undefined {
  return trackType === 'AlignmentsTrack'
    ? 'alignment'
    : trackType === 'VariantTrack'
      ? 'variant'
      : undefined
}

/**
 * The one thing a row's assembly is asked for when placing a feature: the total
 * refName resolver. Structural so the per-row array can be built from anything
 * and so a test does not need an assembly model.
 */
export interface RefNameCanonicalizer {
  getCanonicalRefName2: (refName: string) => string
}

// The subset of a track/display the overlays actually read. The LGV's `tracks`
// array is an MST pluggable union, which TS widens to `any`, so naming the
// shape here is what makes these field reads checked at all — see the
// OverlayTrack annotation on getMatchedTracks.
interface OverlayDisplayBase
  extends Partial<ReadSource>, Partial<JunctionSource>, IStateTreeNode {
  adapterConfig: Record<string, unknown>
  featureWidgetType: FeatureWidgetTypeRef
  /** absent on an outside plugin's display that composes no `FetchMixin` */
  clickRotation?: AbortRotation
  height: number
  scrollTop?: number
  regionTooLarge?: boolean
  /** the bands held out of the scroll, on displays that have any */
  stickyBandHeight?: number
  /**
   * display-kit's `SvgDisplayBox.svgControlsStrip`: the controls the export
   * leaves out, which make the exported track that much shorter
   */
  svgControlsStrip?: { top: number; height: number }
  /**
   * LinearAlignmentsDisplay's `svgPileupCut`: the y its export ends the
   * pileup at, over the caption saying what it leaves out
   */
  svgPileupCut?: { cutY: number }
  /**
   * Whether the display draws its own read connectors,
   * LinearAlignmentsDisplay's `drawsConnectors`: in chain layout or under
   * pileup connectors. Structural, since this plugin has no dependency on
   * plugin-alignments, so a rename there surfaces as `undefined` here, not as
   * a type error.
   */
  drawsConnectors?: boolean
  /** LinearAlignmentsDisplay's read under the cursor */
  featureIdUnderMouse?: string
  /** and the reads its own connector under the cursor joins */
  hoveredConnectorReadIds?: readonly string[]
  /** a failed fetch, which leaves the display's records stale */
  error?: unknown
  withFeatureById?: (
    featureId: string,
    onFeat: (feat: Feature) => void,
  ) => Promise<void>
}

/** A display that indexes its features, so an overlay can ask where one landed. */
interface SearchableOverlayDisplay extends OverlayDisplayBase {
  searchFeatureByID: (str: string) => LayoutRecord | undefined
  /** whether searchFeatureByID has a laid-out pileup to search right now */
  layoutReady: boolean
}

/** A display that keeps no feature layout at all, or lays out reads instead. */
interface OpaqueOverlayDisplay extends OverlayDisplayBase {
  searchFeatureByID?: undefined
  layoutReady?: undefined
}

// Two variants, not one shape with two optionals, so `layoutUnknown` narrows to
// a required boolean instead of a `boolean | undefined` whose absence is
// indistinguishable from `false` — i.e. from "no layout", which drops the curve.
export type OverlayDisplay = SearchableOverlayDisplay | OpaqueOverlayDisplay

// `IStateTreeNode`, never `IAnyStateTreeNode` — the latter resolves to `any` and
// would turn off checking for every member below. Duck-typed like the rest of
// this file, but a node.
export interface OverlayTrack extends IStateTreeNode {
  /** the track-type name, e.g. 'AlignmentsTrack' — how matches are classified */
  type: string
  minimized: boolean
  displays: OverlayDisplay[]
  configuration: AnyConfigurationModel
}

export function readSourceOf(
  display: OverlayDisplay | undefined,
): ReadSource | undefined {
  const {
    readArraysByGroup,
    loadedRegions,
    readLayoutRecord,
    connectorStylerIn,
  } = display ?? {}
  return readArraysByGroup &&
    loadedRegions &&
    readLayoutRecord &&
    connectorStylerIn
    ? { readArraysByGroup, loadedRegions, readLayoutRecord, connectorStylerIn }
    : undefined
}

// Height of the bar between stacked views; also the CSS height of viewDivider in
// BreakpointSplitView.tsx, which imports this rather than restating it
export const VIEW_DIVIDER_HEIGHT = 3

// Sentinel y for a feature with no row in its track's layout; `getY` snaps it to
// the track's bottom edge so the spline terminates there instead of being
// skipped. Only for a layout that genuinely lacks the feature — never for one
// whose position is merely unknown because no layout exists (see layoutUnknown).
//
// NOT the maxHeight case, despite looking identical on screen: a truncated read
// gets layout's `maxRows` overflow sentinel, so it has a row, and it's
// computeOverlayY's clamp that puts it on the bottom edge.
export const OFFSCREEN_Y_SENTINEL = Number.POSITIVE_INFINITY

export function makeOffscreenLayout(
  startBp: number,
  endBp: number,
): LayoutRecord {
  return [startBp, OFFSCREEN_Y_SENTINEL, endBp, OFFSCREEN_Y_SENTINEL]
}

export function isOffscreenLayout(c: LayoutRecord) {
  return c[1] === OFFSCREEN_Y_SENTINEL
}

/**
 * Where a bp lands in a row, in px from its visible left edge, and whether the
 * region holding it is reversed. The orientation comes from the region that
 * placed the bp, since a junction's end sits on the seam between two regions
 * and the pixel there belongs to the next one.
 */
export function placeOnRow(layout: ViewLayout, refName: string, coord: number) {
  const hit = bpToPx({ refName, coord, self: layout })
  return hit
    ? {
        x: hit.offsetPx - layout.offsetPx,
        reversed: !!layout.displayedRegions[hit.index]!.reversed,
      }
    : undefined
}

/**
 * One row's overlay geometry for a track. An export passes `exportedTop`, the
 * track body's top in the figure, and the body is display-kit's
 * `exportedHeight`, the display's `height` less the controls strip the export
 * leaves out, ending where the export cuts the pileup.
 */
export function overlayLevel({
  display: d,
  screenTop,
  exportedTop,
  offsetPx,
}: {
  display: Pick<
    OverlayDisplayBase,
    | 'height'
    | 'svgControlsStrip'
    | 'svgPileupCut'
    | 'stickyBandHeight'
    | 'scrollTop'
  >
  screenTop: number
  exportedTop: number | undefined
  offsetPx: number
}) {
  return {
    yOffset: exportedTop ?? screenTop,
    height:
      exportedTop === undefined
        ? d.height
        : Math.min(
            d.height - (d.svgControlsStrip?.height ?? 0),
            d.svgPileupCut?.cutY ?? d.height,
          ),
    stickyTop: d.stickyBandHeight ?? 0,
    scrollTop: d.scrollTop ?? 0,
    offsetPx,
  }
}

// Vertical screen position (relative to the overlay SVG) of an overlay endpoint
// for a feature laid out at `layout` in a track of the given `height`.
//   - Off-display features (see makeOffscreenLayout) snap to the bottom edge.
//   - Otherwise it's the point `at` of the way down the layout rectangle (its
//     midpoint by default; content space), shifted by the track's vertical
//     scroll.
// The result is always clamped into [yOffset + stickyTop, yOffset + height]
// so the endpoint lands inside the visible scrolling content. AlignmentConnections relies
// on the `<= yOffset + height` half of that invariant.
export function computeOverlayY({
  yOffset,
  height,
  stickyTop,
  scrollTop,
  layout,
  at = 0.5,
}: {
  yOffset: number
  height: number
  stickyTop: number
  scrollTop: number
  layout: LayoutRecord
  at?: number
}) {
  if (isOffscreenLayout(layout)) {
    return yOffset + height
  }
  const top = layout[1]
  const bot = layout[3]
  const y = top - scrollTop + (bot - top) * at
  return yOffset + (y < stickyTop ? stickyTop : Math.min(y, height))
}

// Horizontal screen position of an overlay endpoint, the sibling of
// computeOverlayY and clamped for the same reason.
//
// A feature with no row in any track's layout is off-display in BOTH axes, and
// computeOverlayY deliberately snaps its y to the track's bottom edge so the
// curve terminating there is the one sign the segment exists. Leaving x at the
// true coordinate defeats that: the point it terminates at is outside the panel,
// so the curve simply leaves the frame on a diagonal and the reader sees a line
// to nowhere rather than a marker at the edge. Clamping x puts the terminus back
// in view, on the side the segment actually lies.
//
// An on-display feature keeps its true x even when that is off-panel — a long
// read whose alignment runs past the window has a real row, a real y, and an x
// that means something. Only the synthesized record is clamped.
export function computeOverlayX(
  x: number,
  width: number,
  layout: LayoutRecord,
) {
  return isOffscreenLayout(layout) ? Math.min(Math.max(x, 0), width) : x
}

// Screen rect of one laid-out feature — the rectangle computeOverlayY resolves
// down to a single midpoint, kept whole so the hover highlight can box the read
// a connector points at.
//
// getLayoutHighlightCoords rather than a bpToPx per edge: a read in a breakpoint
// panel routinely starts before the displayed region and ends after it, and
// bpToPx answers undefined for such an edge — which would drop the box for
// exactly the long reads a split view is opened to look at. It carries the
// min-width floor and the reversed-view handling too.
//
// Undefined once the clamps close the rect: an off-display segment (see
// makeOffscreenLayout), one scrolled out of its pileup, or one whose span lies
// entirely off the panel. There is no read on screen to box in any of those, and
// the connector terminating on the panel's bottom edge is already the only sign
// an off-display segment exists.
export function computeOverlayRect({
  level,
  layout,
  refName,
  viewLayout,
}: {
  level: OverlayLevel
  layout: LayoutRecord
  refName: string
  viewLayout: ViewLayout
}) {
  const [startBp, layoutTop, endBp, layoutBottom] = layout
  const coords = isOffscreenLayout(layout)
    ? undefined
    : getLayoutHighlightCoords(viewLayout, {
        refName,
        start: startBp,
        end: endBp,
      })
  if (coords) {
    const { yOffset, height, stickyTop, scrollTop } = level
    const left = Math.max(coords.left, 0)
    const right = Math.min(coords.left + coords.width, viewLayout.width)
    const top = Math.max(layoutTop - scrollTop, stickyTop)
    const bottom = Math.min(layoutBottom - scrollTop, height)
    if (right > left && bottom > top) {
      return {
        x: left,
        y: yOffset + top,
        width: right - left,
        height: bottom - top,
      }
    }
  }
  return undefined
}

/** Where one end of a connector would land in a row, in px from its left edge. */
export interface RowEnd {
  level: number
  x: number
  /** the row's width */
  width: number
  /** the row's zoom, negative where the region holding the end is reversed */
  bpPerPx: number
}

/** An end `placeOnRow` placed in a row of this width and zoom. */
export function rowEnd(
  level: number,
  { x, reversed }: { x: number; reversed: boolean },
  { width, bpPerPx }: { width: number; bpPerPx: number },
): RowEnd {
  return { level, x, width, bpPerPx: reversed ? -bpPerPx : bpPerPx }
}

/** How far outside its row's window an end lies, in px, 0 for one it shows. */
export function offPanel({ x, width }: RowEnd) {
  return Math.max(0, -x, x - width)
}

// The row whose window shows an end nearest its middle, or where none shows it
// the row whose window is nearest it.
function nearestRow<T extends RowEnd>(ends: T[]) {
  const offCenter = ({ x, width }: T) => Math.abs(x - width / 2)
  return ends.reduce((a, b) => {
    const farther = offPanel(b) - offPanel(a) || offCenter(b) - offCenter(a)
    return farther < 0 ? b : a
  })
}

// Rows can differ in zoom and orientation, so only a distance in bp compares
// one row's window with another's.
function bpFromMiddle({ x, width, bpPerPx }: RowEnd) {
  return (x - width / 2) * bpPerPx
}

function inRow<T extends RowEnd>(ends: T[], { level }: RowEnd) {
  return ends.find(end => end.level === level)
}

/**
 * The rows a connector's two ends are drawn in, out of the rows that hold
 * each: every end in the row whose window it is nearest the middle of.
 *
 * But a call that one row draws whole stays in that row, the first of several,
 * unless the two windows lie apart by at least half the call's length. A launch
 * at a short SV's breakends puts them its whole length apart, however far they
 * overlap, and gets its connector; two rows on one window, or a nudge off it,
 * cross nothing. A row draws a call whole when it shows each end that any row
 * shows.
 */
export function pickRows<A extends RowEnd, B extends RowEnd>(
  ends1: A[],
  ends2: B[],
): [A, B] | undefined {
  if (ends1.length === 0 || ends2.length === 0) {
    return undefined
  }
  const a = nearestRow(ends1)
  const b = nearestRow(ends2)
  for (const whole1 of ends1) {
    const whole2 = inRow(ends2, whole1)
    if (
      whole2 &&
      (offPanel(whole1) === 0 || offPanel(a) > 0) &&
      (offPanel(whole2) === 0 || offPanel(b) > 0)
    ) {
      const from1 = inRow(ends1, b)
      const from2 = inRow(ends2, a)
      const apart = from1
        ? Math.abs(bpFromMiddle(from1) - bpFromMiddle(a))
        : from2
          ? Math.abs(bpFromMiddle(from2) - bpFromMiddle(b))
          : Infinity
      // in px first: one row can show the two ends in opposite orientations
      const length = Math.abs((whole2.x - whole1.x) * whole1.bpPerPx)
      return a.level === b.level || apart < length / 2
        ? [whole1, whole2]
        : [a, b]
    }
  }
  return [a, b]
}

// `configuration.trackId` is `any` through the config model's index signature;
// reading it as `unknown` first keeps the any out of every caller
export function trackIdOf({
  configuration,
}: Pick<OverlayTrack, 'configuration'>) {
  const trackId: unknown = configuration.trackId
  return String(trackId)
}

// The first row's entries whose key every other row holds too.
export function inEveryRow<T>(rows: T[][], key: (t: T) => string) {
  const [first = [], ...rest] = rows
  const others = rest.map(r => new Set(r.map(key)))
  return first.filter(t => others.every(keys => keys.has(key(t))))
}

export function featureLayoutIn(track: OverlayTrack, id: string) {
  return track.displays[0]!.searchFeatureByID?.(id)
}

// Everything that stays inside one row is already connected by a display that
// draws its own connectors, whether chained onto rows or curved over the
// pileup; one that draws none leaves the row to this overlay.
export function linksOwnReads(d: OverlayDisplay) {
  return d.drawsConnectors ?? false
}

// A failed `featureLayoutIn` is ambiguous. With a layout, the feature really is off-display
// and the bottom-edge curve is the signal it exists. With no layout — data
// cleared, or the too-large banner up — its position is merely unknown, and
// snapping collapses every connection onto one line until the data lands.
export function layoutUnknown(track: OverlayTrack) {
  const d = track.displays[0]!
  // narrows to SearchableOverlayDisplay, where layoutReady is a required boolean
  return d.searchFeatureByID !== undefined && !d.layoutReady
}
