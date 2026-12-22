import { svgTrackName } from '@jbrowse/core/svg/trackNames'
import { max, measureText, sum } from '@jbrowse/core/util'
import { exportedHeight } from '@jbrowse/display-kit/renderDisplaySvg'
import { leftAxisGutterWidth } from '@jbrowse/display-ui/axisPlacement'

import {
  HEADER_BAR_HEIGHT,
  HEADER_OVERVIEW_HEIGHT,
  SVG_SCALEBAR_CAP,
} from '../consts.ts'
import { REF_NAME_LABEL_FONT_SIZE } from '../util.ts'

import type { ExportSvgOptions, TrackLabelMode } from '../types.ts'
import type { PaddingSpan, RegionsOrientation } from '../util.ts'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { TrackCatalog } from '@jbrowse/core/util'
import type { BlockSet } from '@jbrowse/core/util/blockTypes'
import type { LgvSvgExportable } from '@jbrowse/display-kit/renderDisplaySvg'
import type { ExportTextStyle } from '@jbrowse/display-kit/types'
import type { YAxis } from '@jbrowse/display-ui'
import type { ReactNode } from 'react'

export interface LgvSvgChromeView {
  id: string
  width: number
  offsetPx: number
  bpPerPx: number
  assemblyNames: string[]
  hasVisibleContent: boolean
  dynamicBlocks: BlockSet
  staticBlocks: BlockSet
  staticBlocksTranslateX: number
  gridlineTicks: { major: boolean; x: number }[]
  scalebarLabels: { x: number; label: string; key: string }[]
  paddingSpans: readonly PaddingSpan[]
  displayedRegionsOrientation: RegionsOrientation
}

type SidebarDisplay = Pick<
  LgvSvgExportable,
  'svgSidebarWidth' | 'svgControlsStrip' | 'svgTrackLabelNote'
> & { axes?: YAxis[] }

interface TrackHeights {
  displays: ({ height: number; prefersOffset?: boolean } & SidebarDisplay)[]
}

type SvgRowDisplay = {
  height: number
  regionTooLarge?: boolean
  drawsGenomicCoordinates?: boolean
  prefersOffset?: boolean
} & SidebarDisplay

export interface SvgRowTrack {
  displays: SvgRowDisplay[]
}

export interface SvgTrackRow {
  trackId: string
  name: string
  track: SvgRowTrack
  result: ReactNode
  legendHeight?: number
}

export function svgTrackLabel(track: SidebarTrack, session: TrackCatalog) {
  const name = svgTrackName(track, session)
  const note = track.displays[0]?.svgTrackLabelNote
  return note ? `${name} · ${note}` : name
}

export function sessionTrackRows(
  displayResults: SvgDisplayResult[],
  session: TrackCatalog,
): SvgTrackRow[] {
  return displayResults.map(({ track, result, legendHeight }) => ({
    trackId: String(track.configuration.trackId),
    name: svgTrackLabel(track, session),
    track,
    result,
    legendHeight,
  }))
}

export interface SvgDisplayResult {
  track: {
    configuration: AnyConfigurationModel
    displays: ({
      height: number
      regionTooLarge?: boolean
      drawsGenomicCoordinates?: boolean
    } & SidebarDisplay)[]
  }
  result: ReactNode
  legendHeight?: number
}

export const trackSpacing = 2

export function gridlineTickXs(model: {
  staticBlocksTranslateX: number
  gridlineTicks: { major: boolean; x: number }[]
}) {
  const dx = model.staticBlocksTranslateX
  const major: number[] = []
  const minor: number[] = []
  for (const tick of model.gridlineTicks) {
    ;(tick.major ? major : minor).push(dx + tick.x)
  }
  return { dx, major, minor }
}

export function viewportSeams(model: {
  width: number
  staticBlocksTranslateX: number
  paddingSpans: readonly PaddingSpan[]
}) {
  return model.paddingSpans
    .filter(span => span.kind === 'seam')
    .map(span => ({ ...span, x: span.x + model.staticBlocksTranslateX }))
    .filter(span => span.x > -1 && span.x < model.width)
}

export function vlinePath(xs: number[], y1: number, y2: number) {
  return xs.map(x => `M${x} ${y1}V${y2}`).join('')
}

const ROW_GAP = 4

const LABEL_INK_EM = 1.16
const LABEL_DESCENT_EM = 0.22

export function labelInkHeight(fontSize: number) {
  return Math.ceil(fontSize * LABEL_INK_EM)
}

function labelDescent(fontSize: number) {
  return Math.ceil(fontSize * LABEL_DESCENT_EM)
}

/**
 * resolved from the same ink constants that reserve the space, not `hanging`
 */
export function labelBaselineFromTop(topY: number, fontSize: number) {
  return topY + labelInkHeight(fontSize) - labelDescent(fontSize)
}

const LABEL_PAD_TOP = 1
const LABEL_PAD_BOTTOM = 3

export function defaultTextHeight(fontSize: number) {
  return labelInkHeight(fontSize) + LABEL_PAD_TOP + LABEL_PAD_BOTTOM
}

export function offsetLabelBaselineY(textHeight: number, fontSize: number) {
  return textHeight - LABEL_PAD_BOTTOM - labelDescent(fontSize)
}

export function insetLabelBaselineY(fontSize: number) {
  return labelBaselineFromTop(LABEL_PAD_TOP, fontSize)
}

export function getRowHeaderLayout({
  fontSize,
  showScalebar,
}: {
  fontSize: number
  showScalebar: boolean
}) {
  const label = labelInkHeight(fontSize)
  const scalebarLineY = showScalebar
    ? -(ROW_GAP + label + SVG_SCALEBAR_CAP)
    : undefined
  const belowAssemblyName =
    scalebarLineY === undefined ? 0 : scalebarLineY - SVG_SCALEBAR_CAP
  const assemblyInkTop = belowAssemblyName - ROW_GAP - label
  return {
    scalebarLineY,
    assemblyLabelBaselineY: labelBaselineFromTop(assemblyInkTop, fontSize),
    bandHeight: -assemblyInkTop,
  }
}

export type HeaderLayout = ReturnType<typeof getHeaderLayout>

export function getHeaderLayout({
  fontSize,
  showCytobands,
  rulerHeight,
}: {
  fontSize: number
  showCytobands: boolean
  rulerHeight: number
}) {
  const assemblyLabelHeight = labelInkHeight(fontSize)
  const cytobandTop = assemblyLabelHeight + ROW_GAP
  const polygonTop = cytobandTop + HEADER_OVERVIEW_HEIGHT
  const scalebarLineY = showCytobands
    ? polygonTop + HEADER_BAR_HEIGHT
    : cytobandTop + SVG_SCALEBAR_CAP
  const rulerTop =
    scalebarLineY + SVG_SCALEBAR_CAP + labelInkHeight(fontSize) + ROW_GAP
  return {
    assemblyLabelBaselineY: labelBaselineFromTop(0, fontSize),
    cytobandTop,
    scalebarLineY,
    rulerTop,
    tracksTop: rulerTop + rulerHeight,
  }
}

export const RULER_MAJOR_TICK = 5
export const RULER_MINOR_TICK = 3
const RULER_TICK_LABEL_GAP = 2

export function getRulerLayout(rulerHeight: number) {
  const tickTopY = rulerHeight - 2 - RULER_MAJOR_TICK
  return { tickTopY, numbersBaselineY: tickTopY - RULER_TICK_LABEL_GAP }
}

export const refNameLabelBaselineY = labelBaselineFromTop(
  0,
  REF_NAME_LABEL_FONT_SIZE,
)

export function trackLabelMode(
  track: { displays: ({ prefersOffset?: boolean } & SidebarDisplay)[] },
  trackLabels: TrackLabelMode,
): TrackLabelMode {
  return (trackLabels === 'overlapping' && track.displays[0]?.prefersOffset) ||
    (trackLabels === 'left' && trackSidebarWidth(track) > 0)
    ? 'offset'
    : trackLabels
}

export function labelOffset(
  track: TrackHeights,
  trackLabels: TrackLabelMode,
  textHeight: number,
) {
  return trackLabelMode(track, trackLabels) === 'offset' ? textHeight : 0
}

interface SidebarTrack {
  configuration: AnyConfigurationModel
  displays: SidebarDisplay[]
}

export const TRACK_LABEL_GAP = 40

export function trackLeftAxisWidth(track: { displays: SidebarDisplay[] }) {
  return leftAxisGutterWidth(track.displays[0]?.axes ?? [])
}

// `fontFamily` must be the export's own, or the gutter is mis-measured
export function trackLabelLeftOffset({
  tracks,
  trackLabels,
  fontSize,
  fontFamily,
  session,
}: {
  tracks: SidebarTrack[]
  trackLabels: TrackLabelMode
  fontSize: number
  fontFamily?: string
  session: TrackCatalog
}) {
  return trackLabelGutterWidth({
    rows: tracks.map(track => ({ track, name: svgTrackLabel(track, session) })),
    trackLabels,
    fontSize,
    fontFamily,
  })
}

export function trackLabelGutterWidth({
  rows,
  trackLabels,
  fontSize,
  fontFamily,
}: {
  rows: {
    track: { displays: ({ prefersOffset?: boolean } & SidebarDisplay)[] }
    name: string
  }[]
  trackLabels: TrackLabelMode
  fontSize: number
  fontFamily?: string
}) {
  return max(
    rows.map(({ track, name }) =>
      Math.max(
        trackSidebarWidth(track, { fontSize, fontFamily }),
        trackLabelMode(track, trackLabels) === 'left'
          ? measureText(name, fontSize, fontFamily) +
              TRACK_LABEL_GAP +
              trackLeftAxisWidth(track)
          : 0,
      ),
    ),
    0,
  )
}

export function trackSidebarWidth(
  track: Pick<SidebarTrack, 'displays'>,
  text?: ExportTextStyle,
) {
  return track.displays[0]?.svgSidebarWidth?.(text) ?? 0
}

export function trackBoxHeight(
  track: TrackHeights,
  trackLabels: TrackLabelMode,
  textHeight: number,
) {
  const height =
    exportedHeight(track.displays[0]!) +
    labelOffset(track, trackLabels, textHeight) +
    trackSpacing
  return trackLabelMode(track, trackLabels) === 'left'
    ? Math.max(height, textHeight)
    : height
}

export function trackBoxOffsets(
  tracks: TrackHeights[],
  trackLabels: TrackLabelMode,
  textHeight: number,
) {
  const offsets: number[] = []
  let total = 0
  for (const track of tracks) {
    offsets.push(total)
    total += trackBoxHeight(track, trackLabels, textHeight)
  }
  return offsets
}

export function totalHeight(
  tracks: TrackHeights[],
  trackLabels: TrackLabelMode,
  textHeight: number,
) {
  return sum(tracks.map(t => trackBoxHeight(t, trackLabels, textHeight)))
}

export function lgvSvgLayoutOptions(opts: ExportSvgOptions) {
  const {
    fontSize = 13,
    textHeight = defaultTextHeight(fontSize),
    rulerHeight = 34,
    trackLabels = 'offset',
    showGridlines = false,
  } = opts
  return { fontSize, textHeight, rulerHeight, trackLabels, showGridlines }
}
