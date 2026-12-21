import { makeWiggleRenderState } from './wiggleComponentUtils.ts'

import type { WiggleRenderStateModel } from './wiggleComponentUtils.ts'

/**
 * Where a wiggle-family display puts its plot inside its own height: one plot
 * box insets by the scalebar label gutter so its end labels aren't clipped, a
 * stack of rows puts `numRows` rows edge-to-edge over the full height.
 *
 * One value because the halves have to move together — the render height, the
 * on-screen canvas box, the SVG clip group and `computeYTicks`' offset — or the
 * axis ends up labelling data it is not drawn against.
 */
export interface WigglePlotGeometry {
  /** top of the plot canvas within the display, and the axis's own inset */
  yTop: number
  /** height of the plot canvas: the full stack, not one row */
  plotHeight: number
  numRows: number
  /** the box one row's axis is laid out in, `yTop` twice over included */
  tickHeight: number
}

/** What the shared views below read off the display that installs them. */
export interface WiggleDisplayViewsHost extends WiggleRenderStateModel {
  canvasWidthPx: number
  plotGeometry: WigglePlotGeometry
  wiggleRows: readonly { sources: readonly unknown[] }[]
  minBarHeight: number
}

/**
 * The render state a wiggle-family display states once `plotGeometry` names
 * where its plot sits. Installed as a `.views()` layer of its own.
 *
 * A plain function rather than another mixin: `types.compose` depth is a real
 * ceiling in these chains (ADR-041), and a mixin composed beside
 * `TrackHeightMixin` and `MultiRegionDisplayMixin` cannot see the
 * `plotGeometry` and `canvasWidthPx` it reads without casting to reach them.
 */
export function wiggleDisplayViews(self: WiggleDisplayViewsHost) {
  return {
    /**
     * #getter
     */
    get renderState() {
      const { plotHeight, numRows } = self.plotGeometry
      return makeWiggleRenderState(self, {
        width: self.canvasWidthPx,
        height: plotHeight,
        numRows,
        // A row several sources share (an overlay plot, or a grouped row) gets
        // no floor: the floored bar would mark whichever source drew last
        // rather than the one it belongs to (issue #4279). A source on its own
        // — a plain bigWig, or each source in its own row — keeps the floor.
        minBarHeightPx:
          self.minBarHeight === 0 ||
          self.wiggleRows.some(row => row.sources.length > 1)
            ? 0
            : self.minBarHeight,
      })
    },
  }
}
