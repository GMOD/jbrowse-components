/**
 * @jest-environment <rootDir>/config/jest/jsdom.cjs
 */
import {
  ANNOTATION_OVERLAY_ID,
  drawAnnotationOverlay,
} from './annotationOverlay.ts'

// renderOverlay's own, which runs in the page and so exports nothing
const ARROW_LEN = 8

const realRect = Element.prototype.getBoundingClientRect

beforeAll(() => {
  Element.prototype.getBoundingClientRect = function getBoundingClientRect() {
    return { left: 0, top: 0, width: 1024, height: 768 } as DOMRect
  }
})

afterAll(() => {
  Element.prototype.getBoundingClientRect = realRect
})

// An arrow nudged by dx/dy to clear what sits round its target aims beside the
// target; a pad keeps it aimed at the centre
test("a padded arrow aims at its target's centre and stops pad short of it", () => {
  document.body.replaceChildren()
  const tail = { x: 100, y: 100 }
  const target = { x: 400, y: 500 }
  const pad = 30
  const strokeWidth = 4
  const { unresolved } = drawAnnotationOverlay(
    [
      {
        type: 'arrow',
        from: tail,
        anchor: {
          graphNode: 'allele',
          rect: { left: target.x, top: target.y, width: 0, height: 0 },
        },
        pad,
        strokeWidth,
      },
    ],
    ANNOTATION_OVERLAY_ID,
  )
  expect(unresolved).toEqual([])
  const line = document.querySelector('line')!
  const num = (a: string) => Number(line.getAttribute(a))
  const [x1, y1, x2, y2] = [num('x1'), num('y1'), num('x2'), num('y2')]
  const dist = Math.hypot(x2 - x1, y2 - y1)
  const headLen = ARROW_LEN * strokeWidth
  const tip = {
    x: x2 + ((x2 - x1) / dist) * headLen,
    y: y2 + ((y2 - y1) / dist) * headLen,
  }
  expect(Math.hypot(target.x - tip.x, target.y - tip.y)).toBeCloseTo(pad)
  expect((tip.x - tail.x) * (target.y - tail.y)).toBeCloseTo(
    (tip.y - tail.y) * (target.x - tail.x),
  )
})

// A red arrow into a red mark reads only by an outline, so the line and its
// head are drawn through a filter that grows a white rim under them.
test('an arrow carries a white halo round its line and head', () => {
  document.body.replaceChildren()
  drawAnnotationOverlay(
    [{ type: 'arrow', from: { x: 100, y: 100 }, to: { x: 100, y: 400 } }],
    ANNOTATION_OVERLAY_ID,
  )
  const filterRef = document.querySelector('line')!.getAttribute('filter')
  const filter = document.querySelector(
    `filter#${/url\(#(.+)\)/.exec(filterRef ?? '')?.[1]}`,
  )
  expect(filter?.getAttribute('filterUnits')).toBe('userSpaceOnUse')
  expect(filter?.querySelector('feMorphology')?.getAttribute('operator')).toBe(
    'dilate',
  )
  expect(filter?.querySelector('feFlood')?.getAttribute('flood-color')).toBe(
    '#fff',
  )
})
