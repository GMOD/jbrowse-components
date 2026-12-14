import { resolvePalette } from '@jbrowse/core/ui/palette'

import { getMafColorPalette } from '../util.ts'
import { drawMafDeletionLabels } from './deletions.ts'

import type { DeletionMarker } from '../../LinearMafDisplay/components/computeVisibleDeletions.ts'
import type { MafLabelContext2D } from './types.ts'

function mockCtx() {
  const texts: { text: string; fillStyle: string }[] = []
  const ctx = {
    fillStyle: '',
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    fillText(text: string) {
      texts.push({ text, fillStyle: String(this.fillStyle) })
    },
  } satisfies MafLabelContext2D
  return { ctx, texts }
}

// Wide and tall enough to clear both the `measureText` and MIN_HEIGHT_FOR_TEXT
// gates, so the label actually draws.
const marker: DeletionMarker = {
  xLeft: 100,
  width: 80,
  rowTop: 20,
  h: 12,
  length: 42,
}

function draw(mode: 'light' | 'dark') {
  const { ctx, texts } = mockCtx()
  drawMafDeletionLabels(
    ctx,
    [marker],
    getMafColorPalette(resolvePalette({ configTheme: { palette: { mode } } })),
  )
  return texts
}

// The gap cells the count sits on are `palette.mafGap`: #808080 in light and
// #c8c8c8 in dark, so a fixed white count vanishes on every dark-mode MAF.
test('the deleted-base count reads against the run it sits in, in both themes', () => {
  expect(draw('light')).toEqual([{ text: '42', fillStyle: '#fff' }])
  expect(draw('dark')).toEqual([
    { text: '42', fillStyle: 'rgba(0, 0, 0, 0.87)' },
  ])
})

test('draws nothing where the run is too narrow for the text', () => {
  const { ctx, texts } = mockCtx()
  const palette = getMafColorPalette(resolvePalette())
  drawMafDeletionLabels(ctx, [{ ...marker, width: 1 }], palette)
  expect(texts).toEqual([])
})

// The fit test has to measure the font the label is DRAWN in. LABEL_FONT is
// monospace at 6.1px a digit; `measureText`'s default table is Helvetica at
// 5.55px, and the 2px padding hid the 0.55px-a-digit shortfall up to three
// digits. A four-digit count is the first that overflows: 26px of run holds
// 24.19px of Helvetica "1000" and 24.4px of the Courier actually painted.
test('a run is measured in the monospace font the count is drawn in', () => {
  const { ctx, texts } = mockCtx()
  const palette = getMafColorPalette(resolvePalette())
  drawMafDeletionLabels(ctx, [{ ...marker, width: 26, length: 1000 }], palette)
  expect(texts).toEqual([])
  drawMafDeletionLabels(ctx, [{ ...marker, width: 27, length: 1000 }], palette)
  expect(texts.map(t => t.text)).toEqual(['1000'])
})
