import { assertSupportedPage } from './instanceVersion.ts'
import { waitForFrame, waitForJBrowseReady } from './ready.ts'
import { displayCensusInPage } from './sessionGate.ts'

import type { Page } from 'puppeteer'

jest.mock('./instanceVersion.ts', () => ({
  assertSupportedPage: jest.fn(() => Promise.resolve()),
}))

// The chain holds and polls on the clock (a 1s settle hold, timeouts up to
// 30s), so it runs on a fake one, drained to the answer.
beforeEach(() => {
  jest.useFakeTimers()
})
afterEach(() => {
  jest.useRealTimers()
})
async function drained<T>(answer: Promise<T>) {
  await Promise.allSettled([answer, jest.runAllTimersAsync()])
  return answer
}

// A page whose evaluate/wait primitives run against jsdom's own document, so
// the chain under test executes the real in-page predicates rather than copies
// of them — the same approach as appSettled.test.ts, extended to the two wait
// shapes waitForJBrowseReady uses.
const fakePage = (failing?: { fn: unknown; message: string }) =>
  ({
    url: () => 'http://localhost/',
    isClosed: () => false,
    browser: () => ({ connected: true }),
    evaluate: (fn: (...a: unknown[]) => unknown, ...args: unknown[]) =>
      fn === failing?.fn
        ? Promise.reject(new Error(failing.message))
        : Promise.resolve(fn(...args)),
    waitForFunction: async (
      fn: (...a: unknown[]) => unknown,
      opts: { timeout?: number } = {},
      ...args: unknown[]
    ) => {
      const deadline = Date.now() + (opts.timeout ?? 30000)
      for (;;) {
        if (fn(...args)) {
          return {}
        }
        if (Date.now() >= deadline) {
          throw new Error(`Waiting failed: ${opts.timeout}ms exceeded`)
        }
        await new Promise(r => setTimeout(r, 10))
      }
    },
    waitForSelector: async (
      selector: string,
      opts: { timeout?: number } = {},
    ) => {
      const deadline = Date.now() + (opts.timeout ?? 30000)
      for (;;) {
        const el = document.querySelector(selector)
        if (el) {
          return el
        }
        if (Date.now() >= deadline) {
          throw new Error(`Waiting failed: ${opts.timeout}ms exceeded`)
        }
        await new Promise(r => setTimeout(r, 10))
      }
    },
  }) as unknown as Page

// The census and the phase, which is what every build the chain supports
// publishes. `phase` is what a test varies.
const app = (phase: string, body = '') => {
  document.body.innerHTML = `
    <span hidden data-app-phase="${phase}" data-app-views="1"
          data-app-assemblies='["hg38"]' data-app-tracks='["genes"]'></span>
    ${body}`
}

afterEach(() => {
  document.body.replaceChildren()
})

test('a ready app with nothing pending settles clean', async () => {
  app('ready')
  const report = await drained(
    waitForJBrowseReady(fakePage(), {
      assembly: 'hg38',
      trackIds: ['genes'],
      timeout: 10000,
    }),
  )
  expect(report.unsettled).toEqual([])
  expect(report.pending).toEqual([])
}, 20000)

// The gate is the only check that the data asked for is the data on screen, and
// the only place a mistyped trackId fails at all — everything below it is
// satisfied by a browser that loaded and drew nothing.
test('a trackId that never opens fails the gate, not the settle wait', async () => {
  app('ready')
  await expect(
    drained(
      waitForJBrowseReady(fakePage(), { trackIds: ['typo'], timeout: 300 }),
    ),
  ).rejects.toThrow('the session never reached the requested state')
})

// The marker path when the app never reports ready: the stage lands in
// unsettled under its own name, the census lands beside it naming the display
// and its phase, and — with allowUnsettled — the caller gets the report rather
// than a throw.
test('an app that never goes ready reports the stage and the census', async () => {
  app(
    'loading',
    `<div data-testid="pileup" data-display-drawn="false"
          data-display-phase="loading"></div>`,
  )
  const report = await drained(
    waitForJBrowseReady(fakePage(), {
      allowUnsettled: true,
      timeout: 200,
    }),
  )
  expect(report.unsettled).toEqual([
    'the app never held itself ready (last blocked by an app still loading)',
    'display(s) never painted: pileup is loading',
  ])
  expect(report.pending).toEqual([{ name: 'pileup', phase: 'loading' }])
}, 15000)

// The marker only sees the displays its view walk finds, so a display still
// loading in a view that declares no `ownTracks` holds the chain on its own.
test('a loading display the marker cannot see keeps the chain waiting', async () => {
  app(
    'ready',
    `<div data-testid="pileup" data-display-drawn="true"
          data-display-phase="loading"></div>`,
  )
  const report = await drained(
    waitForJBrowseReady(fakePage(), {
      allowUnsettled: true,
      timeout: 1500,
    }),
  )
  expect(report.unsettled).toEqual([
    'the app never held itself ready (last blocked by a display still loading)',
  ])
}, 15000)

// A display in a terminal phase is not coming back, so the chain fails at once
// with the phase that says a longer timeout is not the fix. The marker reads
// `ready` over an error banner, which is a correct answer to a different
// question than a capture is asking. An LGV display that failed its fetch
// counts as painted, and the two comparative canvases hold `drawn=false` open
// through `error` on purpose, so both spellings reach the census.
test.each([
  ['an LGV display', 'true'],
  ['a comparative canvas', 'false'],
])(
  '%s showing an error is named unsettled instead of burning the timeout',
  async (_name, drawn) => {
    app(
      'ready',
      `<div data-testid="pileup" data-display-drawn="${drawn}"
            data-display-phase="error"></div>`,
    )
    const start = Date.now()
    await expect(
      drained(waitForJBrowseReady(fakePage(), { timeout: 30000 })),
    ).rejects.toThrow(
      /^display\(s\) showing an error: pileup is error\. No timeout/,
    )
    expect(Date.now() - start).toBeLessThan(10000)
  },
  15000,
)

// The marker reads `ready` over a cancel, which is finished work; the capture
// still refuses to commit a picture of the Retry overlay.
test('a canceled display fails the chain at once rather than timing out', async () => {
  app(
    'ready',
    `<div data-testid="pileup" data-display-drawn="true"
          data-display-phase="canceled"></div>`,
  )
  const start = Date.now()
  await expect(
    drained(waitForJBrowseReady(fakePage(), { timeout: 30000 })),
  ).rejects.toThrow(
    /^display\(s\) canceled, which lasts until Retry: pileup is canceled\. No timeout/,
  )
  expect(Date.now() - start).toBeLessThan(10000)
}, 15000)

// "Too much data" is the app declining a wide region as designed, so the
// capture goes ahead, and says which displays show the banner.
test('a too-large display passes the chain and is reported', async () => {
  app(
    'ready',
    `<div style="display: contents" data-display-id="hg38-clinvar"
          data-display-phase="tooLarge"></div>`,
  )
  const report = await drained(
    waitForJBrowseReady(fakePage(), { timeout: 10000 }),
  )
  expect(report.unsettled).toEqual([])
  expect(report.tooLarge).toEqual([
    { name: 'hg38-clinvar', id: 'hg38-clinvar', phase: 'tooLarge' },
  ])
}, 20000)

// a render error replaces the display with a banner that publishes no paint flag
test('a display whose renderer failed fails the chain', async () => {
  app(
    'ready',
    `<div style="display: contents" data-display-id="hg38-genes"
          data-display-phase="renderError"></div>`,
  )
  await expect(
    drained(waitForJBrowseReady(fakePage(), { timeout: 10000 })),
  ).rejects.toThrow(
    /^display\(s\) showing an error: hg38-genes is renderError\. No timeout/,
  )
}, 20000)

test('a stage that timed out says so, and names the timeout as the fix', async () => {
  app(
    'loading',
    `<div data-testid="pileup" data-display-drawn="false"
          data-display-phase="loading"></div>`,
  )
  await expect(
    drained(waitForJBrowseReady(fakePage(), { timeout: 200 })),
  ).rejects.toThrow(/^gave up waiting after 200ms: .*Raise the timeout/)
}, 15000)

// `views` is a session expectation like the other two, so the whole chain has
// to hand it to the gate rather than a copied subset of the options
test('a views floor of 0 reaches the gate through the whole chain', async () => {
  document.body.innerHTML = `<span hidden data-app-phase="ready"
    data-app-views="0" data-app-assemblies='[]' data-app-tracks='[]'></span>`
  const report = await drained(
    waitForJBrowseReady(fakePage(), {
      minViews: 0,
      timeout: 10000,
    }),
  )
  expect(report.unsettled).toEqual([])
}, 20000)

// A track whose config fails to load never becomes a display, so the census is
// empty and the app reads ready; only the toast says the frame lacks a track.
// Two jbrowse-anywidget figures published without theirs that way.
test.each([
  ['an error toast', 'snackbar-error'],
  ['an error box', 'error-message-box'],
])(
  '%s fails a frame with nothing pending',
  async (_name, testid) => {
    app(
      'ready',
      `<div data-testid="${testid}">Track "fst" has an invalid configuration</div>`,
    )
    await expect(
      drained(waitForJBrowseReady(fakePage(), { timeout: 10000 })),
    ).rejects.toThrow(
      /^error\(s\) on screen: Track "fst" has an invalid configuration\. No timeout/,
    )
  },
  20000,
)

test('a warning toast is not an error, and the report carries it', async () => {
  app(
    'ready',
    `<div data-testid="snackbar-warning">Search for BRCAX returned no results</div>`,
  )
  const report = await drained(
    waitForJBrowseReady(fakePage(), { timeout: 10000 }),
  )
  expect(report.unsettled).toEqual([])
  expect(report.notices).toEqual(['Search for BRCAX returned no results'])
}, 20000)

test.each([
  [
    'a crash',
    'Protocol error: Target closed',
    'the page closed or crashed before it finished rendering',
  ],
  [
    'a navigation',
    'Execution context was destroyed, most likely because of a navigation',
    'the page navigated while its displays were being read',
  ],
])(
  '%s during the display census names what happened',
  async (_name, message, expected) => {
    app('ready')
    await expect(
      drained(
        waitForFrame(fakePage({ fn: displayCensusInPage, message }), {
          timeout: 10000,
        }),
      ),
    ).rejects.toThrow(expected)
  },
  20000,
)

test('a page the version check refuses fails the chain before any polling', async () => {
  jest
    .mocked(assertSupportedPage)
    .mockRejectedValueOnce(new Error('serves JBrowse 4.3.0'))
  const evaluate = jest.fn()
  await expect(
    waitForJBrowseReady({ evaluate } as unknown as Page),
  ).rejects.toThrow('serves JBrowse 4.3.0')
  expect(evaluate).not.toHaveBeenCalled()
})
