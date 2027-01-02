import { clickMenuItem } from '@jbrowse/display-test-utils'
import { autorun } from 'mobx'

import { recordsBandSurface } from './components/RecordsBandOverlay.tsx'
import { KIT, recordsDisplayAt } from './recordsBand.fixture.ts'

import type { LinearVariantDisplayModel } from './model.ts'

function bandItem(display: LinearVariantDisplayModel, id: string) {
  return display.recordsLaidOutDataMap
    .get(0)!
    .flatbushItems.find(i => i.featureId === id)!
}

function rightClick(display: LinearVariantDisplayModel, id: string) {
  const item = bandItem(display, id)
  const { bpPerPx, offsetPx } = display.view
  const surface = recordsBandSurface(display)
  const hit = surface.getHit(
    (item.startBp + item.endBp) / 2 / bpPerPx - offsetPx,
    (item.topPx + item.bottomPx) / 2,
  )!
  display.openContextMenu({
    feature: surface.enrich(hit)!,
    clientX: 0,
    clientY: 0,
  })
  return display.contextMenuItems()
}

function sitesOnly() {
  const { display } = recordsDisplayAt(KIT, 51, {}, false)
  const region = display.view.displayedRegions[0]!
  display.setLoadedRegion(0, { ...region, start: 0, end: 100_000 }, undefined)
  return display
}

// A search hit names a record by its span and name, as the text index
// records it; the band boxes the record it resolves to, over its glyph and
// its labels, the box a hover lights.
test('a search hit boxes the record on the band', () => {
  const display = sitesOnly()
  const item = bandItem(display, '>7496>7497')
  display.setSearchHighlight({
    refName: 'ctgA',
    start: item.startBp,
    end: item.endBp,
    name: '>7496>7497',
  })
  expect([...display.highlightedFeatureIdSet]).toEqual(['>7496>7497'])
  const surface = recordsBandSurface(display)
  surface.onHover?.(
    surface.getHit(
      (item.startBp + item.endBp) / 2 / display.view.bpPerPx -
        display.view.offsetPx,
      (item.topPx + item.bottomPx) / 2,
    ),
  )
  expect(display.pinnedInk).toEqual(display.hoverInk)
  expect(display.pinnedInk).toMatchObject([{ top: item.topPx }])
  expect(display.pinnedInk[0]!.width).toBeGreaterThan(60)
  display.clearFeatureHighlights()
  expect(display.pinnedInk).toEqual([])
})

test("a record's Highlight row boxes it, and the same row takes it off", () => {
  const display = sitesOnly()
  clickMenuItem(rightClick(display, '>7494>7499'), 'Highlight variant')
  expect([...display.highlightedFeatureIdSet]).toEqual(['>7494>7499'])
  expect(display.featureHighlights[0]?.featureId).toBe('>7494>7499')
  clickMenuItem(rightClick(display, '>7494>7499'), 'Remove highlight')
  expect(display.featureHighlights.length).toBe(0)
})

test('a record the band does not draw offers no Highlight row', () => {
  const { display } = recordsDisplayAt(KIT, 51)
  const highlightRows = () => {
    display.openContextMenu({
      feature: display.featureById('>7494>7499')!,
      displayedRegionIndex: 0,
      clientX: 0,
      clientY: 0,
    })
    return display
      .contextMenuItems()
      .filter(i => 'label' in i && i.label === 'Highlight variant')
  }
  const region = display.view.displayedRegions[0]!
  display.setLoadedRegion(0, { ...region, start: 0, end: 100_000 }, undefined)
  expect(highlightRows()).toHaveLength(1)
  display.setShowRecords(false)
  expect(highlightRows()).toHaveLength(0)
})

test('the track menu clears every highlight at once', () => {
  const display = sitesOnly()
  clickMenuItem(rightClick(display, '>7494>7499'), 'Highlight variant')
  clickMenuItem(rightClick(display, '>7496>7497'), 'Highlight variant')
  clickMenuItem(display.trackMenuItems(), 'Clear 2 highlights')
  expect(display.featureHighlights.length).toBe(0)
  expect(
    display
      .trackMenuItems()
      .some(i => 'label' in i && String(i.label).startsWith('Clear')),
  ).toBe(false)
})

// ChromeHighlight reads both on every display; with nothing selected or
// highlighted, a pan must neither rerun them nor build the band's indexes.
test('an empty selection and highlight list read nothing a pan moves', () => {
  const display = sitesOnly()
  let runs = 0
  const dispose = autorun(() => {
    void display.selectionInk
    void display.pinnedInk
    runs++
  })
  display.view.horizontalScroll(50)
  display.view.horizontalScroll(50)
  expect(runs).toBe(1)
  dispose()
})
