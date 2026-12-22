import {
  messagesShownInPage,
  readSessionInPage,
  waitForSession,
} from './sessionGate.ts'

import type { Page } from 'puppeteer'

// evaluate runs the real in-page readers against jsdom's own document, as
// readyChain.test.ts does.
const gatePage = () =>
  ({
    evaluate: (fn: (...a: unknown[]) => unknown, ...args: unknown[]) =>
      Promise.resolve(fn(...args)),
  }) as unknown as Page

const census = (
  views: number,
  assemblies: string[],
  trackIds: string[],
  viewTypes: string[] = ['LinearGenomeView'],
) => {
  document.body.innerHTML = `<span hidden data-app-phase="ready"
    data-app-views="${views}"
    data-app-view-types='${JSON.stringify(viewTypes)}'
    data-app-assemblies='${JSON.stringify(assemblies)}'
    data-app-tracks='${JSON.stringify(trackIds)}'></span>`
}

afterEach(() => {
  document.body.replaceChildren()
  Reflect.deleteProperty(window, 'JBrowseSession')
})

test('no census on the page reports undefined', () => {
  expect(readSessionInPage().census).toBeUndefined()
})

test('the census answers the summary', () => {
  census(2, ['hg38', 'mm39'], ['genes', 'synteny'])
  expect(readSessionInPage().census).toEqual({
    views: 2,
    viewTypes: ['LinearGenomeView'],
    assemblies: ['hg38', 'mm39'],
    trackIds: ['genes', 'synteny'],
  })
})

test('a malformed census reports undefined rather than throwing', () => {
  document.body.innerHTML =
    '<span data-app-tracks="not json" data-app-assemblies="[]"></span>'
  expect(readSessionInPage().census).toBeUndefined()
})

test('a census with no view count reads as no views', () => {
  document.body.innerHTML =
    '<span data-app-tracks=\'["genes"]\' data-app-assemblies=\'["hg38"]\'></span>'
  expect(readSessionInPage().census?.views).toBe(0)
})

test('the gate passes once the census holds what was asked for', async () => {
  census(1, ['hg38'], ['genes', 'clinvar'])
  await expect(
    waitForSession(gatePage(), {
      assembly: 'hg38',
      trackIds: ['genes'],
      timeout: 1000,
    }),
  ).resolves.toBeUndefined()
})

// The exact ids, not a count: a hosted config usually ships a defaultSession,
// so `&tracks=` ADDS to tracks already open and a count is satisfied before
// yours arrives — or by the default set alone when the id does not exist.
test('a trackId the config does not define fails the gate, and is named', async () => {
  census(1, ['hg38'], ['genes'])
  await expect(
    waitForSession(gatePage(), {
      assembly: 'hg38',
      trackIds: ['genes', 'typo'],
      timeout: 300,
    }),
  ).rejects.toThrow(/track\(s\) \[typo\].*found 1 view\(s\)/s)
})

// A view a click or a plugin launch just asked for: the count was already met
// by the view the click came from, so only the type says the new one is there.
test('the gate waits for a view type, nested or a plugin’s', async () => {
  census(2, ['hg38'], ['genes'], ['LinearGenomeView', 'ProteinView'])
  await expect(
    waitForSession(gatePage(), { viewTypes: ['ProteinView'], timeout: 1000 }),
  ).resolves.toBeUndefined()
})

test('a view type that never opens fails the gate, and is named', async () => {
  census(1, ['hg38'], ['genes'])
  await expect(
    waitForSession(gatePage(), { viewTypes: ['ProteinView'], timeout: 300 }),
  ).rejects.toThrow(
    /view type\(s\) \[ProteinView\].*view types \[LinearGenomeView\]/s,
  )
})

test('a build without the view-type census says so instead of timing out blind', async () => {
  document.body.innerHTML =
    "<span data-app-views=\"1\" data-app-tracks='[]' data-app-assemblies='[]'></span>"
  expect(readSessionInPage().census?.viewTypes).toBeUndefined()
  await expect(
    waitForSession(gatePage(), { viewTypes: ['ProteinView'], timeout: 300 }),
  ).rejects.toThrow(/this build does not publish/)
})

test('an assembly that does not match fails the gate', async () => {
  census(1, ['hg19'], ['genes'])
  await expect(
    waitForSession(gatePage(), { assembly: 'hg38', timeout: 300 }),
  ).rejects.toThrow(/assembly "hg38".*assemblies \[hg19\]/s)
})

test('a load failure fails the gate at once, with the app message', async () => {
  document.body.innerHTML =
    '<span hidden data-app-error="Error: HTTP 404 fetching nope.json"></span>'
  const start = Date.now()
  await expect(
    waitForSession(gatePage(), { assembly: 'hg38', timeout: 30000 }),
  ).rejects.toThrow(
    'JBrowse could not load: Error: HTTP 404 fetching nope.json',
  )
  expect(Date.now() - start).toBeLessThan(1000)
})

// A `loc` that does not resolve leaves the view with no regions, so it
// publishes no assembly, and says why only in a snackbar that dismisses itself
// long before the gate gives up.
test('a snackbar the app raised is named in the timeout, even once it is gone', async () => {
  census(1, [], [])
  document.body.insertAdjacentHTML(
    'beforeend',
    '<div data-testid="snackbar-warning">Error navigating to NOTAGENE</div>',
  )
  setTimeout(() => {
    document.querySelector('[data-testid="snackbar-warning"]')?.remove()
  }, 100)
  await expect(
    waitForSession(gatePage(), { assembly: 'hg38', timeout: 600 }),
  ).rejects.toThrow(/The app said: Error navigating to NOTAGENE\./)
})

const toast = (level: string, text: string) => {
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div data-testid="snackbar-${level}">${text}</div>`,
  )
}

test('a location the finished app says did not resolve fails long before the timeout', async () => {
  census(1, [], ['genes'])
  toast('warning', 'No results found for "NOTAGENE"')
  const start = Date.now()
  await expect(
    waitForSession(gatePage(), {
      assembly: 'hg38',
      trackIds: ['genes'],
      timeout: 30000,
    }),
  ).rejects.toThrow(
    /^JBrowse could not open what was asked for: No results found for "NOTAGENE"\.$/,
  )
  expect(Date.now() - start).toBeLessThan(3000)
})

const queued = (...snackbarMessages: { level?: string; message: string }[]) => {
  Object.assign(window, { JBrowseSession: { snackbarMessages } })
}

test('an error under the toast showing is quoted, and still fails a frame', async () => {
  census(1, ['hg38'], [])
  queued(
    { level: 'error', message: 'Track "bad" has an invalid configuration' },
    { level: 'warning', message: 'something newer' },
  )
  await expect(
    waitForSession(gatePage(), {
      assembly: 'hg38',
      trackIds: ['bad'],
      timeout: 30000,
    }),
  ).rejects.toThrow('has an invalid configuration (not open: bad)')
  expect(messagesShownInPage()).toEqual({
    errors: ['Track "bad" has an invalid configuration'],
    warnings: ['something newer'],
  })
})

test('a view the app refuses to open fails long before the timeout', async () => {
  census(0, [], [], [])
  toast('error', 'Unknown view type(s) in session spec: LinearGenomView.')
  await expect(waitForSession(gatePage(), { timeout: 30000 })).rejects.toThrow(
    'could not open what was asked for: Unknown view type(s)',
  )
})

test('an error about the rest of a spec does not end the wait for its first view', async () => {
  census(0, [], [], [])
  toast('error', 'Session spec ignored unknown key(s): bogusKey')
  await expect(
    waitForSession(gatePage(), { assembly: 'hg38', timeout: 1600 }),
  ).rejects.toThrow('after 1600ms')
})

test('a queued message with no level is a warning, as its toast draws', () => {
  queued({ message: 'Admin server error' })
  expect(messagesShownInPage()).toEqual({
    errors: [],
    warnings: ['Admin server error'],
  })
})

test('a track the app refuses fails long before the timeout, and is named', async () => {
  census(1, ['hg38'], ['genes'])
  toast('error', 'Track "bad" has an invalid configuration')
  const start = Date.now()
  await expect(
    waitForSession(gatePage(), {
      assembly: 'hg38',
      trackIds: ['genes', 'bad'],
      timeout: 30000,
    }),
  ).rejects.toThrow('invalid configuration (not open: bad)')
  expect(Date.now() - start).toBeLessThan(3000)
})

test.each([
  ['a warning while a track is still to come', 'warning', 'ready', {}],
  ['an error while the app is loading', 'error', 'loading', {}],
  [
    'an error while a view a click asked for is still to come',
    'error',
    'ready',
    { viewTypes: ['ProteinView'] },
  ],
])('%s does not end the wait', async (_, level, phase, wanted) => {
  census(1, ['hg38'], [])
  document.querySelector<HTMLElement>('[data-app-phase]')!.dataset.appPhase =
    phase
  toast(level, 'something else')
  await expect(
    waitForSession(gatePage(), {
      assembly: 'hg38',
      trackIds: ['late'],
      timeout: 1600,
      ...wanted,
    }),
  ).rejects.toThrow('after 1600ms')
})

test('a crashed page fails the gate at once instead of polling out the timeout', async () => {
  const page = {
    evaluate: () => Promise.reject(new Error('Page crashed!')),
  } as unknown as Page
  const start = Date.now()
  await expect(
    waitForSession(page, { assembly: 'hg38', timeout: 30000 }),
  ).rejects.toThrow('the page closed or crashed before it finished rendering')
  expect(Date.now() - start).toBeLessThan(1000)
})

test('a destroyed execution context is retried, not fatal', async () => {
  let calls = 0
  census(1, ['hg38'], [])
  const page = {
    evaluate: (fn: () => unknown) =>
      ++calls === 1
        ? Promise.reject(new Error('Execution context was destroyed'))
        : Promise.resolve(fn()),
    isClosed: () => false,
    browser: () => ({ connected: true }),
  } as unknown as Page
  await expect(
    waitForSession(page, { assembly: 'hg38', timeout: 3000 }),
  ).resolves.toBeUndefined()
  expect(calls).toBe(2)
})

test('no load failure reads as undefined', () => {
  census(1, ['hg38'], [])
  expect(readSessionInPage().failure).toBeUndefined()
})

test('no census at all is reported as such', async () => {
  await expect(
    waitForSession(gatePage(), { assembly: 'hg38', timeout: 300 }),
  ).rejects.toThrow('no census on the page at all')
})

test('a census with no views open does not satisfy the gate', async () => {
  census(0, [], [])
  await expect(waitForSession(gatePage(), { timeout: 300 })).rejects.toThrow(
    'Wanted an open view',
  )
})

test('minViews: 0 accepts a session with none open, and still needs the census', async () => {
  await expect(
    waitForSession(gatePage(), { minViews: 0, timeout: 300 }),
  ).rejects.toThrow('Wanted a session; found no census')
  census(0, [], [])
  await expect(
    waitForSession(gatePage(), { minViews: 0, timeout: 300 }),
  ).resolves.toBeUndefined()
})
