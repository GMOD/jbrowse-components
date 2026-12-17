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
import { domainRectInPage } from './domainAnchor.ts'

const CANVAS = { left: 100, top: 50, width: 400, height: 60 }

const band = (name: string, startCol: number, endCol: number) => ({
  annotation: { name },
  startCol,
  endCol,
})

// three 20px rows of 2px columns; the canvas shows 200 columns and 3 rows
function setSession(overrides: Record<string, unknown> = {}) {
  const container = document.createElement('div')
  container.dataset.testid = 'view-container-msa'
  const canvas = document.createElement('div')
  canvas.dataset.testid = 'msa_canvas'
  canvas.getBoundingClientRect = () => CANVAS as DOMRect
  container.append(canvas)
  document.body.append(container)
  ;(window as unknown as { JBrowseSession: unknown }).JBrowseSession = {
    views: [
      { id: 'lgv' },
      {
        id: 'msa',
        colWidth: 2,
        rowHeight: 20,
        scrollX: 0,
        scrollY: 0,
        leaves: ['pig', 'horse', 'human'].map(name => ({ data: { name } })),
        actuallyShowDomains: true,
        markedBands: new Map([
          ['human', [band('NACHT', 30, 90), band('Pyrin', 0, 20)]],
          ['horse', [band('NACHT', 40, 90), band('NACHT', 100, 110)]],
        ]),
        ...overrides,
      },
    ],
  }
}

const rect = (name: string, viewPath: number[] = []) =>
  domainRectInPage(locateViewInPage(viewPath), name)

beforeAll(() => {
  ;(globalThis as { CSS?: unknown }).CSS ??= { escape: (s: string) => s }
})

beforeEach(() => {
  document.body.replaceChildren()
})

test('a domain is its block in the topmost row that has one', () => {
  setSession()
  const horse = { left: 180, top: 70, width: 100, height: 20 }
  expect(rect('NACHT')).toEqual(horse)
  expect(rect('NACHT', [1])).toEqual(horse)
  expect(rect('Pyrin')).toEqual({ left: 100, top: 90, width: 40, height: 20 })
})

test('a row scrolled out of sight gives way to the next one', () => {
  setSession({ scrollY: -40 })
  expect(rect('NACHT')).toEqual({ left: 160, top: 50, width: 120, height: 20 })
})

test('a block is cut to the columns in sight', () => {
  setSession({ scrollX: -100 })
  expect(rect('NACHT')).toEqual({ left: 100, top: 70, width: 80, height: 20 })
})

test('a domain no row has in sight, or a view that is no alignment, is a miss', () => {
  setSession({ scrollX: -100 })
  expect(rect('Pyrin')).toBeUndefined()
  expect(rect('CARD')).toBeUndefined()
  expect(rect('NACHT', [0])).toBeUndefined()
})

test('a view with its domains switched off draws none to point at', () => {
  setSession({ actuallyShowDomains: false })
  expect(rect('NACHT')).toBeUndefined()
})

test('an unresolved domain anchor is reported, not drawn elsewhere', () => {
  setSession()
  const anchor = { view: 1, domain: 'CARD' }
  expect(() => {
    assertValidAnnotations([{ type: 'box', anchor }])
  }).not.toThrow()
  expect(
    drawAnnotationOverlay([{ type: 'box', anchor }], ANNOTATION_OVERLAY_ID)
      .unresolved,
  ).toEqual([expect.stringContaining('CARD')])
})
