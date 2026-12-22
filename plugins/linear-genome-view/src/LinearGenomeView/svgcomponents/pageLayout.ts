import { exportMargin } from '@jbrowse/core/svg/constants'
import { queueExport, untilAborted } from '@jbrowse/core/svg/exportQueue'
import {
  DEFAULT_FIGURE_TEXT_PT,
  parsePhysicalWidth,
  resolveFigureSize,
} from '@jbrowse/core/svg/figureSize'
import { awaitSvgReady, awaitSvgRenders } from '@jbrowse/core/svg/svgReady'
import { getSession, max } from '@jbrowse/core/util'
import { leftAxisGutterWidth } from '@jbrowse/display-ui/axisPlacement'

import { layoutSvgTracks } from './renderViewTracks.ts'
import { lgvSvgLayoutOptions, trackLabelLeftOffset } from './util.ts'

import type { ExportSvgOptions } from '../types.ts'
import type { SvgExportTrack } from './renderViewTracks.ts'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { PhysicalWidth } from '@jbrowse/core/svg/figureSize'
import type { SvgExportable } from '@jbrowse/core/svg/svgReady'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'
import type { ThemeOptions } from '@mui/material'

export const MIN_PAGE_PLOT_PX = 200

const PAGE_EDGE_PX = 8

const PAGE_LAYOUT_PASSES = 2

type PageTrack = SvgExportTrack & { configuration: AnyConfigurationModel }

interface PageLayoutView {
  pinnedTracks: PageTrack[]
  unpinnedTracks: PageTrack[]
}

export interface PageLayoutSubject {
  node: IAnyStateTreeNode
  views: PageLayoutView[]
  legendWidth?: (
    theme: ThemeOptions | undefined,
    fontFamily: string | undefined,
  ) => number
  settled?: () => Promise<unknown>
}

function renderedTracks(view: PageLayoutView) {
  return [...view.pinnedTracks, ...view.unpinnedTracks].filter(
    track => !track.minimized && track.displays[0]?.renderSvg,
  )
}

function isSvgExportable<T extends object>(
  display: T,
): display is T & SvgExportable {
  return 'svgReady' in display && 'error' in display
}

export function exportMargins(
  displays: SvgExportTrack['displays'],
  forPage: boolean,
  labelGutter = 0,
) {
  const edge = forPage ? PAGE_EDGE_PX : exportMargin
  const axisGutter = max(
    displays.map(display => leftAxisGutterWidth(display.axes ?? [])),
    0,
  )
  return {
    left: Math.max(edge, axisGutter - labelGutter),
    right: edge,
    bottom: edge,
  }
}

function exportChromeWidth(subject: PageLayoutSubject, opts: ExportSvgOptions) {
  const { fontSize, textHeight, trackLabels } = lgvSvgLayoutOptions(opts)
  const session = getSession(subject.node)
  const theme = session.getActiveThemeOptions?.(opts.themeName)
  const tracks = subject.views.flatMap(renderedTracks)
  const displays = tracks.map(track => track.displays[0]!)
  const labelGutter = trackLabelLeftOffset({
    tracks,
    trackLabels,
    fontSize,
    fontFamily: opts.fontFamily,
    session,
  })
  const margins = exportMargins(displays, true, labelGutter)
  const legendGutter = max(
    [
      ...subject.views.map(
        view =>
          layoutSvgTracks({
            tracks: renderedTracks(view),
            theme,
            fontFamily: opts.fontFamily,
            textHeight,
            trackLabels,
          }).legendWidth,
      ),
      subject.legendWidth?.(theme, opts.fontFamily) ?? 0,
    ],
    0,
  )
  return margins.left + margins.right + labelGutter + legendGutter
}

function sizedPage(
  subject: PageLayoutSubject,
  opts: ExportSvgOptions,
  pageWidth: PhysicalWidth,
) {
  const textPt = opts.textSize ?? DEFAULT_FIGURE_TEXT_PT
  return {
    pageWidth,
    textPt,
    ...resolveFigureSize({
      pageWidth,
      textPt,
      labelPx: lgvSvgLayoutOptions(opts).fontSize,
      chromePx: exportChromeWidth(subject, opts),
    }),
  }
}

export function pageLayout(subject: PageLayoutSubject, opts: ExportSvgOptions) {
  const pageWidth = parsePhysicalWidth(opts.pageWidth ?? '')
  return pageWidth ? sizedPage(subject, opts, pageWidth) : undefined
}

async function solvedPage(subject: PageLayoutSubject, opts: ExportSvgOptions) {
  if (parsePhysicalWidth(opts.pageWidth ?? '')) {
    await awaitSvgRenders([
      ...subject.views
        .flatMap(renderedTracks)
        .map(track => track.displays[0]!)
        .filter(isSvgExportable)
        .map(display => awaitSvgReady(display)),
      subject.settled?.(),
    ])
  }
  const page = pageLayout(subject, opts)
  if (page && page.plotPx < MIN_PAGE_PLOT_PX) {
    throw new Error(
      `A ${opts.pageWidth} figure at ${page.textPt} pt leaves the tracks ${Math.max(page.plotPx, 0)} px wide: widen the figure or lower the text size`,
    )
  }
  return page
}

export async function settledPageLayout(
  subject: PageLayoutSubject,
  opts: ExportSvgOptions,
  layOutAt: (width: number) => void,
  afterLayout: () => Promise<unknown> = async () => undefined,
) {
  let page = await solvedPage(subject, opts)
  let laidOutAt: number | undefined
  for (
    let pass = 0;
    page && page.plotPx !== laidOutAt && pass < PAGE_LAYOUT_PASSES;
    pass++
  ) {
    opts.signal?.throwIfAborted()
    laidOutAt = page.plotPx
    layOutAt(laidOutAt)
    await afterLayout()
    page = await solvedPage(subject, opts)
  }
  return page
}

interface ExportLayout {
  width: () => number
  layOutAt: (width: number) => void
}

interface ViewStack {
  setWidth: (width: number) => void
  views: {
    width: number
    setWidth: (width: number) => void
    settleCoarseBlocks: () => void
  }[]
}

export function stackLayout(stack: ViewStack): ExportLayout {
  return {
    width: () =>
      max(
        stack.views.map(view => view.width),
        0,
      ),
    layOutAt: width => {
      stack.setWidth(width)
      for (const view of stack.views) {
        view.setWidth(width)
        view.settleCoarseBlocks()
      }
    },
  }
}

async function renderLaidOut(
  subject: PageLayoutSubject,
  opts: ExportSvgOptions,
  layout: ExportLayout,
  render: (opts: ExportSvgOptions) => Promise<string>,
) {
  opts.signal?.throwIfAborted()
  const width = layout.width()
  let laidOutAt = width
  // on-screen tracks redraw at the export width until it ends; a hidden view copy
  // would break autosave, undo and widgets
  const layOutAt = (next: number) => {
    if (next !== laidOutAt) {
      laidOutAt = next
      layout.layOutAt(next)
    }
  }
  try {
    const page = await untilAborted(
      settledPageLayout(subject, opts, layOutAt),
      opts.signal,
    )
    if (!page) {
      layOutAt(opts.viewWidth ?? width)
    }
    return await untilAborted(
      render(page ? { ...opts, rasterScale: page.rasterScale } : opts),
      opts.signal,
    )
  } finally {
    layOutAt(width)
  }
}

/**
 * exports run one at a time, so the width each restores is the screen's
 */
export function exportLaidOut(
  subject: PageLayoutSubject,
  opts: ExportSvgOptions,
  layout: ExportLayout,
  render: (opts: ExportSvgOptions) => Promise<string>,
) {
  return queueExport(
    () => renderLaidOut(subject, opts, layout, render),
    opts.signal,
  )
}
