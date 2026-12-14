import { resolvePalette } from '@jbrowse/core/ui/palette'

import { getMafColorPalette, getMafLabelColors } from '../util.ts'
import { drawMafCodons } from './codons.ts'
import { drawMafLabels } from './labels.ts'

import type { VisibleLabel } from '../../LinearMafDisplay/components/computeVisibleLabels.ts'
import type { MafLabelContext2D } from './types.ts'

function fillOf(label: VisibleLabel, mode: 'light' | 'dark') {
  const palette = resolvePalette({ configTheme: { palette: { mode } } })
  let fill = ''
  const ctx = {
    fillStyle: '',
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    fillText() {
      fill = String(this.fillStyle)
    },
  } satisfies MafLabelContext2D
  drawMafLabels(ctx, [label], getMafLabelColors(palette))
  return { fill, palette }
}

test.each(['light', 'dark'] as const)(
  'an IUPAC letter reads against its unknown-base cell (%s)',
  mode => {
    const { fill, palette } = fillOf(
      { x: 0, y: 0, text: 'R', lowerBase: 'r' },
      mode,
    )
    expect(fill).not.toBe(getMafColorPalette(palette).unknownBaseColor)
  },
)

// Setting `ctx.font` flushes the document's pending style recalc, so a draw
// with no letter must not pay it; `drawMafDeletionLabels` keeps the same gate.
test('a letter pass with nothing to draw leaves the font alone', () => {
  const fontSets: string[] = []
  const ctx = {
    fillStyle: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    get font() {
      return fontSets.at(-1) ?? ''
    },
    set font(font: string) {
      fontSets.push(font)
    },
    fillText() {},
  } satisfies MafLabelContext2D
  const palette = resolvePalette({
    configTheme: { palette: { mode: 'light' } },
  })
  drawMafLabels(ctx, [], getMafLabelColors(palette))
  drawMafCodons(ctx, [], '#000')
  expect(fontSets).toEqual([])
})
