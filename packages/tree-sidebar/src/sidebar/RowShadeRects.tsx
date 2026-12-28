import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { alpha } from '@jbrowse/core/ui/palette'
import { getFillProps } from '@jbrowse/core/util'
import { snappedRowTopPx } from '@jbrowse/render-core/shaders/rowSnap'

import type { RowBand } from '../rows/bandRows.ts'

// One soft blue in every theme, as no palette color is this quiet. On a dark
// ground the light theme's opacity barely shows.
const ROW_SHADE_COLOR = '#2f6db3'
const ROW_SHADE_OPACITY = { light: 0.1, dark: 0.2 }

/**
 * A pale fill behind every second band of rows, the first band shaded, so the
 * edge between two groups shows across the whole plot. Drawn under the marks,
 * live and in the SVG export. A band edge lands on the pixel
 * `RowSeparatorLines` draws that row boundary in, and `dpr` means what it does
 * there.
 */
// eslint-disable-next-line no-restricted-syntax -- drawn inside a frozen SVG figure
export function RowShadeRects({
  bands,
  rowHeight,
  width,
  scrollTop = 0,
  viewportHeight,
  dpr,
}: {
  bands: readonly RowBand[]
  rowHeight: number
  width: number
  scrollTop?: number
  viewportHeight?: number
  dpr?: number
}) {
  const palette = usePalette()
  const edge = (row: number) =>
    dpr === undefined
      ? Math.floor(rowHeight * row) - scrollTop
      : snappedRowTopPx(row, rowHeight, scrollTop, dpr)
  // one band has no edge to show, and shading it would tint the whole plot
  if (bands.length < 2) {
    return null
  }
  return bands.map((band, idx) => {
    if (idx % 2 !== 0) {
      return null
    }
    const y = edge(band.start)
    const bottom = edge(band.end)
    return bottom <= 0 ||
      (viewportHeight !== undefined && y >= viewportHeight) ? null : (
      <rect
        key={band.key}
        data-testid="row_band_shade"
        x={0}
        y={y}
        width={width}
        height={bottom - y}
        // getFillProps splits the alpha onto fill-opacity, which survives the
        // SVG export
        {...getFillProps(
          alpha(ROW_SHADE_COLOR, ROW_SHADE_OPACITY[palette.mode]),
        )}
      />
    )
  })
}
