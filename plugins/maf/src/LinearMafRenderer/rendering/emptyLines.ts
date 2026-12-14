import type { EmptyLineSegment } from '../../LinearMafDisplay/components/computeVisibleEmptyLines.ts'
import type { MafColorPalette } from '../util.ts'
import type { MarkContext2D } from '@jbrowse/render-core/marks'

/**
 * Draw MAF `e`-line (bridged/empty) rows, matching UCSC conventions:
 * - `C` contiguous: a single center line
 * - `I` / `n` intervening bases: a double line, or one where the row cannot
 *   hold two
 * - `M` missing data: a pale fill bar
 */
export function drawMafEmptyLines(
  ctx: MarkContext2D,
  segments: EmptyLineSegment[],
  palette: MafColorPalette,
) {
  for (const s of segments) {
    if (s.status === 'M') {
      ctx.fillStyle = palette.missingDataColor
      ctx.fillRect(s.x, s.rowTop, s.width, s.h)
    } else {
      ctx.fillStyle = palette.bridgeLineColor
      const mid = Math.round(s.rowTop + s.h / 2)
      if (s.status === 'C') {
        ctx.fillRect(s.x, mid, s.width, 1)
      } else {
        const gap = Math.max(1, Math.min(2, Math.floor(s.h / 4)))
        if (mid - gap >= s.rowTop && mid + gap + 1 <= s.rowTop + s.h) {
          ctx.fillRect(s.x, mid - gap, s.width, 1)
          ctx.fillRect(s.x, mid + gap, s.width, 1)
        } else {
          ctx.fillRect(s.x, Math.floor(s.rowTop + s.h / 2), s.width, 1)
        }
      }
    }
  }
}
