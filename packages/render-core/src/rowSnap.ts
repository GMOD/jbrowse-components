// A row stack's edges on the device pixel grid, for a display whose rows tile.
// Rows meeting mid-pixel and antialiased each cover part of the pixel, and
// composited OVER they let the background through, as a Canvas2D fillRect at
// fractional y does. Snapped, every pixel belongs to one row.
//
// `dpr` is the backing store's own y scale (`backingScale(canvasHeight)`), so
// the edges land on its pixel boundaries even where it departs from `getDpr()`.

/** The top of row `row` in a stack scrolled by `scrollTop`. */
export function snappedRowTopPx(
  row: number,
  rowHeight: number,
  scrollTop: number,
  dpr: number,
) {
  return Math.floor((row * rowHeight - scrollTop) * dpr + 0.5) / dpr
}

/**
 * The bottom of a band `drawnHeightPx` tall hung from row `row`'s top. A band
 * one row tall ends exactly on the next row's snapped top, so the rows tile,
 * and every band keeps at least one device pixel.
 */
export function snappedRowBottomPx(
  row: number,
  rowHeight: number,
  drawnHeightPx: number,
  scrollTop: number,
  dpr: number,
) {
  return Math.max(
    snappedRowTopPx(row + drawnHeightPx / rowHeight, rowHeight, scrollTop, dpr),
    snappedRowTopPx(row, rowHeight, scrollTop, dpr) + 1 / dpr,
  )
}
