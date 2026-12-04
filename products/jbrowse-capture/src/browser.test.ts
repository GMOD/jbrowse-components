import puppeteer from 'puppeteer'

import { launchBrowser } from './browser.ts'

jest.mock('node:fs', () => ({ existsSync: () => false }))
jest.mock('node:child_process', () => ({
  execFileSync: (path: string) =>
    path === '/cache/chrome' ? 'Google Chrome for Testing 131.0.6778.85' : '',
}))
jest.mock('puppeteer', () => ({
  executablePath: jest.fn(() => Promise.resolve('/cache/chrome')),
  launch: jest.fn(() => Promise.resolve('browser')),
}))

test('a launch on Puppeteer’s own Chrome reads its version for a user agent without Headless', async () => {
  const { CHROME_PATH: _, ...env } = process.env
  jest.replaceProperty(process, 'env', env)
  await launchBrowser()
  expect(jest.mocked(puppeteer.launch).mock.calls[0]?.[0]?.args).toContainEqual(
    expect.stringMatching(/^--user-agent=.*Chrome\/131\.0\.6778\.85 /),
  )
})
