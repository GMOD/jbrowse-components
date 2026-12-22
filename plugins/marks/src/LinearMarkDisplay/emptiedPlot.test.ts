import { REGION, createLoadedDisplay, features } from './testEnv.ts'

test('removing the last mark leaves the plot empty and says so', async () => {
  const { display } = createLoadedDisplay({
    config: { marks: [{ mark: 'rect' }] },
    regions: [{ ...REGION, features: features([{ start: 1, end: 5 }]) }],
  })
  // the scan opening Edit marks leaves held, which names a default plot
  const fields = { numeric: ['score'], categorical: [] }
  display.setPlotFields(fields)
  display.setPlotFieldsPromise(Promise.resolve(fields), display.plotScanWindow)

  display.applyPlot({ ...display.plot, marks: [] }, { whole: true })
  await new Promise(resolve => setTimeout(resolve, 0))

  expect(display.conf.marks).toHaveLength(0)
  expect(display.sharedNotices).toEqual([
    expect.stringContaining('No marks yet'),
  ])
})

test('a row field holding a large number rules no band per row', () => {
  const { display } = createLoadedDisplay({
    config: { marks: [{ mark: 'rect', encoding: { row: 'pos' } }] },
    regions: [
      {
        ...REGION,
        features: features([{ start: 10, end: 20, pos: 1_000_000 }]),
      },
    ],
  })
  expect(display.rowCount).toBe(1_000_001)
  expect(display.valueScales[0]!.bandTops).toEqual([])
})
