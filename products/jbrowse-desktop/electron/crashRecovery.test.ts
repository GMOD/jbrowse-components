/**
 * @jest-environment node
 */
import { offerReloadOnCrash } from './crashRecovery.ts'

import type { MessageBoxOptions } from 'electron'

type Listener = (...args: unknown[]) => void

function setup(response = 0) {
  const listeners = new Map<string, Listener[]>()
  const on = (event: string, fn: Listener) => {
    listeners.set(event, [...(listeners.get(event) ?? []), fn])
  }
  const emit = (event: string, ...args: unknown[]) => {
    for (const fn of listeners.get(event) ?? []) {
      fn(...args)
    }
  }
  const win = {
    on,
    isDestroyed: () => false,
    webContents: { on },
  } as unknown as Electron.BrowserWindow

  const asked: MessageBoxOptions[] = []
  let answer: (r: { response: number }) => void = () => {}
  const deps = {
    showMessageBox: jest.fn(
      (_win: Electron.BrowserWindow, options: MessageBoxOptions) => {
        asked.push(options)
        return new Promise<{ response: number }>(resolve => {
          answer = resolve
          // as Electron does: an aborted box resolves as if cancelled
          options.signal?.addEventListener('abort', () => {
            resolve({ response: options.cancelId ?? 0 })
          })
        })
      },
    ),
    reload: jest.fn(),
    quit: jest.fn(),
    crashDumps: '/user/Crashpad',
  }
  offerReloadOnCrash(win, deps)
  const crash = (reason: string) => {
    emit('render-process-gone', {}, { reason, exitCode: 11 })
  }
  return {
    ...deps,
    asked,
    crash,
    emit,
    answer: async () => {
      answer({ response })
      await new Promise(r => setTimeout(r, 0))
    },
  }
}

test('a crash offers Reload, once, and Reload reloads', async () => {
  const t = setup(0)
  t.crash('crashed')
  t.crash('crashed')
  expect(t.asked).toHaveLength(1)
  expect(t.asked[0]!.buttons).toEqual(['Reload', 'Quit'])
  expect(t.asked[0]!.detail).toContain('/user/Crashpad')
  await t.answer()
  expect(t.reload).toHaveBeenCalledTimes(1)
  expect(t.quit).not.toHaveBeenCalled()

  // answered, so the next crash asks again
  t.crash('oom')
  expect(t.asked).toHaveLength(2)
})

test('Quit quits', async () => {
  const t = setup(1)
  t.crash('killed')
  await t.answer()
  expect(t.quit).toHaveBeenCalledTimes(1)
  expect(t.reload).not.toHaveBeenCalled()
})

test('a renderer that exits cleanly is not a crash', () => {
  const t = setup()
  t.crash('clean-exit')
  expect(t.showMessageBox).not.toHaveBeenCalled()
})

test('a page load from elsewhere withdraws the question', async () => {
  const t = setup()
  t.crash('crashed')
  // e.g. the MCP open tool reloading the page
  t.emit('did-navigate')
  await new Promise(r => setTimeout(r, 0))
  expect(t.reload).not.toHaveBeenCalled()
  expect(t.quit).not.toHaveBeenCalled()
})
