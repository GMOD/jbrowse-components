import { sequenceRegions } from './assembly.ts'
import { tablesPluginManager } from './index.ts'

test('resolves an assembly whose sequence is written inline', async () => {
  const regions = await sequenceRegions(tablesPluginManager(), {
    type: 'FromConfigSequenceAdapter',
    features: [
      { uniqueId: 'a', refName: 'ctgA', start: 0, end: 10, seq: 'ACGTACGTAC' },
    ],
  })
  expect(regions).toEqual([{ refName: 'ctgA', start: 0, end: 10 }])
})
