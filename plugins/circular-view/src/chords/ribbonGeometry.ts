import { ribbonControlPoints, ribbonOutlines } from './chordGeometry.ts'

import type { RibbonOutline } from './chordGeometry.ts'
import type { RibbonAngles } from './chordStage.ts'
import type { PathSink } from './pathSink.ts'

function traceOutline(
  sink: PathSink,
  outline: RibbonOutline,
  radius: number,
  bezierRadius: number,
) {
  const { a1, a2, m1, m2 } = outline
  const { out, back } = ribbonControlPoints(outline, radius, bezierRadius)
  sink.moveTo(radius, a1)
  sink.arcTo(a1, a2, radius)
  sink.quadTo(out[0], out[1], radius, m1)
  sink.arcTo(m1, m2, radius)
  sink.quadTo(back[0], back[1], radius, a1)
  sink.close()
}

/**
 * One alignment as a closed ribbon: its span on the anchor's arc, a curve to
 * the mate, the mate's span, and a curve home. The curves bow toward the center
 * by the same rule the variant chords use, so a figure carrying both draws them
 * as one family. A twisted ribbon's two lobes wind opposite ways, so its neck
 * goes round twice for the nonzero rule to fill the union of the three.
 */
export function traceRibbon(
  sink: PathSink,
  angles: RibbonAngles,
  radius: number,
  bezierRadius: number,
) {
  const [first, neck] = ribbonOutlines(angles, radius)
  traceOutline(sink, first, radius, bezierRadius)
  if (neck) {
    traceOutline(sink, neck, radius, bezierRadius)
    traceOutline(sink, neck, radius, bezierRadius)
  }
}
