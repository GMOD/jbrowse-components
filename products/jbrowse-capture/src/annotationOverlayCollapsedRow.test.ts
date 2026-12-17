/**
 * @jest-environment <rootDir>/config/jest/jsdom.cjs
 */
import {
  ANNOTATION_OVERLAY_ID,
  drawAnnotationOverlay,
} from './annotationOverlay.ts'

import type { AnnotationAnchor } from './annotationOverlay.ts'

// A synteny row collapsed to its ruler (`scalebarOnly`) draws no tracks area,
// so a `loc` on it found nothing to measure and every callout on a collapsed
// row was placed by `fracY` or a pixel. Its ruler starts at the same left edge
// the tracks area would, so the locus lands on the ruler.
const realRect = Element.prototype.getBoundingClientRect

beforeAll(() => {
  ;(globalThis as unknown as { CSS: unknown }).CSS = {
    escape: (s: string) => s,
  }
  Element.prototype.getBoundingClientRect = function getBoundingClientRect(
    this: Element,
  ) {
    const top = (this as HTMLElement).dataset.top
    return top === undefined
      ? ({ left: 0, top: 0, width: 0, height: 0 } as DOMRect)
      : ({ left: 20, top: Number(top), width: 800, height: 30 } as DOMRect)
  }
})

afterAll(() => {
  Element.prototype.getBoundingClientRect = realRect
})

beforeEach(() => {
  document.body.innerHTML = `
    <div data-testid="view-container-synteny">
      <div data-testid="linear-genome-view-row0">
        <div data-testid="tracksContainer" data-top="100">
          <div data-testid="rubberband_controls" data-top="90"></div>
        </div>
      </div>
      <div data-testid="linear-genome-view-row1">
        <div data-testid="rubberband_controls" data-top="300"></div>
      </div>
    </div>`
  const row = (id: string) => ({
    id,
    assemblyNames: ['hg38'],
    getHighlightCoords: ({ start, end }: { start: number; end: number }) => ({
      left: start / 10,
      width: (end - start) / 10,
    }),
  })
  ;(window as unknown as { JBrowseSession: unknown }).JBrowseSession = {
    views: [{ id: 'synteny', views: [row('row0'), row('row1')] }],
  }
})

function target(anchor: AnnotationAnchor & { region?: object }) {
  const { unresolved, targets } = drawAnnotationOverlay(
    [{ type: 'circle', anchor }],
    ANNOTATION_OVERLAY_ID,
    false,
  )
  return { unresolved, rect: targets[0]?.rect }
}

const region = { refName: 'chr1', start: 1000, end: 3000 }

test('a loc on a collapsed row lands on its ruler', () => {
  const { unresolved, rect } = target({
    view: [0, 1],
    loc: 'chr1:1001-3000',
    region,
  })
  expect(unresolved).toEqual([])
  expect(rect).toEqual({ left: 120, top: 300, width: 200, height: 30 })
})

test('a row with tracks still anchors on its tracks area, not its ruler', () => {
  expect(
    target({ view: [0, 0], loc: 'chr1:1001-3000', region }).rect?.top,
  ).toBe(100)
})
