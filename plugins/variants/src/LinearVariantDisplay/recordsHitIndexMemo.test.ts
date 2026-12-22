import { autorun } from 'mobx'

import {
  KIT,
  recordsCellData,
  recordsDisplayAt,
} from './recordsBand.fixture.ts'

function settledBand() {
  const { display } = recordsDisplayAt(KIT, 51)
  display.setRecordsHeight(display.recordsStackHeight + 40)
  const first = display.recordsFlatbushIndexes.get(0)
  expect(first).toBeDefined()
  return { display, first }
}

// Over rows the band's stack is cut to its height afresh on every change,
// which hands back each region that lost no record as the object it was.
test('a band resize that hides no record rebuilds no hit index', () => {
  const { display, first } = settledBand()
  const before = display.recordsLaidOutDataMap
  display.setRecordsHeight(display.recordsStackHeight + 80)
  expect(display.recordsLaidOutDataMap).not.toBe(before)
  expect(display.recordsFlatbushIndexes.get(0)).toBe(first)
})

test('new records rebuild the region they land in', () => {
  const { display, first } = settledBand()
  display.setCellData(recordsCellData(KIT.slice(1)), [0])
  expect(display.recordsFlatbushIndexes.get(0)).not.toBe(first)
})

test('a track resize that leaves a band hiding records alone redraws none of it', () => {
  const { display } = recordsDisplayAt(KIT, 10)
  display.setRecordsHeight(12)
  const dispose = autorun(() => void display.recordsLaidOutDataMap)
  const band = display.topBands.reserved.records
  const stage = display.recordsFitStage
  const laidOut = display.recordsLaidOutDataMap
  expect(laidOut.get(0)).not.toBe(stage.layout.get(0))

  display.setHeight(display.height + 100)
  expect(display.topBands.reserved.records).toBe(band)
  expect(display.recordsFitStage).not.toBe(stage)
  expect(display.recordsLaidOutDataMap).toBe(laidOut)
  dispose()
})
