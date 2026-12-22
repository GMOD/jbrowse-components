import { waitFor } from '@testing-library/react'

import { createTestEnvironment, ldData } from './testEnv.ts'

const LONGER_THAN_THE_DEBOUNCE_MS = 1200

function wait() {
  return new Promise(resolve => {
    setTimeout(resolve, LONGER_THAN_THE_DEBOUNCE_MS)
  })
}

async function drawnThenZoomedOut(answer: () => Promise<unknown>) {
  const { display, view, mockRpcCall } = createTestEnvironment().createDisplay()
  let next = () => Promise.resolve<unknown>(ldData(4, 100_000))
  mockRpcCall.mockImplementation((_sessionId: string, method: string) =>
    method === 'RenderLDData' ? next() : Promise.resolve(undefined),
  )
  const fetches = () =>
    mockRpcCall.mock.calls.filter(c => c[1] === 'RenderLDData').length
  await waitFor(
    () => {
      expect(display.dataCurrent).toBe(true)
    },
    { timeout: 3000 },
  )
  const { bpPerPx, offsetPx } = view
  const zoomBack = () => {
    view.zoomTo(bpPerPx)
    view.scrollTo(offsetPx)
  }
  const before = fetches()
  next = answer
  view.zoomTo(bpPerPx * 4)
  await waitFor(
    () => {
      expect(fetches()).toBe(before + 1)
    },
    { timeout: 3000 },
  )
  next = () => Promise.resolve(ldData(4, 100_000))
  return { display, zoomBack, fetches, before }
}

test('a zoom whose fetch failed waits there, and zooming back clears the error', async () => {
  const reported = jest.spyOn(console, 'error').mockImplementation(() => {})
  const { display, zoomBack, fetches, before } = await drawnThenZoomedOut(() =>
    Promise.reject(new Error('HTTP 503')),
  )
  await waitFor(() => {
    expect(display.displayPhase).toBe('error')
  })
  await wait()
  expect(fetches()).toBe(before + 1)

  zoomBack()
  await waitFor(
    () => {
      expect(display.error).toBeUndefined()
      expect(display.isLoading).toBe(false)
    },
    { timeout: 3000 },
  )
  expect(display.dataCurrent).toBe(true)
  expect(fetches()).toBe(before + 2)
  reported.mockRestore()
}, 20000)
