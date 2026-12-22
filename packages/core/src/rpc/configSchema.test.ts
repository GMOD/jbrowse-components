import { getSnapshot } from '@jbrowse/mobx-state-tree'

import { readConfObject } from '../configuration/index.ts'
import rpcConfigSchema from './configSchema.ts'

test('defaults strip to an empty snapshot', () => {
  expect(getSnapshot(rpcConfigSchema.create({}))).toEqual({})
})

test('an explicit defaultDriver is retained', () => {
  const config = rpcConfigSchema.create({ defaultDriver: 'WebWorkerRpcDriver' })
  expect(readConfObject(config, 'defaultDriver')).toBe('WebWorkerRpcDriver')
})

test('legacy drivers map is dropped and its workerCount hoisted', () => {
  const config = rpcConfigSchema.create({
    defaultDriver: 'WebWorkerRpcDriver',
    drivers: {
      WebWorkerRpcDriver: { type: 'WebWorkerRpcDriver', workerCount: 4 },
      MainThreadRpcDriver: { type: 'MainThreadRpcDriver' },
    },
  })
  expect(readConfObject(config, 'workerCount')).toBe(4)
  expect(getSnapshot(config)).toEqual({
    defaultDriver: 'WebWorkerRpcDriver',
    workerCount: 4,
  })
})

test('a misspelt setting is named on the console, and a legacy drivers map is not', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  rpcConfigSchema.create({
    drivers: { WebWorkerRpcDriver: { workerCount: 4 } },
  })
  expect(warn).not.toHaveBeenCalled()
  const misspelt: Record<string, unknown> = { workerCout: 3 }
  rpcConfigSchema.create(misspelt)
  expect(warn.mock.calls.flat()).toEqual([
    expect.stringMatching(/^RpcOptions does not declare workerCout/),
  ])
  warn.mockRestore()
})

test('a workerCount written beside a legacy drivers map wins', () => {
  const config = rpcConfigSchema.create({
    workerCount: 2,
    drivers: { WebWorkerRpcDriver: { workerCount: 4 } },
  })
  expect(readConfObject(config, 'workerCount')).toBe(2)
})
