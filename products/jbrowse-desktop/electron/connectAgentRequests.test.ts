/**
 * @jest-environment node
 */
import { createConnectAgentRequests } from './connectAgentRequests.ts'

function makeWindow() {
  const onClosed: (() => void)[] = []
  return {
    once: (_event: 'closed', listener: () => void) => {
      onClosed.push(listener)
    },
    close: () => {
      for (const listener of onClosed) {
        listener()
      }
    },
  }
}

function makePage() {
  return { isDestroyed: () => false }
}

function setup(win: ReturnType<typeof makeWindow> | undefined) {
  const pushed: unknown[] = []
  const requests = createConnectAgentRequests({
    ensureWindow: () => Promise.resolve(win),
    push: (page: ReturnType<typeof makePage>) => {
      pushed.push(page)
    },
  })
  return { requests, pushed }
}

test('a request made before any page listens is taken by the first that does', async () => {
  const { requests, pushed } = setup(makeWindow())
  await requests.request()
  expect(requests.take(makePage())).toBe(true)
  expect(requests.take(makePage())).toBe(false)
  expect(pushed).toEqual([])
})

test('a request made once a page listens is pushed to it, even while its window is still loading', async () => {
  const { requests, pushed } = setup(makeWindow())
  const page = makePage()
  expect(requests.take(page)).toBe(false)
  await requests.request()
  expect(pushed).toEqual([page])
})

test('a held request dies with the window it opened', async () => {
  const win = makeWindow()
  const { requests } = setup(win)
  await requests.request()
  win.close()
  expect(requests.take(makePage())).toBe(false)
})

test('a held request is dropped when no window opened', async () => {
  const { requests } = setup(undefined)
  await requests.request()
  expect(requests.take(makePage())).toBe(false)
})
