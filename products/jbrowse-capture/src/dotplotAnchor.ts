import { parseAnchorLocus, withViewHandle } from './annotationOverlay.ts'

import type {
  AnchorLocus,
  AnchorTrack,
  AnchorView,
  AnnotationAnchor,
  LocatedView,
} from './annotationOverlay.ts'
import type { Page } from 'puppeteer'

interface Axis {
  offsetPx: number
  displayedRegions: { refName: string; start: number; end: number }[]
  // a bare px offset into the concatenated regions, not the `{ index,
  // offsetPx }` the `bpToPx` util returns: reading `.offsetPx` off it lands the
  // callout in the top-left corner through a NaN rather than failing
  bpToPx: (args: { refName: string; coord: number }) => number | undefined
}

interface DotplotView extends AnchorView {
  hview?: Axis
  vview?: Axis
}

// Where a DotplotView drew a pair of loci, in viewport CSS px: the cell `hLoc`
// on the horizontal axis and `vLoc` on the vertical make, read off the axes'
// own layout since the plot is one canvas. An omitted axis spans the plot, and
// a bare refName is its whole chromosome. The vertical axis is inverted against
// the layout, its origin at the bottom-left, as the model's own `pxToBp` is.
// Undefined when the view, an axis, the canvas or a refName isn't there.
export const dotplotAnchorRect = (
  page: Page,
  anchor: AnnotationAnchor,
  wrap: boolean,
) =>
  withViewHandle(page, anchor, located =>
    located.evaluate(
      (
        { view }: LocatedView<AnchorTrack, DotplotView>,
        h: AnchorLocus | null,
        v: AnchorLocus | null,
      ) => {
        const hview = view?.hview
        const vview = view?.vview
        if (!view || !hview || !vview) {
          return undefined
        }
        // the canvas is the plot area, the frame less the two axis borders, so
        // its rect is the box the layout offsets below are measured in
        const canvas = document.querySelector(
          `[data-testid="view-container-${CSS.escape(view.id)}"] [data-testid="dotplot_webgl_canvas"]`,
        )
        if (!canvas) {
          return undefined
        }
        const r = canvas.getBoundingClientRect()
        // a locus as screen px along one axis, low first: a bare refName takes
        // its whole displayed region, and a reversed axis puts `end` first
        function span(axis: Axis, locus: AnchorLocus) {
          const whole = axis.displayedRegions.find(
            reg => reg.refName === locus.refName,
          )
          const start = locus.start ?? whole?.start
          const end = locus.end ?? whole?.end
          if (start === undefined || end === undefined) {
            return undefined
          }
          const a = axis.bpToPx({ refName: locus.refName, coord: start })
          const b = axis.bpToPx({ refName: locus.refName, coord: end })
          return a === undefined || b === undefined
            ? undefined
            : {
                lo: Math.min(a, b) - axis.offsetPx,
                hi: Math.max(a, b) - axis.offsetPx,
              }
        }
        const hs = h ? span(hview, h) : { lo: 0, hi: r.width }
        const vs = v ? span(vview, v) : { lo: 0, hi: r.height }
        if (!hs || !vs) {
          return undefined
        }
        return {
          left: r.left + hs.lo,
          width: hs.hi - hs.lo,
          // the flip: an axis's HIGH coordinate is the plot's TOP edge
          top: r.top + r.height - vs.hi,
          height: vs.hi - vs.lo,
        }
      },
      anchor.hLoc ? parseAnchorLocus(anchor.hLoc, wrap) : null,
      anchor.vLoc ? parseAnchorLocus(anchor.vLoc, wrap) : null,
    ),
  )
