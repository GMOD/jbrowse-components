import { SimpleFeature, getContainingTrack } from '@jbrowse/core/util'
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
    session,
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

test('a click after moving the view counts though an older step still runs', async () => {
  const { click, center, view } = setup()
  click('Next feature')
  view.setWindow(1000, 6000)
  click('Next feature')
  await waitFor(() => {
    expect(center()).toBeCloseTo(8005, -1)
  })
})

test('a step that found nothing does not swallow a click the other way', async () => {
  const { click, center, notify } = setup()
  click('Previous feature')
  click('Previous feature')
  click('Next feature')
  await waitFor(() => {
    expect(center()).toBeCloseTo(2005, -1)
  })
  expect(notify).toHaveBeenCalledTimes(1)
})

test('quick clicks past the last feature and back end where slow ones do', async () => {
  const { click, center, view } = setup()
  view.setWindow(1000, 6000)
  click('Next feature')
  click('Next feature')
  click('Previous feature')
  await waitFor(() => {
    expect(center()).toBeCloseTo(5055, -1)
  })
})

test('a track closed during a step raises no error', async () => {
  const { click, view, display, session } = setup()
  const notifyError = jest.spyOn(session, 'notifyError')
  jest.spyOn(console, 'error').mockImplementation(() => {})
  click('Next feature')
  view.hideTrack(getContainingTrack(display).configuration.trackId)
  await new Promise(resolve => {
    setTimeout(resolve, 50)
  })
  expect(view.tracks).toHaveLength(0)
  expect(notifyError).not.toHaveBeenCalled()
  expect(console.error).not.toHaveBeenCalled()
})
