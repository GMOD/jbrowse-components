import type { Browser, Page } from 'puppeteer'

export interface TestCase {
  name: string
  fn: (page: Page, browser?: Browser) => Promise<void>
  requiresRemote?: boolean
  requiresAuth?: boolean
}

export interface TestSuite {
  name: string
  tests: TestCase[]
  // run once, before any backend renders, when the suite is selected
  setup?: () => Promise<void>
  requiresAuth?: boolean
  requiresRemote?: boolean
}
