import { openInspector } from './testUtils.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

test('an out-of-range fraction draws clamped', async () => {
  const { view } = await openInspector({ spreadsheetWidthFraction: 0.95 })
  expect(view.subviewWidths).toEqual({ spreadsheet: 800, circular: 200 })
})

test('the circle, its controls and its key stand as tall as the sheet', async () => {
  const { view } = await openInspector({ height: 600 })
  const { circularView, spreadsheetView } = view
  expect(spreadsheetView.height).toBe(600)
  expect(
    circularView.controlsHeight + circularView.height + view.legendHeight,
  ).toBe(600)
})

test('dragging from an out-of-range fraction moves the divider at once', async () => {
  const { view } = await openInspector({ spreadsheetWidthFraction: 0.95 })
  view.resizeSpreadsheetWidth(-10)
  expect(view.subviewWidths).toEqual({ spreadsheet: 790, circular: 210 })
})
