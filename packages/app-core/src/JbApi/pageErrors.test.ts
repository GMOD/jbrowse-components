import { autorun, observable, runInAction } from 'mobx'

import { drainPageErrors, watchPageErrors } from './pageErrors.ts'

beforeAll(() => {
  watchPageErrors()
})

beforeEach(() => {
  drainPageErrors()
})

afterEach(() => {
  jest.useRealTimers()
})

function raise(type: string, init: Record<string, unknown>) {
  window.dispatchEvent(Object.assign(new Event(type), init))
}

it('carries an uncaught error', () => {
  raise('error', { error: new TypeError('x is not a function') })
  expect(drainPageErrors()).toMatchObject([
    { source: 'uncaught', message: 'TypeError: x is not a function', count: 1 },
  ])
})

it('falls back to the message when there is no error object', () => {
  raise('error', { message: 'Script error.' })
  expect(drainPageErrors()).toMatchObject([
    { source: 'uncaught', message: 'Script error.' },
  ])
})

it('carries a rejection nobody awaited', () => {
  raise('unhandledrejection', { reason: new Error('fetch failed') })
  expect(drainPageErrors()).toMatchObject([
    { source: 'unhandledRejection', message: 'Error: fetch failed' },
  ])
})

// the console.error is mobx's own report of the reaction's throw
it('carries a reaction throw', () => {
  const box = observable.box(0)
  const dispose = autorun(() => {
    if (box.get() > 0) {
      throw new Error('the reaction died')
    }
  })
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
  runInAction(() => {
    box.set(1)
  })
  spy.mockRestore()
  dispose()
  expect(drainPageErrors()).toMatchObject([
    { source: 'reaction', message: 'Error: the reaction died' },
  ])
})

it('delivers each one once', () => {
  raise('error', { error: new Error('a') })
  expect(drainPageErrors()).toHaveLength(1)
  expect(drainPageErrors()).toEqual([])
})

it('keeps the newest entries and leads with how many it dropped', () => {
  for (let i = 0; i < 25; i++) {
    raise('error', { error: new Error(`e${i}`) })
  }
  const drained = drainPageErrors()
  expect(drained).toHaveLength(21)
  expect(drained[0]).toMatchObject({
    source: 'dropped',
    message: '5 earlier page error(s) dropped',
  })
  expect(drained[1]!.message).toBe('Error: e5')
  expect(drained.at(-1)!.message).toBe('Error: e24')
})

it('counts every occurrence of a folded entry it evicts', () => {
  for (let i = 0; i < 3; i++) {
    raise('error', { error: new Error('folded') })
  }
  for (let i = 0; i < 20; i++) {
    raise('error', { error: new Error(`e${i}`) })
  }
  const drained = drainPageErrors()
  expect(drained).toHaveLength(21)
  expect(drained[0]).toEqual({
    source: 'dropped',
    message: '3 earlier page error(s) dropped',
  })
})

it('keeps a repeat that fired again just now over older entries', () => {
  raise('error', { error: new Error('A') })
  for (let i = 0; i < 19; i++) {
    raise('error', { error: new Error(`B${i}`) })
  }
  raise('error', { error: new Error('A') })
  raise('error', { error: new Error('C') })
  const drained = drainPageErrors()
  expect(drained[0]).toEqual({
    source: 'dropped',
    message: '1 earlier page error(s) dropped',
  })
  expect(drained.slice(-2)).toMatchObject([
    { message: 'Error: A', count: 2 },
    { message: 'Error: C', count: 1 },
  ])
  expect(drained[1]!.message).toBe('Error: B1')
})

it('folds a repeat into one entry, so a cascade keeps its first cause', () => {
  raise('error', { error: new Error('the cause') })
  for (let i = 0; i < 50; i++) {
    raise('error', { error: new Error('every frame') })
  }
  expect(drainPageErrors()).toMatchObject([
    { message: 'Error: the cause', count: 1 },
    { message: 'Error: every frame', count: 50 },
  ])
})

it('reports how long ago each entry last fired', () => {
  jest.useFakeTimers()
  raise('error', { error: new Error('before the agent arrived') })
  jest.advanceTimersByTime(60_000)
  raise('error', { error: new Error('just now') })
  expect(drainPageErrors()).toMatchObject([
    { message: 'Error: before the agent arrived', ageMs: 60_000 },
    { message: 'Error: just now', ageMs: 0 },
  ])
})

it('clips a long message', () => {
  raise('error', { error: new Error('y'.repeat(2000)) })
  expect(drainPageErrors()[0]!.message.length).toBeLessThan(520)
})
