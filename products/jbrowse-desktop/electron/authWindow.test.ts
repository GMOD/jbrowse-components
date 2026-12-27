/**
 * @jest-environment node
 */
import { BrowserWindow } from 'electron'

import { createAuthWindow } from './window.ts'

const mockLoadURL = jest.fn(() => Promise.resolve())

jest.mock('electron', () => ({
  app: { on: jest.fn(), getPath: jest.fn() },
  ipcMain: { handle: jest.fn() },
  BrowserWindow: jest.fn(() => ({
    loadURL: mockLoadURL,
    close: jest.fn(),
    on: jest.fn(),
    webContents: { on: jest.fn() },
  })),
}))

const login = (url: string) =>
  createAuthWindow({
    internetAccountId: 'testOAuth',
    data: { redirect_uri: 'http://localhost/auth' },
    url,
  })

test('the login window opens a web url', () => {
  void login('https://provider.example.com/authorize')
  expect(mockLoadURL).toHaveBeenCalledWith(
    'https://provider.example.com/authorize',
  )
})

test.each(['file:///x', 'javascript:void(0)', 'data:text/html,x'])(
  'the login window refuses %s, naming the account',
  async url => {
    jest.mocked(BrowserWindow).mockClear()
    const outcome = Promise.race([
      login(url),
      new Promise(resolve => setTimeout(resolve, 50)),
    ])
    await expect(outcome).rejects.toThrow('testOAuth')
    expect(BrowserWindow).not.toHaveBeenCalled()
  },
)

test.each(['will-redirect', 'will-navigate'])(
  'the login finishes on a %s to the redirect address',
  async event => {
    jest.mocked(BrowserWindow).mockClear()
    const finished = login('https://provider.example.com/authorize')
    const win = jest.mocked(BrowserWindow).mock.results[0]!.value
    const [, listener] = win.webContents.on.mock.calls.find(
      ([name]: [string]) => name === event,
    )
    const preventDefault = jest.fn()

    listener({ url: 'https://provider.example.com/consent', preventDefault })
    expect(preventDefault).not.toHaveBeenCalled()

    listener({ url: 'http://localhost/auth?code=abc', preventDefault })
    await expect(finished).resolves.toBe('http://localhost/auth?code=abc')
    expect(preventDefault).toHaveBeenCalled()
    expect(win.close).toHaveBeenCalled()
  },
)
