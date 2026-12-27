import { types } from '@jbrowse/mobx-state-tree'

import { createAdapterMetadataFetch } from './adapterMetadata.ts'

test('a display reads its header once, whichever fetch asks, and again after a failure', async () => {
  const call = jest
    .fn()
    .mockRejectedValueOnce(new Error('HTTP 503'))
    .mockResolvedValue('header')
  const Display = types.model({}).volatile(() => ({
    adapterConfig: { type: 'VcfTabixAdapter' },
    rpcSessionId: 'track',
  }))
  const { display } = types
    .model({ display: Display })
    .volatile(() => ({ configuration: {}, rpcManager: { call } }))
    .create({ display: {} })
  await expect(createAdapterMetadataFetch(display)()).rejects.toThrow('503')
  expect(await createAdapterMetadataFetch(display)()).toBe('header')
  expect(await createAdapterMetadataFetch(display)()).toBe('header')
  expect(call).toHaveBeenCalledTimes(2)
})
