import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { stripAlpha } from '@jbrowse/core/util'
import { SvgHaloText } from '@jbrowse/display-ui'

import {
  TRACK_LABEL_GAP,
  insetLabelBaselineY,
  offsetLabelBaselineY,
} from './util.ts'

import type { TrackLabelMode } from '../types.ts'

function labelPosition({
  trackLabels,
  trackLabelOffset,
  leftAxisWidth,
  textHeight,
  fontSize,
  x,
}: {
  trackLabels: TrackLabelMode
  trackLabelOffset: number
  leftAxisWidth: number
  textHeight: number
  fontSize: number
  x: number
}): { x: number; y: number; textAnchor?: 'end' } {
  if (trackLabels === 'left') {
    return {
      x: trackLabelOffset - leftAxisWidth - TRACK_LABEL_GAP,
      y: insetLabelBaselineY(fontSize),
      textAnchor: 'end',
    }
  }
  if (trackLabels === 'offset') {
    return { x, y: offsetLabelBaselineY(textHeight, fontSize) }
  }
  return { x: x + 5, y: insetLabelBaselineY(fontSize) }
}

export default function SVGTrackLabel({
  trackLabels,
  trackName,
  fontSize,
  textHeight,
  trackLabelOffset,
  leftAxisWidth,
  x,
}: {
  trackName: string
  trackLabels: TrackLabelMode
  fontSize: number
  textHeight: number
  trackLabelOffset: number
  leftAxisWidth: number
  x: number
}) {
  const palette = usePalette()
  if (trackLabels === 'hidden') {
    return null
  }
  const pos = labelPosition({
    trackLabels,
    trackLabelOffset,
    leftAxisWidth,
    textHeight,
    fontSize,
    x,
  })
  const fill = stripAlpha(palette.text.primary)
  return trackLabels === 'overlapping' ? (
    <SvgHaloText
      x={pos.x}
      y={pos.y}
      fontSize={fontSize}
      fill={fill}
      halo={stripAlpha(palette.background.paper)}
      haloWidth={3}
    >
      {trackName}
    </SvgHaloText>
  ) : (
    <text
      x={pos.x}
      y={pos.y}
      textAnchor={pos.textAnchor}
      fontSize={fontSize}
      fill={fill}
    >
      {trackName}
    </text>
  )
}
