import { waitForPage } from './waitForPage.ts'

const url = 'https://jbrowse.org/jb2/blog/2027/01/05/v5.0.0-release/'
const realFetch = globalThis.fetch

function answer(...statuses: (number | Error)[]) {
  const mock = jest.fn(async () => {
    const next = statuses.length > 1 ? statuses.shift()! : statuses[0]!
    if (next instanceof Error) {
      throw next
    }
    return { status: next }
  })
  Object.assign(globalThis, { fetch: mock })
  return mock
}

afterEach(() => {
  globalThis.fetch = realFetch
})

test('waits through the redirect to the 404 page and a network error', async () => {
  const mock = answer(301, new Error('ECONNRESET'), 200)
  await waitForPage(url, { timeoutMs: 1000, intervalMs: 1 })
  expect(mock).toHaveBeenCalledTimes(3)
  expect(mock).toHaveBeenCalledWith(url, { redirect: 'manual' })
})

test('gives up on a page that never appears, saying what it answered', async () => {
  answer(301)
  await expect(
    waitForPage(url, { timeoutMs: 20, intervalMs: 5 }),
  ).rejects.toThrow(
    /v5\.0\.0-release\/ is not up after .* it last answered 301/,
  )
})
