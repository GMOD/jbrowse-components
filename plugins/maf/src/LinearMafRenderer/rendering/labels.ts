import { LABEL_FONT } from './types.ts'

import type { VisibleLabel } from '../../LinearMafDisplay/components/computeVisibleLabels.ts'
import type { MafLabelColors } from '../util.ts'
import type { MafLabelContext2D } from './types.ts'

/** Each letter in the contrast of its cell's base color. */
export function drawMafLabels(
  ctx: MafLabelContext2D,
  labels: VisibleLabel[],
  { forBase, unknownBase }: MafLabelColors,
) {
  if (labels.length > 0) {
    ctx.font = LABEL_FONT.css
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    for (const label of labels) {
      ctx.fillStyle = forBase[label.lowerBase] ?? unknownBase
      ctx.fillText(label.text, label.x, label.y)
    }
  }
}
