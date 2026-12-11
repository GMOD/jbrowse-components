/**
 * @jest-environment node
 */

import http from 'node:http'

import {
  assertSupportedInstance,
  assertSupportedPage,
} from './instanceVersion.ts'

import type { PageOrFrame } from './poll.ts'
import type { AddressInfo } from 'node:net'

let server: http.Server
let body: string | undefined

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === '/jb2/version.txt' && body !== undefined) {
      res.end(body)
    } else {
      res.statusCode = 404
      res.end()
    }
  })
  await new Promise<void>(resolve => server.listen(0, resolve))
})

afterAll(async () => {
  await new Promise(resolve => server.close(resolve))
})

const instance = () =>
  `http://localhost:${(server.address() as AddressInfo).port}/jb2/`

test('a v4 instance is refused, naming its version', async () => {
  body = '4.3.0\n'
  await expect(assertSupportedInstance(instance())).rejects.toThrow(
    /serves JBrowse 4\.3\.0, and @jbrowse\/capture needs v5 or later/,
  )
})

test('an instance given without its trailing slash is still read', async () => {
  body = '4.3.0'
  await expect(
    assertSupportedInstance(instance().replace(/\/$/, '')),
  ).rejects.toThrow(/serves JBrowse 4\.3\.0/)
})

test.each(['5.0.0-beta.8', '5.0.0', '6.1.2'])('%s passes', async version => {
  body = version
  await expect(assertSupportedInstance(instance())).resolves.toBeUndefined()
})

test.each([
  ['no version.txt', undefined],
  ['an index page served in its place', '<!DOCTYPE html><html></html>'],
])('%s cannot be judged and passes', async (_name, served) => {
  body = served
  await expect(assertSupportedInstance(instance())).resolves.toBeUndefined()
})

const pageServing = (served: string | Error) =>
  ({
    url: () => 'https://jbrowse.org/code/jb2/latest/?config=c.json',
    isClosed: () => false,
    browser: () => ({ connected: true }),
    evaluate: () =>
      served instanceof Error
        ? Promise.reject(served)
        : Promise.resolve(served),
  }) as unknown as PageOrFrame

test('an open page serving v4 is refused, naming its url and version', async () => {
  await expect(assertSupportedPage(pageServing('4.3.0\n'))).rejects.toThrow(
    /jb2\/latest\/.* serves JBrowse 4\.3\.0, and @jbrowse\/capture needs v5/,
  )
})

test.each(['5.0.0-beta.25', '', '<!DOCTYPE html><html></html>'])(
  'an open page serving %j passes',
  async served => {
    await expect(
      assertSupportedPage(pageServing(served)),
    ).resolves.toBeUndefined()
  },
)

test('a page that cannot be read mid-navigation cannot be judged and passes', async () => {
  await expect(
    assertSupportedPage(
      pageServing(new Error('Execution context was destroyed')),
    ),
  ).resolves.toBeUndefined()
})
