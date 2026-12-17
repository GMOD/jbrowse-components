import { CachedFilehandle } from '@jbrowse/core/util/io'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import Adapter from './IndexedFastaAdapter.ts'
import configSchema from './configSchema.ts'

afterEach(() => {
  jest.restoreAllMocks()
})

test('adapter can fetch sequence from volvox.fa', async () => {
  const adapter = new Adapter(
    configSchema.create({
      fastaLocation: {
        localPath: require.resolve('../../test_data/volvox.fa'),
        locationType: 'LocalPathLocation',
      },
      faiLocation: {
        localPath: require.resolve('../../test_data/volvox.fa.fai'),
        locationType: 'LocalPathLocation',
      },
      metadataLocation: {
        localPath: require.resolve('../../test_data/hello.txt'),
        locationType: 'LocalPathLocation',
      },
    }),
  )

  const features = adapter.getFeatures({
    refName: 'ctgA',
    start: 0,
    end: 20000,
  })

  const featuresArray = await firstValueFrom(features.pipe(toArray()))
  expect(featuresArray).toMatchSnapshot()

  const features2 = adapter.getFeatures({
    refName: 'ctgA',
    start: 45000,
    end: 55000,
  })

  const featuresArray2 = await firstValueFrom(features2.pipe(toArray()))
  expect(featuresArray2[0]!.get('end')).toBe(50001)

  const features3 = adapter.getFeatures({
    refName: 'ctgC',
    start: 0,
    end: 20000,
  })

  const data = await adapter.getHeader()
  expect(data?.trim()).toBe('hello world')

  const featuresArray3 = await firstValueFrom(features3.pipe(toArray()))
  expect(featuresArray3).toMatchSnapshot()

  // wholly past the end of ctgA (50001bp): no residues, so no feature
  const features4 = adapter.getFeatures({
    refName: 'ctgA',
    start: 60000,
    end: 70000,
  })
  expect(await firstValueFrom(features4.pipe(toArray()))).toEqual([])
})

test('aborting a sequence fetch aborts its FASTA read', async () => {
  const adapter = new Adapter(
    configSchema.create({
      fastaLocation: {
        localPath: require.resolve('../../test_data/volvox.fa'),
        locationType: 'LocalPathLocation',
      },
      faiLocation: {
        localPath: require.resolve('../../test_data/volvox.fa.fai'),
        locationType: 'LocalPathLocation',
      },
    }),
  )
  const caller = new AbortController()
  let readSignal: AbortSignal | undefined
  jest
    .spyOn(CachedFilehandle.prototype, 'read')
    .mockImplementation((_length, _position, opts) => {
      readSignal = opts?.signal
      return new Promise((_resolve, reject) => {
        readSignal?.addEventListener('abort', () => {
          reject(new DOMException('aborted', 'AbortError'))
        })
        caller.abort()
      })
    })

  await expect(
    adapter.getSequence(
      { refName: 'ctgA', start: 0, end: 20000 },
      { signal: caller.signal },
    ),
  ).rejects.toMatchObject({ name: 'AbortError' })
  expect(readSignal?.aborted).toBe(true)
})
