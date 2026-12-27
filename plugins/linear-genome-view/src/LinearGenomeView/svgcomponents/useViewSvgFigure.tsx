import {
  memo,
  useCallback,
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
} from 'react'

import { SvgThemeProviders } from '@jbrowse/core/svg/SvgThemeProviders'
import { SvgIdPrefixContext, exportMargin } from '@jbrowse/core/svg/constants'
import { svgNodeId } from '@jbrowse/core/svg/svgId'
import { svgTrackName } from '@jbrowse/core/svg/trackNames'
import { getSession } from '@jbrowse/core/util'
import { useFetch } from '@jbrowse/core/util/useFetch'
import { getSnapshot, isAlive } from '@jbrowse/mobx-state-tree'
import { reaction } from 'mobx'

import SVGStackedRow from './SVGStackedRow.tsx'
import { useFrozenFigureContract } from './figureContract.ts'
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

/** What a figure's shape is, where JBrowse has no opinion of its own. */
export interface ViewSvgFigureOptions {
  fontSize?: number
  rulerHeight?: number
  trackLabels?: TrackLabelMode
  showGridlines?: boolean
  /** the capped bar labelled with the span, above the ruler */
  showScalebar?: boolean
  /**
   * embed each display's heavy layer as a PNG instead of vector elements
   */
  rasterizeLayers?: boolean
  /** gutter on each side, for content drawn outside the genome area */
  margin?: number
  /** a named theme, as the export dialog's picker passes */
  themeName?: string
}

export interface ViewSvgFigureResult {
  /**
   * the figure, frozen against the snapshot it was built from
   */
  figure: React.ReactNode
  /**
   * size of the last figure drawn, held while a redraw is in flight
   */
  width: number | undefined
  height: number | undefined
  /** the locus it is a picture of, for a caption */
  locstring: string | undefined
  /**
   * names of visible tracks left out because their display has no `renderSvg`
   */
  skipped: string[]
  error: unknown
  isLoading: boolean
}

type ResolvedOptions = Required<Omit<ViewSvgFigureOptions, 'themeName'>> & {
  themeName: string | undefined
}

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
 * read sizes only after the awaits: heights and keys follow data that lands late
 */
async function renderFigure(
  view: LinearGenomeViewModel,
  opts: ResolvedOptions,
): Promise<FigureSnapshot> {
  const { fontSize, rulerHeight, trackLabels, rasterizeLayers, showScalebar } =
    opts
  const session = getSession(view)
  const theme = session.getActiveThemeOptions(opts.themeName)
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
 * keep the `memo`: the shipped tsc build has no React Compiler, so without it the
 * live ruler drifts from the frozen track bodies, and no test here fails.
 * No `withFreshSvgClipIds`: restarting the counter would reuse ids already on the page.
 */
const FrozenSvgFigure = memo(function FrozenSvgFigure({
  view,
  snapshot,
}: {
  view: LinearGenomeViewModel
  snapshot: FigureSnapshot
}) {
  const { width, height, margin, theme } = snapshot
  const ref = useRef<SVGSVGElement>(null)
  const figureId = useId()
  useFrozenFigureContract(ref, snapshot)
  return (
    <SvgThemeProviders theme={theme}>
      <svg
        ref={ref}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        style={{ display: 'block', maxWidth: '100%' }}
      >
        <SvgIdPrefixContext value={`${figureId}-`}>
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
        </SvgIdPrefixContext>
      </svg>
    </SvgThemeProviders>
  )
})

interface FigureKeyDisplay {
  dismissedLegendSections?: unknown
  groupStateKey?: unknown
  reloadCounter?: unknown
}

/**
 * everything a figure is a picture of: a term left out means a silently stale figure.
 * Uses the settled (coarse) frame; never subscribe from inside the figure.
 */
function figureKey(view: LinearGenomeViewModel, themeName: string | undefined) {
  // a closed view is a dead node, and `view.width` throws until measured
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
    session.getActiveThemeOptions(themeName),
    session.highlightsVisible ? view.highlights : false,
    session.highlightLabelsVisible,
  ])
}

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
