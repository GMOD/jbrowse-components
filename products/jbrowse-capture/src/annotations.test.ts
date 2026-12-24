/**
 * @jest-environment <rootDir>/config/jest/jsdom.cjs
 */
import { ANNOTATION_OVERLAY_ID } from './annotationOverlay.ts'
import {
  clearAnnotations,
  drawAnnotations,
  resolveAnchor,
} from './annotations.ts'
import { CALLOUT_FONT_FAMILY } from './calloutFont.ts'

import type { Page } from 'puppeteer'

// evaluate and evaluateHandle run against jsdom's own document, so the
// node-side anchor resolution and the in-page overlay both execute for real
const fakePage = () =>
  ({
    evaluate: (fn: (...a: unknown[]) => unknown, ...args: unknown[]) =>
      Promise.resolve(fn(...args)),
    evaluateHandle: (fn: (...a: unknown[]) => unknown, ...args: unknown[]) => {
      const value = fn(...args)
      return Promise.resolve({
        evaluate: (inner: (...a: unknown[]) => unknown, ...rest: unknown[]) =>
          Promise.resolve(inner(value, ...rest)),
        dispose: () => Promise.resolve(),
      })
    },
  }) as unknown as Page

function element(parent: HTMLElement, testid: string, rect: object) {
  const el = document.createElement(
    testid.includes('canvas') ? 'canvas' : 'div',
  )
  el.dataset.testid = testid
  el.getBoundingClientRect = () => rect as DOMRect
  parent.append(el)
  return el
}

const boxes = () =>
  [...document.querySelectorAll(`#${ANNOTATION_OVERLAY_ID} rect`)].map(r =>
    ['x', 'y', 'width', 'height'].map(k => Number(r.getAttribute(k))),
  )

const pageFonts = new Set<{ family: string }>()

// jsdom has no font loading
class FakeFontFace {
  constructor(readonly family: string) {}
  load() {
    return Promise.resolve(this)
  }
}

beforeAll(() => {
  ;(globalThis as { CSS?: unknown }).CSS ??= { escape: (s: string) => s }
  Object.assign(globalThis, { FontFace: FakeFontFace })
  Object.defineProperty(document, 'fonts', { value: pageFonts })
})

beforeEach(() => {
  document.body.replaceChildren()
  ;(window as unknown as { JBrowseSession: unknown }).JBrowseSession = {
    views: [],
  }
})

test('a selector anchor boxes its element, and a second draw replaces the first', async () => {
  element(document.body, 'button', {
    left: 100,
    top: 50,
    width: 40,
    height: 20,
  })
  const page = fakePage()
  const box = { type: 'box' as const, pad: 0, strokeWidth: 0 }
  await drawAnnotations(page, [
    { ...box, anchor: { selector: '[data-testid="button"]' } },
  ])
  await drawAnnotations(page, [
    { ...box, anchor: { selector: '[data-testid="button"]' } },
  ])
  expect(document.querySelectorAll(`#${ANNOTATION_OVERLAY_ID}`)).toHaveLength(1)
  expect(boxes()).toEqual([[100, 50, 40, 20]])
  await clearAnnotations(page)
  expect(document.getElementById(ANNOTATION_OVERLAY_ID)).toBeNull()
})

test('an anchor that finds nothing fails the capture by name', async () => {
  await expect(
    drawAnnotations(fakePage(), [
      { type: 'box', anchor: { selector: '[data-testid="gone"]' } },
    ]),
  ).rejects.toThrow(/resolved to nothing.*gone/)
})

test('a graph node anchor is resolved out here, against the view layout', async () => {
  element(
    element(document.body, 'view-container-g', {}),
    'graph-genome-canvas',
    { left: 10, top: 50, width: 800, height: 300 },
  )
  ;(window as unknown as { JBrowseSession: unknown }).JBrowseSession = {
    views: [
      {
        id: 'g',
        nodePositions: {
          's1+': [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
          ],
        },
        scale: 2,
        translateX: 5,
        translateY: 7,
      },
    ],
  }
  await drawAnnotations(fakePage(), [
    {
      type: 'box',
      anchor: { graphNode: 's1' },
      pad: 0,
      strokeWidth: 0,
    },
  ])
  expect(boxes()).toEqual([[15, 57, 200, 0]])
})

// the tail end used to resolve as a point, so the union cut its node in half
test('a box from one graph node to another wraps both whole nodes', async () => {
  element(
    element(document.body, 'view-container-g', {}),
    'graph-genome-canvas',
    { left: 10, top: 50, width: 800, height: 300 },
  )
  ;(window as unknown as { JBrowseSession: unknown }).JBrowseSession = {
    views: [
      {
        id: 'g',
        nodePositions: {
          's1+': [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 100, y: 10 },
          ],
          's2+': [
            { x: 200, y: 20 },
            { x: 300, y: 20 },
          ],
        },
      },
    ],
  }
  await drawAnnotations(fakePage(), [
    {
      type: 'box',
      anchor: { graphNode: 's2' },
      fromAnchor: { graphNode: 's1' },
      pad: 0,
      strokeWidth: 0,
    },
  ])
  expect(boxes()).toEqual([[10, 50, 300, 20]])
})

// a ring asked for a point on the node, so it drew at its pad's radius; it
// centres on the node and reaches its farthest end
test('a ring wraps its graph node, a badge stays a small disc on it', async () => {
  element(
    element(document.body, 'view-container-g', {}),
    'graph-genome-canvas',
    { left: 10, top: 50, width: 800, height: 300 },
  )
  ;(window as unknown as { JBrowseSession: unknown }).JBrowseSession = {
    views: [
      {
        id: 'g',
        nodePositions: {
          's1+': [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 100, y: 10 },
          ],
        },
      },
    ],
  }
  const anchor = { graphNode: 's1' }
  await drawAnnotations(fakePage(), [
    { type: 'circle', anchor },
    { type: 'circle', anchor, radius: 30 },
    { type: 'circle', anchor, text: '1' },
  ])
  const circles = [
    ...document.querySelectorAll(`#${ANNOTATION_OVERLAY_ID} circle`),
  ].map(c => ['cx', 'cy', 'r'].map(k => Number(c.getAttribute(k))))
  expect(circles).toEqual([
    [65, 50, 61],
    [65, 50, 30],
    [65, 50, 16],
  ])
})

test('a box on one base of a dotplot axis wraps that base', async () => {
  element(
    element(document.body, 'view-container-d', {}),
    'dotplot_webgl_canvas',
    { left: 10, top: 20, width: 800, height: 400 },
  )
  const axis = {
    offsetPx: 0,
    displayedRegions: [{ refName: 'chr4', start: 0, end: 400 }],
    bpToPx: ({ coord }: { coord: number }) => coord * 2,
  }
  ;(window as unknown as { JBrowseSession: unknown }).JBrowseSession = {
    views: [{ id: 'd', hview: axis, vview: axis }],
  }
  await drawAnnotations(fakePage(), [
    { type: 'box', anchor: { hLoc: 'chr4:100' }, pad: 0, strokeWidth: 0 },
  ])
  expect(boxes()).toEqual([[208, 20, 2, 400]])
})

test('a click on a malformed anchor fails as a callout on it would', async () => {
  await expect(resolveAnchor(fakePage(), { loc: 'chr1:a-b' })).rejects.toThrow(
    'is not <refName>:<start>',
  )
  await expect(resolveAnchor(fakePage(), { row: 'Gaur' })).rejects.toThrow(
    'needs the trackId',
  )
})

test("fracY collapses any anchor's rect to a line, before its nudge", async () => {
  element(document.body, 'button', {
    left: 100,
    top: 50,
    width: 40,
    height: 20,
  })
  expect(
    await resolveAnchor(fakePage(), {
      selector: '[data-testid="button"]',
      fracY: 0.25,
      dy: 1,
    }),
  ).toEqual({
    x: 120,
    y: 56,
    rect: { left: 100, top: 56, width: 40, height: 0 },
  })
})

test('the callout font is loaded once however often callouts are drawn', async () => {
  element(document.body, 'button', { left: 9, top: 9, width: 40, height: 20 })
  const annotations = [
    { type: 'box' as const, anchor: { selector: '[data-testid="button"]' } },
  ]
  pageFonts.clear()
  await drawAnnotations(fakePage(), annotations)
  await drawAnnotations(fakePage(), annotations)
  expect([...pageFonts].map(font => font.family)).toEqual([CALLOUT_FONT_FAMILY])
})
