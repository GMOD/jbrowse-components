/**
 * @jest-environment <rootDir>/config/jest/jsdom.cjs
 */
/// <reference types="jest" />
import {
  ANNOTATION_OVERLAY_ID,
  drawAnnotationOverlay,
  locateViewInPage,
} from './annotationOverlay.ts'
import { assertValidAnnotations } from './annotationSpec.ts'
import { laneRectInPage } from './laneAnchor.ts'

const TRACK = { left: 10, top: 100, width: 800, height: 400 }

const lane = (assemblyName: string, label: string, glyphTop: number) => ({
  assemblyName,
  label,
  glyphTop,
})

function setSession(overrides: Record<string, unknown> = {}) {
  const display = {
    laneStack: {
      glyphHeight: 20,
      lanes: [
        lane('hg38', 'Human', 30),
        lane('gorGor', 'Gorilla', 130),
        lane('panTro', 'Chimp', 230),
        lane('panTro2', 'Chimp', 330),
      ],
    },
    scrollTop: 0,
    height: 400,
    // `gorilla` is an alias of gorGor
    laneKey: (lane: string) => (lane === 'gorilla' ? 'gorGor' : lane),
    ...overrides,
  }
  const el = document.createElement('div')
  el.dataset.testid = 'trackRenderingContainer-lgv-lanes'
  el.getBoundingClientRect = () => TRACK as DOMRect
  document.body.append(el)
  ;(window as unknown as { JBrowseSession: unknown }).JBrowseSession = {
    views: [
      {
        id: 'lgv',
        assemblyNames: ['hg38'],
        getHighlightCoords: ({
          start,
          end,
        }: {
          start: number
          end: number
        }) => ({ left: start / 10, width: Math.max(3, (end - start) / 10) }),
        tracks: [
          {
            configuration: { trackId: 'lanes' },
            displays: [{ laneStack: 'not lanes' }, display],
          },
        ],
      },
    ],
  }
}

const rect = (name: string, region?: { start: number; end: number }) =>
  laneRectInPage(
    locateViewInPage([0], 'lanes'),
    name,
    region && { refName: 'chr1', ...region },
  )

beforeAll(() => {
  ;(globalThis as { CSS?: unknown }).CSS ??= { escape: (s: string) => s }
})

beforeEach(() => {
  document.body.replaceChildren()
})

test('a lane is the strip its genes take, across the track', () => {
  setSession()
  expect(rect('gorGor')).toEqual({ left: 10, top: 230, width: 800, height: 20 })
})

test('a lane answers to the label its header shows', () => {
  setSession()
  expect(rect('Gorilla')).toEqual(rect('gorGor'))
})

test("a loc is the view's column, on the lane's strip", () => {
  setSession()
  expect(rect('Gorilla', { start: 1000, end: 3000 })).toEqual({
    left: 10 + 100,
    top: 230,
    width: 200,
    height: 20,
  })
  expect(rect('Gorilla', { start: 1000, end: 1000 })?.width).toBe(0)
})

test("a lane answers to an alias through the display's own lane key", () => {
  setSession()
  expect(rect('gorilla')).toEqual(rect('gorGor'))
  setSession({ laneKey: undefined })
  expect(rect('gorilla')).toBeUndefined()
})

test('the stack scrolls under the track, and a lane scrolled away misses', () => {
  setSession({ scrollTop: 140 })
  expect(rect('Gorilla')).toEqual({
    left: 10,
    top: 100,
    width: 800,
    height: 10,
  })
  expect(rect('Human')).toBeUndefined()
})

test('a label two lanes share misses rather than picking one', () => {
  setSession()
  expect(rect('Chimp')).toBeUndefined()
  expect(rect('panTro2')).toEqual({
    left: 10,
    top: 430,
    width: 800,
    height: 20,
  })
})

test('a track with no lane display misses', () => {
  setSession()
  expect(
    laneRectInPage(locateViewInPage([0], 'genes'), 'Gorilla', undefined),
  ).toBeUndefined()
})

test('a lane anchor names the track that drew it', () => {
  expect(() => {
    assertValidAnnotations([{ type: 'circle', anchor: { lane: 'Gorilla' } }])
  }).toThrow(/a lane anchor needs the trackId/)
  expect(() => {
    assertValidAnnotations([
      { type: 'circle', anchor: { trackId: 'lanes', lane: 'Gorilla' } },
    ])
  }).not.toThrow()
})

// The desktop harness resolves no lane anchor; one arriving without its rect
// must miss rather than read as a model anchor and box the whole track.
test('a lane anchor the caller could not resolve is a miss in the overlay', () => {
  setSession()
  const { unresolved } = drawAnnotationOverlay(
    [{ type: 'circle', anchor: { trackId: 'lanes', lane: 'Gorilla' } }],
    ANNOTATION_OVERLAY_ID,
    false,
  )
  expect(unresolved).toHaveLength(1)
})
