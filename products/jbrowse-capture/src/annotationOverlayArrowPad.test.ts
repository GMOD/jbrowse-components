/**
 * @jest-environment <rootDir>/config/jest/jsdom.cjs
 */
import {
  ANNOTATION_OVERLAY_ID,
  drawAnnotationOverlay,
} from './annotationOverlay.ts'

const realRect = Element.prototype.getBoundingClientRect

beforeAll(() => {
  Element.prototype.getBoundingClientRect = function getBoundingClientRect() {
    return { left: 0, top: 0, width: 1024, height: 768 } as DOMRect
  }
})

afterAll(() => {
  Element.prototype.getBoundingClientRect = realRect
})

// hprc_graph_vs_callset offset its head by dx/dy to clear the ring round the
// node, so the arrow aimed beside the ring; a pad keeps it aimed at the centre
test("a padded arrow aims at its target's centre and stops pad short of it", () => {
  document.body.replaceChildren()
  const strokeWidth = 4
  const { unresolved } = drawAnnotationOverlay(
    [
      {
        type: 'arrow',
        from: { x: 100, y: 100 },
        anchor: {
          graphNode: 'allele',
          rect: { left: 400, top: 500, width: 0, height: 0 },
        },
        pad: 30,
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
  const headLen = 8 * strokeWidth
  const tip = {
    x: x2 + ((x2 - x1) / dist) * headLen,
    y: y2 + ((y2 - y1) / dist) * headLen,
  }
  expect(Math.hypot(400 - tip.x, 500 - tip.y)).toBeCloseTo(30)
  expect((tip.x - 100) * (500 - 100)).toBeCloseTo((tip.y - 100) * (400 - 100))
})
