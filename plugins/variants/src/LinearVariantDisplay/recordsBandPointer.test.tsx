import { getSession } from '@jbrowse/core/util'
import { ringStripCanvas } from '@jbrowse/render-core/OverlayCanvas'
import { act, fireEvent, render, screen } from '@testing-library/react'

import RecordsBandOverlay, {
  recordsBandSurface,
} from './components/RecordsBandOverlay.tsx'
import VariantTooltip from './components/VariantTooltip.tsx'
import { getTooltipRows } from './components/getTooltipRows.ts'
import { KIT, recordsDisplayAt } from './recordsBand.fixture.ts'

import type { LinearVariantDisplayModel } from './model.ts'

// The band's records answer the pointer as LinearBasicDisplay's features do.

function recordPoint(display: LinearVariantDisplayModel, id: string) {
  const item = display.recordsLaidOutDataMap
    .get(0)!
    .flatbushItems.find(i => i.featureId === id)!
  const { bpPerPx, offsetPx } = display.view
  return {
    clientX: (item.startBp + item.endBp) / 2 / bpPerPx - offsetPx,
    clientY: (item.topPx + item.bottomPx) / 2,
  }
}

function hoverRecord(display: LinearVariantDisplayModel, id: string) {
  const { clientX, clientY } = recordPoint(display, id)
  const surface = recordsBandSurface(display)
  return surface.getHit(clientX, clientY)!
}

test('a right-clicked record stays lit while its menu is open', () => {
  const { display } = recordsDisplayAt(KIT, 51)
  render(<RecordsBandOverlay model={display} />)
  fireEvent.contextMenu(
    screen.getByTestId('records_band'),
    recordPoint(display, '>7495>7496'),
  )
  expect(display.contextMenuInfo?.bandRecordId).toBe('>7495>7496')
  expect(display.hoveredRecord).toBeUndefined()
  expect(display.hoverInk).toEqual(display.recordsInk(['>7495>7496']))
  expect(display.hoverInk.length).toBe(1)
  expect(display.highlightStyle).toBe('shade')
  display.closeContextMenu()
  expect(display.hoverInk).toEqual([])
  expect(display.highlightStyle).toBe('box')
})

test('the selected record is boxed, and a click on nothing clears it', () => {
  const { display } = recordsDisplayAt(KIT, 51)
  render(<RecordsBandOverlay model={display} />)
  getSession(display).setSelection(
    display.featureById('>7494>7499')!,
    display.parentTrack.configuration.trackId,
  )
  expect(display.selectionInk).toEqual(display.recordsInk(['>7494>7499']))
  expect(display.selectionInk.length).toBe(1)

  const empty = { clientX: 5, clientY: 5 }
  expect(
    recordsBandSurface(display).getHit(empty.clientX, empty.clientY),
  ).toBeUndefined()
  fireEvent.click(screen.getByTestId('records_band'), empty)
  expect(getSession(display).selection).toBeUndefined()
  expect(display.selectionInk).toEqual([])
})

// with no rows the band draws a record's ID and description as its labels,
// and its 20.6Kbp span is said nowhere else
test("a record's tooltip leaves out what its labels say", () => {
  const { display } = recordsDisplayAt(KIT, 51, {}, false)
  const surface = recordsBandSurface(display)
  const hit = hoverRecord(display, '>7494>7499')
  expect(display.recordsDrawnLabelTexts('>7494>7499')).toEqual(
    new Set([hit.fields.featureName, hit.fields.description]),
  )
  expect(getTooltipRows(surface.getTooltip(hit)).map(r => r.key)).toEqual([
    'length',
  ])
})

test('a label scrolled off the band stays in the tooltip', () => {
  const { display } = recordsDisplayAt(
    KIT,
    51,
    { mark: { height: 200 } },
    false,
    { heightMode: 'fixed', height: 60 },
  )
  const id = '>7494>7499'
  const item = display.recordsLaidOutDataMap
    .get(0)!
    .flatbushItems.find(i => i.featureId === id)!
  display.setScrollTop(item.topPx)
  expect(display.recordsDrawnLabelTexts(id)).toEqual(new Set())
  display.setScrollTop(item.bottomPx - 20)
  expect(display.recordsDrawnLabelTexts(id).size).toBe(2)
})

test('over rows the one label line leaves the tooltip whole', () => {
  const { display } = recordsDisplayAt(KIT, 51)
  const surface = recordsBandSurface(display)
  const hit = hoverRecord(display, '>7495>7496')
  expect(surface.getTooltip(hit)).toEqual(hit.fields)
})

test('a tooltip with nothing left draws no box', () => {
  const { container } = render(
    <VariantTooltip
      source={{ name: '', featureName: '', description: '' }}
      x={0}
      y={0}
    />,
  )
  expect(container.innerHTML).toBe('')
})

// A circular view's ring samples the band's canvas and resamples on
// `paintCount`, which the rows' backend never bumps for a band relayout.
test('a band repaint counts as a paint, so a ring takes it', () => {
  const { display } = recordsDisplayAt(KIT, 51)
  render(<RecordsBandOverlay model={display} />)
  const painted = display.paintCount
  expect(painted).toBeGreaterThan(0)
  act(() => {
    display.setRecordsCollapsed(true)
  })
  expect(display.paintCount).toBeGreaterThan(painted)
  expect(display.canvasDrawn).toBe(false)
})

// The ring samples the canvas the display marks, whatever canvas comes first
// in its strip: here a 0px one standing for the rows' backend.
test('a ring samples the band, wherever it sits in the strip', () => {
  const { display } = recordsDisplayAt(KIT, 51)
  const { container } = render(
    <div>
      <canvas data-testid="rows_canvas" />
      <RecordsBandOverlay model={display} />
    </div>,
  )
  expect(ringStripCanvas(container)).toBe(
    screen.getByTestId('records_band_box').querySelector('canvas'),
  )
})

test('a click or right-click a ring sends to the band canvas reaches the record', () => {
  const { display } = recordsDisplayAt(KIT, 51)
  const { container } = render(<RecordsBandOverlay model={display} />)
  const canvas = ringStripCanvas(container)!
  fireEvent.contextMenu(canvas, recordPoint(display, '>7495>7496'))
  expect(display.contextMenuInfo?.bandRecordId).toBe('>7495>7496')

  getSession(display).setSelection(
    display.featureById('>7494>7499')!,
    display.parentTrack.configuration.trackId,
  )
  fireEvent.click(canvas, { clientX: 5, clientY: 5 })
  expect(getSession(display).selection).toBeUndefined()
})
