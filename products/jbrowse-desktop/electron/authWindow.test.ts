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
