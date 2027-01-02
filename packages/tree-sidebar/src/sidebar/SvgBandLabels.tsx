import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { alpha } from '@jbrowse/core/ui/palette'
import { getFillProps, max, measureText } from '@jbrowse/core/util'
import { TEXT_BASELINE_RATIO } from '@jbrowse/display-ui'

import { fittedLabel } from './fittedLabel.ts'
import { sidebarFontSize } from './rowLabelsBoxWidth.ts'

import type { RowBand } from '../rows/bandRows.ts'
import type { ExportTextStyle } from '@jbrowse/display-kit/types'

const TEXT_PAD = 6

/** Px between a name written across and either edge of its strip. */
const ACROSS_INSET = 4

/** Widest a name written across may draw, in ems, as a row label's is. */
const ACROSS_MAX_EMS = 10

function bandFontSize(text?: ExportTextStyle) {
  return Math.round(0.9 * sidebarFontSize(text))
}

/**
 * How the bands' names are written, and the width that takes. They run up their
 * rows, in a strip as narrow as a line of text, unless writing them across
 * leaves more of them whole: a band of a few thin rows has the height for a line
 * and not for its name on end. The band of rows with no value is not counted, so
 * a few stragglers do not turn the names of the groups.
 */
function bandStrip(
  bands: readonly RowBand[],
  rowHeight: number,
  text?: ExportTextStyle,
) {
  const fontSize = bandFontSize(text)
  const widest = ACROSS_MAX_EMS * fontSize
  const names = bands.map(band => ({
    counts: band.key !== '',
    length: measureText(band.label, fontSize, text?.fontFamily),
    height: (band.end - band.start) * rowHeight,
  }))
  const holdingALine = names.filter(n => n.height >= fontSize)
  const across =
    holdingALine.filter(n => n.counts && n.length <= widest).length >
    names.filter(n => n.counts && n.length <= n.height - TEXT_PAD).length
  // what a name across may take, kept apart from `width`, which adding and then
  // taking off the insets rounds to under the widest name
  const roomAcross = Math.min(max(holdingALine.map(n => n.length)), widest)
  return {
    across,
    roomAcross,
    width: across ? roomAcross + 2 * ACROSS_INSET : fontSize + 3,
  }
}

/** Px the band strip takes beside the tree, ahead of the row labels. */
export function bandLabelWidth(
  bands: readonly RowBand[],
  rowHeight: number,
  text?: ExportTextStyle,
) {
  return bands.length ? bandStrip(bands, rowHeight, text).width : 0
}

/**
 * The bands' strip in the margin: one column beside the tree, each band's name
 * written up its rows (ggplot2's `strip.position = "left"`, ComplexHeatmap's
 * `row_title`) or across them (`bandStrip`), cut short with an ellipsis where
 * there is no room for it, and whole on hover. One background rect under every band, since a rect
 * per band blends twice at a fractional boundary.
 */
export function SvgBandLabels({
  bands,
  rowHeight,
  x,
  scrollTop = 0,
  availableHeight,
  text,
}: {
  bands: readonly RowBand[]
  rowHeight: number
  x: number
  scrollTop?: number
  availableHeight?: number
  text?: ExportTextStyle
}) {
  const palette = usePalette()
  const first = bands[0]
  const last = bands.at(-1)
  if (!first || !last) {
    return null
  }
  const fontSize = bandFontSize(text)
  const { across, roomAcross, width } = bandStrip(bands, rowHeight, text)
  const mid = width / 2
  const baselineDrop = fontSize * (TEXT_BASELINE_RATIO - 0.5)
  const top = first.start * rowHeight - scrollTop
  return (
    <g data-testid="row_band_labels" transform={`translate(${x} 0)`}>
      <rect
        x={0}
        y={top}
        width={width}
        height={(last.end - first.start) * rowHeight}
        {...getFillProps(alpha(palette.background.paper, 0.8))}
      />
      {bands.map(band => {
        const y = band.start * rowHeight - scrollTop
        const height = (band.end - band.start) * rowHeight
        const offscreen =
          availableHeight !== undefined &&
          (y + height < 0 || y > availableHeight)
        if (offscreen) {
          return null
        }
        const room = !across
          ? height - TEXT_PAD
          : height >= fontSize
            ? roomAcross
            : 0
        const label = fittedLabel(band.label, room, fontSize, text?.fontFamily)
        const cy = y + height / 2
        return (
          <g key={band.key}>
            <title>{band.label}</title>
            <rect
              x={0}
              y={y}
              width={width}
              height={height}
              fill="none"
              pointerEvents="all"
            />
            {label ? (
              <text
                x={across ? ACROSS_INSET : mid}
                y={cy + baselineDrop}
                transform={across ? undefined : `rotate(-90 ${mid} ${cy})`}
                fontSize={fontSize}
                textAnchor={across ? 'start' : 'middle'}
                {...getFillProps(palette.text.primary)}
              >
                {label}
              </text>
            ) : null}
          </g>
        )
      })}
    </g>
  )
}
