import { SimpleFeature } from '@jbrowse/core/util'
import { clickMenuItem } from '@jbrowse/display-test-utils'
import { waitFor } from '@testing-library/react'

import { createTestEnvironment } from './testEnv.ts'

const starts = [2000, 5000, 5050, 8000]

function setup() {
  const { createDisplay } = createTestEnvironment()
  const { display, view, session, mockRpcCall } = createDisplay()
  const featuresIn = ({ start, end }: { start: number; end: number }) =>
    starts
      .filter(s => s < end && s + 10 > start)
      .map(
        s =>
          new SimpleFeature({
            uniqueId: `f${s}`,
            refName: 'ctgA',
            start: s,
            end: s + 10,
          }),
      )
  mockRpcCall.mockImplementation(
    (
      _id: string,
      method: string,
      args: { regions: { start: number; end: number }[] },
    ) =>
      method === 'CoreGetFeatures'
        ? Promise.resolve(featuresIn(args.regions[0]!))
        : method === 'CoreGetRegionByteEstimate'
          ? Promise.resolve(undefined)
          : // the display's own fetch, which these tests do not draw
            new Promise(() => {}),
  )
  view.setWindow(1000, 0)
  const notify = jest.spyOn(session, 'notify').mockImplementation(() => {})
  return {
    display,
    view,
    notify,
    click: (label: string) => {
      clickMenuItem(display.trackMenuItems(), label)
    },
    center: () => view.windowStartBp + view.windowWidthBp / 2,
  }
}

test('each click moves to a feature off screen, quick ones included', async () => {
  const { click, center } = setup()
  click('Next feature')
  click('Next feature')
  await waitFor(() => {
    expect(center()).toBeCloseTo(5005, -1)
  })
  click('Next feature')
  await waitFor(() => {
    expect(center()).toBeCloseTo(8005, -1)
  })
  click('Previous feature')
  await waitFor(() => {
    expect(center()).toBeCloseTo(5055, -1)
  })
})

test('a hidden feature is stepped over', async () => {
  const { click, center, display } = setup()
  display.hideFeature('f2000')
  click('Next feature')
  await waitFor(() => {
    expect(center()).toBeCloseTo(5005, -1)
  })
})

test('past the last feature the view stays and says so', async () => {
  const { click, center, notify } = setup()
  const before = center()
  click('Previous feature')
  await waitFor(() => {
    expect(notify).toHaveBeenCalledWith('No more features to the left', 'info')
  })
  expect(center()).toBe(before)
})

test('a view moved before the answer lands stays where it was put', async () => {
  const { click, center, view } = setup()
  click('Next feature')
  click('Next feature')
  view.setWindow(1000, 7000)
  await new Promise(resolve => {
    setTimeout(resolve, 50)
  })
  expect(center()).toBeCloseTo(7500, -1)
  click('Next feature')
  await waitFor(() => {
    expect(center()).toBeCloseTo(8005, -1)
  })
})
