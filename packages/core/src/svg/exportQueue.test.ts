import { queueExport } from './exportQueue.ts'

test('aborting a running export rejects it and lets the next export run', async () => {
  const controller = new AbortController()
  const stuck = Promise.withResolvers<string>()
  const started = Promise.withResolvers<void>()
  const first = queueExport(() => {
    started.resolve()
    return stuck.promise
  }, controller.signal)
  const second = queueExport(async () => 'next')
  await started.promise
  controller.abort()

  await expect(first).rejects.toMatchObject({ name: 'AbortError' })
  await expect(second).resolves.toBe('next')
})

test('an export aborted while it waits rejects at once and never starts', async () => {
  const running = Promise.withResolvers<string>()
  const first = queueExport(() => running.promise)
  const controller = new AbortController()
  const work = jest.fn(async () => 'waited')
  const waiting = queueExport(work, controller.signal)
  controller.abort()

  await expect(waiting).rejects.toMatchObject({ name: 'AbortError' })
  running.resolve('first')
  await expect(first).resolves.toBe('first')
  await expect(queueExport(async () => 'after')).resolves.toBe('after')
  expect(work).not.toHaveBeenCalled()
})
