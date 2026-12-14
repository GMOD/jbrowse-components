import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useSyncExternalStore,
} from 'react'

import { SvgThemeProviders } from '@jbrowse/core/svg/SvgThemeProviders'
import { exportMargin } from '@jbrowse/core/svg/constants'
import { svgNodeId } from '@jbrowse/core/svg/svgId'
import { svgTrackName } from '@jbrowse/core/svg/trackNames'
import { getSession } from '@jbrowse/core/util'
import { useFetch } from '@jbrowse/core/util/useFetch'
import { getSnapshot, isAlive } from '@jbrowse/mobx-state-tree'
import { reaction } from 'mobx'

import SVGStackedRow from './SVGStackedRow.tsx'
import {
  useFrozenFigureContract,
  useOneFigurePerView,
} from './figureContract.ts'
import { renderViewTracks } from './renderViewTracks.ts'
import {
  defaultTextHeight,
  getRowHeaderLayout,
  lgvSvgLayoutOptions,
  trackLabelLeftOffset,
} from './util.ts'

import type { LinearGenomeViewModel } from '../index.ts'
import type { TrackLabelMode } from '../types.ts'
import type { SvgDisplayResult } from './util.ts'
import type { LinearDisplayModel } from '@jbrowse/display-kit/types'
import type { ThemeOptions } from '@mui/material'
import type React from 'react'

// Mounting the SVG export in a page, rather than serializing it to a file.
//
// `renderToSvg` builds a React tree and ends in `renderToStaticMarkup`; nothing
// about the tree needs that last step, so a host can render the same components
// inline and get a figure made of DOM nodes — selectable text, styleable marks,
// a screen reader that can reach the labels. What stands between the two is
// entirely mechanical, and all three pieces of it are the kind that fail
// quietly, which is why this is published rather than described:
//
// - **the await.** A display's `renderSvg` is async and returns a ReactNode, so
//   an inline caller has to park a rendered tree somewhere and keep it in step
//   with a view that moves.
// - **the freeze.** Half of what a figure draws is frozen (the display bodies,
//   built at a moment in the past) and half is live: SVGView and SVGRowHeader
//   re-derive the ruler, the scalebar and the region seams from the model on any
//   React render they get. Re-render the figure between snapshots and the ruler
//   slides while the features stay put — two clocks, reading as a rendering bug.
//   An export cannot hit it, because `serializeSvg` renders the whole document
//   in one synchronous pass. The `memo` below is what holds it, and it holds
//   only against a render arriving from above — `figureContract.ts` is what
//   watches the other direction, and says which rule was broken.
// - **the geometry.** The header band, the label gutter, the legend gutter and
//   the 50px `exportMargin` are all the caller's to reserve, and getting the
//   last one wrong clips a wiggle's y-axis labels, which are drawn left of zero.
//
// The file export stays one call (`view.exportSvg`), and the markup string stays
// one call (`renderToSvg`). This is the third form.
//
// **A figure in a page is the least-used of the three, and the one whose
// failures are quietest**, so what it gets is checks rather than features. The
// two rules a host can break — one figure per view, and nothing inside it
// subscribed to the view — report themselves in dev through `figureContract.ts`;
// a redraw in flight clears the figure and holds its box, which the prose on
// `width`/`height` states rather than the code papering over.

/** What a figure's shape is, where JBrowse has no opinion of its own. */
export interface ViewSvgFigureOptions {
  fontSize?: number
  rulerHeight?: number
  trackLabels?: TrackLabelMode
  showGridlines?: boolean
  /** the capped bar labelled with the span, above the ruler */
  showScalebar?: boolean
  /**
   * Paint each display's heavy layer to a canvas and embed a PNG instead of
   * emitting vector elements. The point of an inline figure is usually the
   * opposite, but a hundred-thousand-read pileup is a lot of DOM.
   */
  rasterizeLayers?: boolean
  /** gutter on each side, for content drawn outside the genome area */
  margin?: number
  /** a named theme, as the export dialog's picker passes */
  themeName?: string
}

export interface ViewSvgFigureResult {
  /**
   * The figure, ready to render. Frozen against the snapshot it was built from
   * (see the note above), so re-rendering the component that holds it cannot
   * make its chrome disagree with its track bodies.
   */
  figure: React.ReactNode
  /**
   * Dimensions of the figure, for a host reserving its space — of the *last*
   * one drawn while a redraw is in flight, since a reservation that went
   * undefined between figures would collapse the box and walk the page.
   */
  width: number | undefined
  height: number | undefined
  /** the locus it is a picture of, for a caption */
  locstring: string | undefined
  /**
   * Names of visible tracks left out, because their display type implements no
   * `renderSvg`. Not an error — a third-party display that has skipped a
   * substantial extra implementation should cost its own track a place in the
   * figure rather than cost the whole export — but not nothing either, since a
   * figure quietly one track short is indistinguishable afterwards from a figure
   * of a view that had one fewer. Say it somewhere.
   */
  skipped: string[]
  error: unknown
  isLoading: boolean
}

type ResolvedOptions = Required<Omit<ViewSvgFigureOptions, 'themeName'>> & {
  themeName: string | undefined
}

// The options the figure was drawn under, plus everything derived from them.
// Extending rather than re-listing the options: every one of them is read again
// when the figure renders, and a snapshot that spelled its own copy of the list
// is a second place for one to go missing.
interface FigureSnapshot extends ResolvedOptions {
  displayResults: SvgDisplayResult[]
  theme: ThemeOptions | undefined
  width: number
  height: number
  bandHeight: number
  tracksHeight: number
  trackLabelOffset: number
  textHeight: number
  locstring: string
  skipped: string[]
}

/**
 * One figure: every visible track rendered to SVG elements, and the geometry
 * that lays them out.
 *
 * `renderViewTracks` owns the ordering this cannot state for itself: the stack
 * height and the legend gutter are measured after the renders, since a
 * display's height and its key follow data that lands only once its readiness
 * wait resolves. Everything read below is read after the awaits for the same
 * reason.
 */
async function renderFigure(
  view: LinearGenomeViewModel,
  opts: ResolvedOptions,
): Promise<FigureSnapshot> {
  const { fontSize, rulerHeight, trackLabels, rasterizeLayers, showScalebar } =
    opts
  const session = getSession(view)
  const theme = session.getActiveThemeOptions?.(opts.themeName)
  const textHeight = defaultTextHeight(fontSize)
  const { tracks, displayResults, tracksHeight, legendWidth, skippedTracks } =
    await renderViewTracks({
      view,
      opts: {
        fontSize,
        trackLabels,
        rasterizeLayers,
        themeName: opts.themeName,
      },
      theme,
      textHeight,
      trackLabels,
    })
  // the room the row header needs *above* its own origin — it draws the assembly
  // name and the scalebar at negative y, so the caller reserves the band and
  // translates the view down into it
  const { bandHeight } = getRowHeaderLayout({ fontSize, showScalebar })
  const trackLabelOffset = trackLabelLeftOffset({
    tracks,
    trackLabels,
    fontSize,
    session,
  })
  return {
    ...opts,
    displayResults,
    theme,
    width: view.width + opts.margin * 2 + legendWidth + trackLabelOffset,
    height: bandHeight + rulerHeight + tracksHeight + opts.margin,
    bandHeight,
    tracksHeight,
    trackLabelOffset,
    textHeight,
    locstring: view.visibleLocStrings,
    skipped: skippedTracks.map(track => svgTrackName(track, session)),
  }
}

/**
 * The figure, frozen.
 *
 * `memo` is what keeps the live half of the drawing (the ruler, the scalebar,
 * the seams, all of which re-read the model) from advancing past the frozen half
 * while a redraw is in flight — the snapshot is the only thing that may move it.
 *
 * **It looks redundant in this repo and is not, and the difference is the
 * build.** `babel.config.cjs` runs React Compiler over every component here, so
 * a re-render of this one with an unchanged `snapshot` reuses its whole memoized
 * element tree and the chrome never re-runs — which is why taking the `memo` out
 * fails no test in this repo. What ships is `build:esm`, plain `tsc` with no
 * compiler pass, so a consumer's app re-renders this component on every parent
 * render. Where it matters, this line is the only thing holding the two halves
 * together.
 *
 * The export's theme providers, as the file path mounts them: a host that
 * installs neither would otherwise get JBrowse's default light theme whatever
 * the session is set to.
 *
 * No background rect, unlike a file — that has nothing behind it, and a figure
 * in a page has the page. No `withFreshSvgClipIds` either, and that is the
 * opposite decision from the file path on purpose: the counter is
 * document-global, so restarting it here would reuse ids that a figure already
 * on the page is pointing at. Letting it run is what makes several live figures
 * unique.
 */
const FrozenSvgFigure = memo(function FrozenSvgFigure({
  view,
  snapshot,
}: {
  view: LinearGenomeViewModel
  snapshot: FigureSnapshot
}) {
  const { width, height, margin, theme } = snapshot
  // it watches for the one thing this component cannot enforce: an observer
  // INSIDE the tree, which the memo above is not between
  const ref = useRef<SVGSVGElement>(null)
  useFrozenFigureContract(ref, snapshot)
  return (
    <SvgThemeProviders theme={theme}>
      <svg
        ref={ref}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        // It is a vector, so a narrower container scales it rather than
        // clipping it; the height attribute stays, so a box reserved for it
        // does not change size when that happens. Deliberately not a prop:
        // anything passed per-render would have to reach past the memo above,
        // which is the one thing holding the figure's two halves together. A
        // host that wants other sizing wraps this in a box of its own.
        style={{ display: 'block', maxWidth: '100%' }}
      >
        <SVGStackedRow
          view={view}
          rendered={snapshot}
          top={snapshot.bandHeight}
          margin={margin}
          fontSize={snapshot.fontSize}
          textHeight={snapshot.textHeight}
          rulerHeight={snapshot.rulerHeight}
          trackLabels={snapshot.trackLabels}
          trackLabelOffset={snapshot.trackLabelOffset}
          showGridlines={snapshot.showGridlines}
          showScalebar={snapshot.showScalebar}
        />
      </svg>
    </SvgThemeProviders>
  )
})

// state only some display types hold, each a cause to redraw where it exists
interface FigureKeyDisplay {
  dismissedLegendSections?: unknown
  groupStateKey?: unknown
  reloadCounter?: unknown
}

/**
 * What "the figure is out of date" means, as a string.
 *
 * The settled frame rather than the live one: `coarseVisibleLocStrings` and
 * `coarseBpPerPx` are a 500ms-delayed copy of the view's geometry — the same
 * signal the wiggle and alignments displays refetch on — so a figure redraws
 * when the reader stops rather than once a frame. A redraw walks every visible
 * feature and builds a few thousand DOM nodes; that is the trade an inline
 * figure makes, and it is why the canvas rendering still exists.
 *
 * The rest is everything else a figure is a picture of, and each entry is here
 * because leaving it out is silent: **the tracks**, since `ready` answers a
 * question about regions and is true before a track is instantiated (the first
 * figure then draws a header over nothing, and nothing else ever changes to
 * correct it); **their heights and minimized flags**, since the geometry is
 * derived from them; **their configs**, since a display's settings are slots on
 * the track config and a shown track's snapshot spells that config as its id;
 * **the legend sections a reader dismissed** and **the per-group state**
 * (hidden sections, collapses, height overrides: `groupStateKey`), which are
 * volatile and in no snapshot; **the reload counter**, since a Retry or a Force
 * load leaves every snapshot as it was while the figure has an error or a
 * too-large note to replace; **the view's coloring toggles** (`translation.frame`,
 * `translation.aminoAcids`), named one by one because the view's own snapshot moves
 * every pan frame; **the width**, since a resize can widen the canvas without
 * moving the locus; **the theme**, since each display bakes colors into its own
 * bodies, so a figure from the other mode is not stale but unreadable; and **the
 * highlight bands**, which are drawn in the figure and are the one thing in it a
 * reader adds without navigating anywhere.
 *
 * A plugin's own overlay, through `LinearGenomeView-HighlightSVGComponent`, is
 * state this cannot see, so a change to it shows up at the figure's next
 * redraw rather than at once. So does a track's vertical scroll, which moves
 * every wheel frame and has no settled copy to key on. Subscribing from inside
 * the figure is the thing that must not happen — see the note at the top of
 * the file.
 */
function figureKey(view: LinearGenomeViewModel, themeName: string | undefined) {
  // A closed view is not an error, it is a host doing an ordinary thing in an
  // order React cannot help with: the MST node dies on the write, and this
  // reaction re-runs against the corpse before the host's own render takes the
  // figure down. Every read below is then a dead-node read — `track.displays[0]`
  // warns and `track.configuration` comes back undefined, so the key used to
  // throw a TypeError inside the reaction, where MobX swallows it. No key means
  // no figure, which is what a host that closed the view wanted anyway.
  //
  // `view.width` throws by design before the view has been measured. `status`
  // is ready only once it has been AND there are regions to draw — `ready` is
  // also true for a view nothing has told where to look, measured or not
  if (!isAlive(view) || view.status.type !== 'ready') {
    return ''
  }
  const session = getSession(view)
  return JSON.stringify([
    view.coarseVisibleLocStrings,
    view.coarseBpPerPx,
    view.width,
    view.tracks.map(track => {
      const display: (LinearDisplayModel & FigureKeyDisplay) | undefined =
        track.displays[0]
      return [
        getSnapshot(track),
        getSnapshot(track.configuration),
        display?.height,
        display?.dismissedLegendSections,
        display?.groupStateKey,
        display?.reloadCounter,
      ]
    }),
    view.translation.frame,
    view.translation.aminoAcids,
    session.getActiveThemeOptions?.(themeName),
    session.highlightsVisible ? view.highlights : false,
    session.highlightLabelsVisible,
  ])
}

/**
 * Subscribe to that key from outside MobX.
 *
 * `useSyncExternalStore` rather than reading the model in the caller's render,
 * so this works whether or not the calling component is an `observer` — a hook
 * that silently stops redrawing for hosts who did not wrap their component is
 * not a publishable contract. `reaction` rather than `autorun` for once, and for
 * the reason the usual rule is the other way round: `getSnapshot` already
 * supplies the current value, so the subscription only has to report changes.
 */
function useFigureKey(
  view: LinearGenomeViewModel,
  themeName: string | undefined,
) {
  return useSyncExternalStore(
    useCallback(
      (onChange: () => void) =>
        reaction(() => figureKey(view, themeName), onChange),
      [view, themeName],
    ),
    () => figureKey(view, themeName),
    () => '',
  )
}

/**
 * A live SVG figure of a linear genome view, redrawn as the view settles
 * somewhere new.
 *
 * ```tsx
 * const { figure, isLoading, skipped } = useViewSvgFigure(view)
 * return <div>{figure}</div>
 * ```
 *
 * The data is the display's own — whatever it has already fetched for the
 * screen — so a figure costs no requests.
 *
 * `useFetch` under it, which is what discards a redraw that lands after the pan
 * that overtook it. Every change of key clears its data, a pan as much as a
 * theme switch, so `figure` goes undefined for as long as the next one takes to
 * build — which is what `width`/`height` holding the last figure's box is for:
 * the reservation keeps its size while the content is away, instead of
 * collapsing and walking the page.
 */
export function useViewSvgFigure(
  view: LinearGenomeViewModel,
  {
    fontSize = 12,
    rulerHeight = lgvSvgLayoutOptions({}).rulerHeight,
    trackLabels = 'offset',
    showGridlines = true,
    showScalebar = true,
    rasterizeLayers = false,
    margin = exportMargin,
    themeName,
  }: ViewSvgFigureOptions = {},
): ViewSvgFigureResult {
  const key = useFigureKey(view, themeName)
  useOneFigurePerView(view)
  const opts = {
    fontSize,
    rulerHeight,
    trackLabels,
    showGridlines,
    showScalebar,
    rasterizeLayers,
    margin,
    themeName,
  }
  const {
    data: snapshot,
    error,
    isLoading,
  } = useFetch(
    // Every option is in the key by value, so an inline options object costs
    // nothing and a changed option redraws. The view's id too: two views can
    // share every other term. A null key is `useFetch`'s own "not yet", which
    // is what an unready view reports.
    key
      ? ([
          'lgv-svg-figure',
          svgNodeId(view),
          key,
          JSON.stringify(opts),
        ] as const)
      : null,
    () => renderFigure(view, opts),
  )
  // Written in an effect and read during render, which is the order that makes
  // it work: a key change clears `data` on the render where the ref still holds
  // the previous commit's size, so the host's box keeps the height it had rather
  // than collapsing to nothing while the next figure draws.
  const lastSize = useRef<{ width: number; height: number }>(undefined)
  useEffect(() => {
    if (snapshot) {
      lastSize.current = { width: snapshot.width, height: snapshot.height }
    }
  }, [snapshot])
  const size = snapshot ?? lastSize.current
  return {
    figure: snapshot ? (
      <FrozenSvgFigure view={view} snapshot={snapshot} />
    ) : undefined,
    width: size?.width,
    height: size?.height,
    locstring: snapshot?.locstring,
    skipped: snapshot?.skipped ?? [],
    error,
    isLoading,
  }
}
