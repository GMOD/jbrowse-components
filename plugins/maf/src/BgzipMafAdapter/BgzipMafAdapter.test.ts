import { isAbortException } from '@jbrowse/core/util/aborting'

import { readUnderAbort } from '../util/parsedBlocks.fixture.ts'
import BgzipMafAdapter from './BgzipMafAdapter.ts'
import configSchema from './configSchema.ts'

// The parse is synchronous, so a cancel is heard at the read's awaits and not
// between blocks.
describe('a cancelled MAF read', () => {
  const local = (name: string) => ({
    localPath: require.resolve(`../../test_data/${name}`),
    locationType: 'LocalPathLocation',
  })
  const adapter = () =>
    new BgzipMafAdapter(
      configSchema.create({
        mafGzLocation: local('stanzas.maf.gz'),
        taiLocation: local('stanzas.maf.gz.tai'),
      }),
    )
  const query = { assemblyName: 'test', refName: 'chr1', start: 0, end: 5000 }

  test('reads its blocks when nothing aborts', async () => {
    const { ids, error } = await readUnderAbort(adapter(), query)
    expect(error).toBeUndefined()
    expect(ids).toHaveLength(4)
  })

  test('rejects an already-aborted signal before parsing a block', async () => {
    const { ids, error } = await readUnderAbort(adapter(), query, 'before')
    expect(isAbortException(error)).toBe(true)
    expect(ids).toEqual([])
  })

  test('rejects a signal aborted during the unzip with no blocks', async () => {
    const { ids, error } = await readUnderAbort(adapter(), query, 'atUnzip')
    expect(isAbortException(error)).toBe(true)
    expect(ids).toEqual([])
  })
})
