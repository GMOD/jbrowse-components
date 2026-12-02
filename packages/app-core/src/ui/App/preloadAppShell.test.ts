import { ViewLauncher } from './lazyParts.ts'
import { preloadAppShell } from './preloadAppShell.ts'

import type { AppSession } from './types.ts'

function session(views: unknown[]) {
  return { views, drawerVisible: false } as unknown as AppSession
}

afterEach(() => {
  jest.restoreAllMocks()
})

test('a session with no views waits for its view launcher', async () => {
  let land = () => {}
  const landed = new Promise<void>(resolve => {
    land = resolve
  })
  jest
    .spyOn(ViewLauncher, 'preload')
    .mockImplementation(() => landed.then(() => import('./ViewLauncher.tsx')))
  let settled = false
  const shell = preloadAppShell(session([])).then(() => {
    settled = true
  })
  await Promise.resolve()
  expect(settled).toBe(false)
  land()
  await shell
  expect(settled).toBe(true)
})

test('a session with views does not load the view launcher', async () => {
  const preload = jest.spyOn(ViewLauncher, 'preload')
  await preloadAppShell(session([{}]))
  expect(preload).not.toHaveBeenCalled()
})
