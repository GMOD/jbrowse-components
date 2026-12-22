import { awaitSvgRenders } from '@jbrowse/core/svg/svgReady'
import { max } from '@jbrowse/core/util'
import { svgLegendGutterWidth } from '@jbrowse/display-kit/renderDisplaySvg'

import { labelOffset, totalHeight, trackBoxOffsets } from './util.ts'

import type { ExportSvgOptions, TrackLabelMode } from '../types.ts'
import type { SvgRowTrack } from './util.ts'
import type { LgvSvgExportable } from '@jbrowse/display-kit/renderDisplaySvg'
import type { ExportSvgDisplayOptions } from '@jbrowse/display-kit/types'
import type { YAxis } from '@jbrowse/display-ui'
import type { ThemeOptions } from '@mui/material'
import type { ReactNode } from 'react'

export interface SvgExportTrack {
  minimized: boolean
  displays: {
    height: number
    axes?: YAxis[]
    regionTooLarge?: boolean
    svgSidebarWidth?: LgvSvgExportable['svgSidebarWidth']
    renderSvg?: (opts: ExportSvgDisplayOptions) => Promise<ReactNode>
  }[]
}

export interface ViewTracksSvg<T> {
  tracks: T[]
  displayResults: { track: T; result: ReactNode; legendHeight?: number }[]
  tracksHeight: number
  legendWidth: number
  skippedTracks: T[]
}

/**
 * measure geometry only after the awaits: heights and keys follow loaded data
 */
export async function renderViewTracks<T extends SvgExportTrack>({
  view,
  opts,
  theme,
  textHeight,
  trackLabels,
}: {
  view: { pinnedTracks: T[]; unpinnedTracks: T[] }
  opts: ExportSvgOptions
  theme: ThemeOptions | undefined
  textHeight: number
  trackLabels: TrackLabelMode
}): Promise<ViewTracksSvg<T>> {
  const tracks: T[] = []
  const skippedTracks: T[] = []
  for (const track of [...view.pinnedTracks, ...view.unpinnedTracks]) {
    if (!track.minimized) {
      ;(track.displays[0]?.renderSvg ? tracks : skippedTracks).push(track)
    }
  }
  // `awaitSvgRenders`, not `Promise.all`, so several broken tracks report together
  const displayResults = await awaitSvgRenders(
    tracks.map(async track => ({
      track,
      result: await track.displays[0]!.renderSvg!({ ...opts, theme }),
    })),
  )
  const { tracksHeight, legendHeights, legendWidth } = layoutSvgTracks({
    tracks,
    theme,
    fontFamily: opts.fontFamily,
    textHeight,
    trackLabels,
  })
  return {
    tracks,
    displayResults: displayResults.map((r, i) => ({
      ...r,
      legendHeight: legendHeights[i],
    })),
    tracksHeight,
    legendWidth,
    skippedTracks,
  }
}

export function layoutSvgTracks({
  tracks,
  theme,
  fontFamily,
  textHeight,
  trackLabels,
}: {
  tracks: SvgRowTrack[]
  theme: ThemeOptions | undefined
  fontFamily: string | undefined
  textHeight: number
  trackLabels: TrackLabelMode
}) {
  const tracksHeight = totalHeight(tracks, trackLabels, textHeight)
  const keyed = tracks.map(
    track =>
      !track.displays[0]!.regionTooLarge &&
      svgLegendGutterWidth(track.displays[0]!, theme, Infinity, fontFamily) > 0,
  )
  const bodyTops = trackBoxOffsets(tracks, trackLabels, textHeight).map(
    (top, i) => top + labelOffset(tracks[i]!, trackLabels, textHeight),
  )
  const legendHeights = keyed.map((isKeyed, i) => {
    const next = keyed.findIndex((k, j) => k && j > i)
    return isKeyed
      ? (next === -1 ? tracksHeight : bodyTops[next]!) - bodyTops[i]!
      : undefined
  })
  return {
    tracksHeight,
    legendHeights,
    legendWidth: max(
      tracks.map((track, i) => {
        const height = legendHeights[i]
        return height === undefined
          ? 0
          : svgLegendGutterWidth(track.displays[0]!, theme, height, fontFamily)
      }),
      0,
    ),
  }
}
