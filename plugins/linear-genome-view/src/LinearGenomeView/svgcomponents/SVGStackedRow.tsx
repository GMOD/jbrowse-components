import { getSession } from '@jbrowse/core/util'

import SVGHighlightsOverlay from './SVGHighlightsOverlay.tsx'
import SVGRowHeader from './SVGRowHeader.tsx'
import { SVGViewChrome } from './SVGView.tsx'
import { sessionTrackRows } from './util.ts'

import type { LinearGenomeViewModel } from '../index.ts'
import type { SvgDisplayResult } from './util.ts'
import type { TrackLabelMode } from '@jbrowse/display-kit/types'

export default function SVGStackedRow({
  view,
  rendered,
  top,
  margin,
  fontSize,
  textHeight,
  rulerHeight,
  trackLabels,
  trackLabelOffset,
  showGridlines,
  showAssemblyName,
  showScalebar,
}: {
  view: LinearGenomeViewModel
  rendered: { displayResults: SvgDisplayResult[]; tracksHeight: number }
  top: number
  margin: number
  fontSize: number
  textHeight: number
  rulerHeight: number
  trackLabels: TrackLabelMode
  trackLabelOffset: number
  showGridlines: boolean
  showAssemblyName?: boolean
  showScalebar?: boolean
}) {
  return (
    <g transform={`translate(${margin} ${top})`}>
      <SVGViewChrome
        view={view}
        rows={sessionTrackRows(rendered.displayResults, getSession(view))}
        highlights={gaps => (
          <SVGHighlightsOverlay
            model={view}
            tracksHeight={rendered.tracksHeight}
            gaps={gaps}
          />
        )}
        header={
          <SVGRowHeader
            view={view}
            fontSize={fontSize}
            rulerHeight={rulerHeight}
            showAssemblyName={showAssemblyName}
            showScalebar={showScalebar}
          />
        }
        fontSize={fontSize}
        textHeight={textHeight}
        trackLabels={trackLabels}
        trackLabelOffset={trackLabelOffset}
        contentTop={rulerHeight}
        tracksHeight={rendered.tracksHeight}
        showGridlines={showGridlines}
        leftBuffer={margin}
      />
    </g>
  )
}
