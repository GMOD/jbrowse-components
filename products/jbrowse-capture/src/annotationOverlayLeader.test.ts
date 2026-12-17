/**
 * @jest-environment <rootDir>/config/jest/jsdom.cjs
 */
import {
  ANNOTATION_OVERLAY_ID,
  drawAnnotationOverlay,
} from './annotationOverlay.ts'

import type { PayloadAnnotation } from './annotationOverlay.ts'

// A label and the arrow back to what it names are one annotation, because the
// two cannot be kept together by hand: the tail belongs at the pill's edge and
// the pill's width is only known once its text is measured in the page. Written
// as a pair of offsets, the same spacing left a short label floating clear of
// its arrow and a long one swallowing the tail — which is what "the arrows are
// no longer next to the text boxes" was, on two committed figures.
//
// So the property under test is length-independence: whatever the label says,
// the tail sits a fixed gap off the pill and the head a fixed gap off the
// target. jsdom measures nothing, so both measurements are stubbed to what a
// browser reports for the same shapes — a monospace-ish text bbox, and rects
// read back off the attributes the overlay just wrote.
const realRect = Element.prototype.getBoundingClientRect
const CHAR_WIDTH = 12
const FONT_SIZE = 20

beforeAll(() => {
  ;(SVGElement.prototype as unknown as { getBBox: () => DOMRect }).getBBox =
    function getBBox(this: SVGElement) {
      const n = (a: string) => Number(this.getAttribute(a) ?? 0)
      const width = this.textContent.length * CHAR_WIDTH
      // a text element's box hangs above its baseline
      return {
        x: n('x'),
        y: n('y') - FONT_SIZE,
        width,
        height: FONT_SIZE,
      } as DOMRect
    }
  Element.prototype.getBoundingClientRect = function getBoundingClientRect() {
    return { left: 0, top: 0, width: 1024, height: 768 } as DOMRect
  }
})

afterAll(() => {
  Element.prototype.getBoundingClientRect = realRect
})

// The one anchor kind that arrives pre-resolved, so the target is a number this
// test chose rather than a layout jsdom cannot do.
function callout(text: string, dx: number, dy = 0): PayloadAnnotation {
  return {
    type: 'text',
    text,
    fontSize: FONT_SIZE,
    leader: true,
    anchor: {
      graphNode: 'peak',
      rect: { left: 500, top: 100, width: 0, height: 0 },
    },
    dx,
    dy,
  }
}

function draw(items: PayloadAnnotation[]) {
  document.body.replaceChildren()
  const { unresolved } = drawAnnotationOverlay(items, ANNOTATION_OVERLAY_ID)
  const num = (el: Element, a: string) => Number(el.getAttribute(a))
  const pill = document.querySelector('rect')
  const line = document.querySelector('line')
  return {
    unresolved,
    pill: pill && {
      left: num(pill, 'x'),
      right: num(pill, 'x') + num(pill, 'width'),
      top: num(pill, 'y'),
      bottom: num(pill, 'y') + num(pill, 'height'),
    },
    // x2 is pulled back to the arrowhead's base; the tip is the head's true
    // target, which is what a reader sees the arrow point at
    line: line && {
      tailX: num(line, 'x1'),
      y: num(line, 'y1'),
      tipX:
        num(line, 'x2') +
        Math.sign(num(line, 'x2') - num(line, 'x1')) *
          8 *
          num(line, 'stroke-width'),
    },
  }
}

test('the pill hangs dx off the target and the arrow spans the gap', () => {
  const { unresolved, pill, line } = draw([callout('IGF1', 150)])
  expect(unresolved).toEqual([])
  // dx places the pill's FACING edge, so the gap is 150 whatever it says
  expect(pill!.left).toBe(650)
  // and the label is centred on what it names rather than sat on its baseline
  expect((pill!.top + pill!.bottom) / 2).toBe(100)
  // 8px clear of the pill's border, so the tail's halo leaves it whole
  expect(line!.tailX).toBe(642)
  expect(line!.tipX).toBe(514)
  expect(line!.y).toBe(100)
})

// The regression itself: three callouts on one lane whose labels are different
// lengths used to be three different gaps, one of them negative.
test('a longer label keeps the same gap at both ends', () => {
  const short = draw([callout('LCT', 150)])
  const long = draw([callout('IGF2BP2 and then some', 150)])
  expect(long.pill!.left).toBe(short.pill!.left)
  expect(long.pill!.right).toBeGreaterThan(short.pill!.right)
  expect(long.line).toEqual(short.line)
})

test('a negative dx hangs the pill on the other side, tail on its right edge', () => {
  const { pill, line } = draw([callout('IGF2BP2', -150)])
  expect(pill!.right).toBe(350)
  expect(line!.tailX).toBe(358)
  expect(line!.tipX).toBe(486)
})

// A leader whose pill covers its target draws no arrow, and a pill with an arrow
// missing is exactly the failure a committed PNG reports and nothing else does.
test('a label sitting on what it names is a reported miss', () => {
  const { unresolved, line } = draw([callout('IGF1', 10)])
  expect(line).toBeNull()
  expect(unresolved).toHaveLength(1)
  expect(unresolved[0]).toMatch(/raise dx or dy/)
})

// The line ends at the head's base, a head's length short of the target, so a
// run shorter than the head ended behind its own tail and the head turned round.
// Below 34px from pill to target at the default stroke even a half head has no
// room.
test('a label too near what it names for the head is a reported miss', () => {
  const { unresolved, line } = draw([callout('IGF1', 30)])
  expect(line).toBeNull()
  expect(unresolved).toHaveLength(1)
  expect(unresolved[0]).toMatch(/too near what it names.*needs 34px/)
})

const headScaleOf = (line: Element) =>
  Number(
    document
      .querySelector(`${line.getAttribute('marker-end')!.slice(4, -1)} path`)!
      .getAttribute('d')!
      .split(' ')[1]!
      .slice(1)
      .split(',')[0],
  ) / 8

// A pill stacked 45px over a row was a miss: the full 32px head and both gaps
// take 54px. A short leader closes its head gap and shrinks its head instead.
test('a short stacked leader draws, its head shrunk to the room it has', () => {
  const { unresolved, pill } = draw([callout('IGF1', 0, -45)])
  expect(unresolved).toEqual([])
  expect(pill!.bottom).toBe(55)
  const line = document.querySelector('line')!
  const num = (a: string) => Number(line.getAttribute(a))
  expect(num('x1')).toBe(500)
  expect(num('x2')).toBe(500)
  // 8px below the pill, and the tip 6px short of the target
  expect(num('y1')).toBe(63)
  const scale = headScaleOf(line)
  expect(scale).toBeGreaterThanOrEqual(0.5)
  expect(scale).toBeLessThan(1)
  expect(num('y2') + 8 * 4 * scale).toBeCloseTo(94)
})

test('a leader with room keeps its full head and its gaps', () => {
  draw([callout('IGF1', 0, -60)])
  const line = document.querySelector('line')!
  expect(headScaleOf(line)).toBe(1)
  expect(Number(line.getAttribute('y2')) + 32).toBe(86)
})

test('a thin leader whose pill reaches past what it names is a reported miss', () => {
  const { unresolved, line } = draw([{ ...callout('IGF1', 5), strokeWidth: 1 }])
  expect(line).toBeNull()
  expect(unresolved).toHaveLength(1)
  expect(unresolved[0]).toMatch(/too near what it names/)
})

test('an arrow whose ends are closer than its head is long is a reported miss', () => {
  document.body.replaceChildren()
  const { unresolved } = drawAnnotationOverlay(
    [{ type: 'arrow', from: { x: 100, y: 100 }, to: { x: 120, y: 100 } }],
    ANNOTATION_OVERLAY_ID,
  )
  expect(document.querySelector('line')).toBeNull()
  expect(unresolved).toHaveLength(1)
  expect(unresolved[0]).toMatch(/32px head apart.*move the tail/)
})

test('a dx of 0 stacks the pill centred above or below, dy off its facing edge', () => {
  const below = draw([callout('IGF1', 0, 60)])
  expect(below.unresolved).toEqual([])
  expect((below.pill!.left + below.pill!.right) / 2).toBe(500)
  expect(below.pill!.top).toBe(160)
  const above = draw([callout('IGF1', 0, -60)])
  expect((above.pill!.left + above.pill!.right) / 2).toBe(500)
  expect(above.pill!.bottom).toBe(40)
  const arrow = document.querySelector('line')!
  expect(Number(arrow.getAttribute('x1'))).toBe(500)
  expect(Number(arrow.getAttribute('x2'))).toBe(500)
  expect(Number(arrow.getAttribute('y2'))).toBeGreaterThan(
    Number(arrow.getAttribute('y1')),
  )
})

test('an omitted dx stacks the pill as a dx of 0 does', () => {
  const { dx: _, ...omitted } = callout('IGF1', 0, 60)
  expect(draw([omitted]).pill).toEqual(draw([callout('IGF1', 0, 60)]).pill)
})

test('a leader with nothing to point at is a reported miss', () => {
  document.body.replaceChildren()
  const { unresolved } = drawAnnotationOverlay(
    [{ type: 'text', text: 'IGF1', leader: true, x: 100, y: 100 }],
    ANNOTATION_OVERLAY_ID,
  )
  expect(unresolved).toHaveLength(1)
  expect(unresolved[0]).toMatch(/needs an anchor/)
})

// A pill's fill and label color are locked to white-on-black unless a figure
// asks otherwise. It asks when the SAME fact is called out in two figures and
// the shared color is what says they are the same fact — the chr3/chr13
// breakends of sv_cgiab/translocation_breakpoint_split and
// sv_cgiab/synteny_view. Defaults are pinned alongside, because every other
// callout in the corpus depends on them.
test('a pill takes background and textColor, defaulting to white on black', () => {
  document.body.replaceChildren()
  drawAnnotationOverlay(
    [
      callout('plain', -40),
      {
        ...callout('paired', -40),
        background: '#dceaf6',
        textColor: '#10344f',
      },
    ],
    ANNOTATION_OVERLAY_ID,
  )
  const rects = [...document.querySelectorAll('rect')]
  const texts = [...document.querySelectorAll('text')]
  expect(rects.map(r => r.getAttribute('fill'))).toEqual(['#fff', '#dceaf6'])
  expect(texts.map(t => t.getAttribute('fill'))).toEqual(['#000', '#10344f'])
})
