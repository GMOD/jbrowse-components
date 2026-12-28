import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { alpha } from '@jbrowse/core/ui/palette'
import { getFillProps } from '@jbrowse/core/util'

import type { RowBand } from '@jbrowse/tree-sidebar'

// One soft blue in every theme, as no palette color is this quiet. On a dark
// ground the light theme's opacity barely shows.
const SHADE_COLOR = '#2f6db3'
const SHADE_OPACITY = { light: 0.1, dark: 0.2 }

/**
 * A pale fill behind every other group of the facet, the first one shaded, live
 * and in the SVG export, which clips to the whole display, so a group scrolled
 * partly out of the plot is cut here. An edge lands on the pixel
 * `RowSeparatorLines` draws that row boundary in.
 */
// eslint-disable-next-line no-restricted-syntax -- drawn inside a frozen SVG figure
export function FacetShadeRects({
  bands,
  rowHeight,
  width,
  scrollTop,
  viewportHeight,
}: {
  bands: readonly RowBand[]
  rowHeight: number
  width: number
  scrollTop: number
  viewportHeight: number
}) {
  const palette = usePalette()
  // one group has no edge to show, and shading it would tint the whole plot
  if (bands.length < 2) {
    return null
  }
  const edge = (row: number) =>
    Math.min(
      Math.max(Math.floor(rowHeight * row) - scrollTop, 0),
      viewportHeight,
    )
  return bands.map((band, idx) => {
    const y = edge(band.start)
    const bottom = edge(band.end)
    return idx % 2 !== 0 || bottom <= y ? null : (
      <rect
        key={band.key}
        data-testid="facet_shade"
        x={0}
        y={y}
        width={width}
        height={bottom - y}
        // getFillProps splits the alpha onto fill-opacity, which survives the
        // SVG export
        {...getFillProps(alpha(SHADE_COLOR, SHADE_OPACITY[palette.mode]))}
      />
    )
  })
}
