import { waitForAppSettled } from '@jbrowse/browser-test-utils'

import { runAction } from './actions.ts'

import type { Page } from 'puppeteer'

jest.mock('@jbrowse/browser-test-utils', () => ({
  delay: jest.fn(),
  resolveAnchor: jest.fn(),
  waitForAppSettled: jest.fn(),
}))

const settle = jest.mocked(waitForAppSettled)
const page = {} as Page

test('a settle wait that times out fails the step, naming its timeout', async () => {
  settle.mockResolvedValue(false)
  await expect(
    runAction(page, { type: 'waitForAppSettled', timeout: 120000 }),
  ).rejects.toThrow('within 120000ms')
})

test('a settle wait that holds lets the step pass', async () => {
  settle.mockResolvedValue(true)
  await expect(
    runAction(page, { type: 'waitForAppSettled' }),
  ).resolves.toBeUndefined()
  expect(settle).toHaveBeenLastCalledWith(page, {})
})
