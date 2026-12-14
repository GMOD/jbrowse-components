import { LABEL_FONT } from './types.ts'

import type { CodonGlyph } from '../../LinearMafDisplay/codons.ts'
import type { MafLabelContext2D } from './types.ts'

/** The codon view's amino-acid letters, over the cells the backend painted. */
export function drawMafCodons(
  ctx: MafLabelContext2D,
  glyphs: CodonGlyph[],
  textColor: string,
) {
  if (glyphs.length > 0) {
    ctx.font = LABEL_FONT.css
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillStyle = textColor
    for (const g of glyphs) {
      ctx.fillText(g.aa, g.x, g.y)
    }
  }
}
