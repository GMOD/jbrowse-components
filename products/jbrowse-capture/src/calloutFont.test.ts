import { drawAnnotationOverlay } from './annotationOverlay.ts'
import { CALLOUT_FONT_FAMILY } from './calloutFont.ts'

test('the overlay names the family the font is loaded under', () => {
  drawAnnotationOverlay(
    [{ type: 'circle', text: '1', x: 10, y: 10 }],
    'overlay',
  )
  const text = document.querySelector('#overlay text')!
  expect(text.getAttribute('font-family')).toContain(CALLOUT_FONT_FAMILY)
})
