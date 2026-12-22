import { SvgClipRect } from '@jbrowse/core/svg/SvgExport'
import { svgNodeId } from '@jbrowse/core/svg/svgId'
import { getSession } from '@jbrowse/core/util'
import { exportedHeight } from '@jbrowse/display-kit/renderDisplaySvg'

import SVGGridlines from './SVGGridlines.tsx'
import SVGHighlightsOverlay from './SVGHighlightsOverlay.tsx'
import { SVGTrackRows } from './SVGTracks.tsx'
import { labelOffset, sessionTrackRows, trackBoxOffsets } from './util.ts'

import type { BandGap } from '../components/SVGHighlightBand.tsx'
import type { LinearGenomeViewModel } from '../index.ts'
import type { TrackLabelMode } from '../types.ts'
import type { LgvSvgChromeView, SvgDisplayResult, SvgTrackRow } from './util.ts'
import type { ReactNode } from 'react'

interface ViewLayout {
  header: ReactNode
  fontSize: number
  textHeight: number
  trackLabels: TrackLabelMode
  trackLabelOffset: number
  contentTop: number
  tracksHeight: number
  showGridlines: boolean
  leftBuffer: number
}

export default function SVGView({
  view,
  displayResults,
  ...layout
}: ViewLayout & {
  view: LinearGenomeViewModel
  displayResults: SvgDisplayResult[]
}) {
  return (
    <SVGViewChrome
      view={view}
      rows={sessionTrackRows(displayResults, getSession(view))}
      highlights={gaps => (
        <SVGHighlightsOverlay
          model={view}
          tracksHeight={layout.tracksHeight}
          gaps={gaps}
        />
      )}
      {...layout}
    />
  )
}

export function SVGViewChrome({
  view,
  rows,
  highlights,
  header,
  fontSize,
  textHeight,
  trackLabels,
  trackLabelOffset,
  contentTop,
  tracksHeight,
  showGridlines,
  leftBuffer,
}: ViewLayout & {
  view: LgvSvgChromeView
  rows: SvgTrackRow[]
  highlights?: (gaps: BandGap[]) => ReactNode
}) {
  const tracks = rows.map(r => r.track)
  const offsets = trackBoxOffsets(tracks, trackLabels, textHeight)
  const nonGenomicBands = tracks.flatMap((track, i) => {
    const display = track.displays[0]!
    return display.drawsGenomicCoordinates === false
      ? [
          {
            top: offsets[i]! + labelOffset(track, trackLabels, textHeight),
            height: exportedHeight(display),
          },
        ]
      : []
  })
  return (
    <>
      <g transform={`translate(${trackLabelOffset})`}>{header}</g>
      {showGridlines ? (
        <g transform={`translate(${trackLabelOffset} ${contentTop})`}>
          <SVGGridlines model={view} height={tracksHeight} />
        </g>
      ) : null}
      <g transform={`translate(0 ${contentTop})`}>
        <SVGTrackRows
          textHeight={textHeight}
          trackLabels={trackLabels}
          fontSize={fontSize}
          view={view}
          rows={rows}
          trackLabelOffset={trackLabelOffset}
          leftBuffer={leftBuffer}
        />
      </g>
      <g transform={`translate(${trackLabelOffset} ${contentTop})`}>
        <SvgClipRect
          id={`highlight-clip-${svgNodeId(view)}`}
          width={view.width}
          height={tracksHeight}
        >
          {highlights?.(nonGenomicBands)}
        </SvgClipRect>
      </g>
    </>
  )
}
