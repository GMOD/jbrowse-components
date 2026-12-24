/**
 * Packed ABGR → `rgba(...)`, and the run-tracking fill a painter wraps it in.
 *
 * `@jbrowse/core/util/colorBits` re-exports `abgrToCssRgba` from here: core
 * depends on render-core, never the reverse. The direction that genuinely
 * needs core is resolving a CSS color to a packed number, which is why a
 * shape takes packed colors and the display resolves them.
 */
export function abgrToCssRgba(c: number) {
  const a = ((c >>> 24) & 255) / 255
  return `rgba(${c & 255},${(c >>> 8) & 255},${(c >>> 16) & 255},${a})`
}

/**
 * The seam pad a rect of color `abgr` takes: none on a translucent one, whose
 * overlap with its neighbour would paint as a dark stripe at the join.
 */
export function seamPxFor(abgr: number, seamPx: number) {
  return abgr >>> 24 === 255 ? seamPx : 0
}

/**
 * A fill-style setter that only touches `ctx.fillStyle` when the color
 * changes. Most of a painting is runs of one color, and both the string
 * allocation and the context write cost more than the comparison.
 */
export function makeAbgrFill(ctx: {
  fillStyle: string | CanvasGradient | CanvasPattern
}) {
  let last: number | undefined
  return (abgr: number) => {
    if (abgr !== last) {
      last = abgr
      ctx.fillStyle = abgrToCssRgba(abgr)
    }
  }
}
