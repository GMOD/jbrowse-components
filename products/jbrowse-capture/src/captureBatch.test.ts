import { launchBrowser } from './browser.ts'
import { captureBatch } from './capture.ts'
import { waitForJBrowseReady } from './ready.ts'
import { sessionOverflowInPage } from './sessionOverflow.ts'

jest.mock('./browser.ts', () => ({
  isBrowserConsoleNoise: () => false,
  launchBrowser: jest.fn(),
}))
jest.mock('./catalog.ts', () => ({
  resolveAgainstConfig: (options: object) => Promise.resolve(options),
  sessionAgainstConfig: () => Promise.resolve({}),
}))
jest.mock('./instanceVersion.ts', () => ({
  assertSupportedInstance: () => Promise.resolve(),
}))
jest.mock('./ready.ts', () => ({
  waitForJBrowseReady: jest.fn(() =>
    Promise.resolve({ pending: [], tooLarge: [], unsettled: [], notices: [] }),
  ),
}))

function fakeBrowser({
  dieOn,
  summary,
  overflow = 0,
  loggedAtLoad = [],
  loggedAtScreenshot = [],
}: {
  dieOn?: string
  summary?: object
  overflow?: number
  loggedAtLoad?: string[]
  loggedAtScreenshot?: string[]
} = {}) {
  const browser = {
    connected: true,
    pagesOpen: 0,
    close: jest.fn(() => Promise.resolve()),
    newPage: jest.fn(() => {
      browser.pagesOpen++
      const consoleListeners: ((msg: {
        text: () => string
        type: () => string
      }) => void)[] = []
      const log = (lines: string[]) => {
        for (const text of lines) {
          for (const listener of consoleListeners) {
            listener({
              text: () => text,
              type: () => (text.startsWith('Error:') ? 'error' : 'log'),
            })
          }
        }
      }
      return Promise.resolve({
        on: (event: string, listener: (typeof consoleListeners)[number]) => {
          if (event === 'console') {
            consoleListeners.push(listener)
          }
        },
        setViewport: () => Promise.resolve(),
        viewport: () => undefined,
        goto: (url: string) => {
          if (dieOn && url.includes(dieOn)) {
            browser.connected = false
            return Promise.reject(new Error('Target closed'))
          }
          const cached = browser.newPage.mock.calls.length > 1
          log(loggedAtLoad)
          return Promise.resolve({
            ok: () => !cached,
            status: () => (cached ? 304 : 200),
          })
        },
        evaluate: (fn: unknown) =>
          Promise.resolve(fn === sessionOverflowInPage ? overflow : summary),
        screenshot: () => {
          log(loggedAtScreenshot)
          return Promise.resolve(new Uint8Array())
        },
        close: () => {
          browser.pagesOpen--
          return Promise.resolve()
        },
      })
    }),
  }
  return browser
}

const launch = launchBrowser as unknown as jest.Mock

const captures = ['chr1:1-100', 'chr2:1-100', 'chr3:1-100'].map(loc => ({
  genome: 'hg38',
  loc,
}))

test('every capture shares one browser and closes its page, and a cached page load is a success', async () => {
  const browser = fakeBrowser()
  launch.mockReset().mockResolvedValue(browser)
  const results = await captureBatch(captures, { concurrency: 2 })
  expect(results.map(r => r.ok)).toEqual([true, true, true])
  expect(launch).toHaveBeenCalledTimes(1)
  expect(browser.newPage).toHaveBeenCalledTimes(3)
  expect(browser.pagesOpen).toBe(0)
  expect(browser.close).toHaveBeenCalledTimes(1)
})

test('a browser that died fails one capture and is relaunched for the rest', async () => {
  const second = fakeBrowser()
  launch
    .mockReset()
    .mockResolvedValueOnce(fakeBrowser({ dieOn: 'chr1' }))
    .mockResolvedValue(second)
  const results = await captureBatch(captures, { concurrency: 1 })
  expect(results.map(r => r.ok)).toEqual([false, true, true])
  expect(results[0]).toMatchObject({ error: { message: 'Target closed' } })
  expect(launch).toHaveBeenCalledTimes(2)
  expect(second.close).toHaveBeenCalledTimes(1)
})

test('each result carries the session as jb.sessionSummary() described it', async () => {
  const summary = { views: [{ type: 'LinearGenomeView', tracks: [] }] }
  launch.mockReset().mockResolvedValue(fakeBrowser({ summary }))
  const [result] = await captureBatch(captures.slice(0, 1))
  expect(result).toMatchObject({ ok: true, session: summary })
  expect(result).not.toHaveProperty('page')
})

test('a setting the app loads without is a notice', async () => {
  const line = 'LinearGenomeViewAxis does not declare gridd: loading without it'
  launch.mockReset().mockResolvedValue(fakeBrowser({ loggedAtLoad: [line] }))
  const [result] = await captureBatch(captures.slice(0, 1))
  expect(result).toMatchObject({ ok: true, notices: [line] })
})

test("a view's or track's own notice is a notice of the capture", async () => {
  const wrongBuild =
    "This track's file looks to be from a different genome build"
  const summary = {
    views: [
      {
        type: 'LinearSyntenyView',
        notices: ['a step failed'],
        views: [
          {
            type: 'LinearGenomeView',
            tracks: [
              { trackId: 'genes' },
              { trackId: 'reads', notices: [wrongBuild] },
            ],
          },
        ],
      },
    ],
  }
  launch.mockReset().mockResolvedValue(fakeBrowser({ summary }))
  const [result] = await captureBatch(captures.slice(0, 1))
  expect(result).toMatchObject({
    ok: true,
    notices: ['LinearSyntenyView: a step failed', `reads: ${wrongBuild}`],
  })
})

test('a session taller than the image is a notice, unless the image grows to it', async () => {
  launch.mockReset().mockResolvedValue(fakeBrowser({ overflow: 569 }))
  const [cut, full] = await captureBatch([
    captures[0]!,
    { ...captures[1]!, fullPage: true },
  ])
  expect(cut).toMatchObject({
    ok: true,
    notices: [expect.stringContaining('569px of the session is below')],
  })
  expect(full).toMatchObject({ ok: true, notices: [] })
})

test('two captures writing one image fail before a browser launches', async () => {
  launch.mockReset()
  await expect(
    captureBatch([
      { ...captures[0], out: 'a.png' },
      { ...captures[1], out: './a.png' },
    ]),
  ).rejects.toThrow('two captures write the same image, "./a.png"')
  expect(launch).not.toHaveBeenCalled()
})

test('a WebGL context loss the page logs after it is ready is a notice, without --verbose', async () => {
  launch.mockReset().mockResolvedValue(
    fakeBrowser({
      loggedAtLoad: ['[WebGL2Hal #1] context LOST'],
      loggedAtScreenshot: ['[WebGL2Hal #2] context LOST', 'unrelated line'],
    }),
  )
  const [result] = await captureBatch(captures.slice(0, 1))
  expect(result).toMatchObject({
    ok: true,
    notices: ['the page logged "[WebGL2Hal #2] context LOST"'],
  })
})

test('a capture that never got ready says what error the page logged meanwhile', async () => {
  jest
    .mocked(waitForJBrowseReady)
    .mockRejectedValueOnce(new Error('the session never reached it.'))
  launch.mockReset().mockResolvedValue(
    fakeBrowser({
      loggedAtLoad: ['Error: Could not resolve identifier', 'a plain log line'],
    }),
  )
  const [result] = await captureBatch(captures.slice(0, 1))
  expect(result).toMatchObject({
    ok: false,
    error: {
      message:
        'the session never reached it. The page logged 1 error(s): "Error: Could not resolve identifier".',
    },
  })
})
