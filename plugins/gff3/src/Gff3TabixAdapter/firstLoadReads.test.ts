import { TabixIndexedFile } from '@gmod/tabix'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import Adapter from './Gff3TabixAdapter.ts'
import configSchema from './configSchema.ts'

const reads: { event: 'start' | 'end'; position: number }[] = []

jest.mock('@jbrowse/core/util/io', () => {
  const actual = jest.requireActual('@jbrowse/core/util/io')
  return {
    ...actual,
    openLocation: (location: unknown) => {
      const file = actual.openLocation(location)
      return {
        read: async (length: number, position: number, opts: unknown) => {
          reads.push({ event: 'start', position })
          await new Promise(resolve => setTimeout(resolve, 30))
          const buf = await file.read(length, position, opts)
          reads.push({ event: 'end', position })
          return buf
        },
        readFile: (opts: unknown) => file.readFile(opts),
        stat: () => file.stat(),
        close: () => file.close(),
      }
    },
  }
})

// Features need no header read, and a line declaring the sequence circular is
// among the region's own: a cold load is the region's read alone.
test('the first load reads the region and nothing else', async () => {
  const dir = '../../../../test_data/dog10k/omia_dog_variants.gff3.gz'
  const adapter = new Adapter(
    configSchema.create({
      gffGzLocation: {
        localPath: require.resolve(dir),
        locationType: 'LocalPathLocation',
      },
      index: {
        location: {
          localPath: require.resolve(`${dir}.csi`),
          locationType: 'LocalPathLocation',
        },
      },
    }),
  )
  const features = await firstValueFrom(
    adapter
      .getFeatures({
        assemblyName: 'dog',
        refName: 'chr1',
        start: 40000000,
        end: 90000000,
      })
      .pipe(toArray()),
  )
  expect(features.length).toBeGreaterThan(0)
  expect(reads.map(r => r.event)).toEqual(['start', 'end'])
})

test('no query reads the first base of its sequence to learn if it is circular', async () => {
  const getLines = jest.spyOn(TabixIndexedFile.prototype, 'getLines')
  const dir = '../test_data/origin_spanning.gff3.gz'
  const adapter = new Adapter(
    configSchema.create({
      gffGzLocation: {
        localPath: require.resolve(dir),
        locationType: 'LocalPathLocation',
      },
      index: {
        location: {
          localPath: require.resolve(`${dir}.tbi`),
          locationType: 'LocalPathLocation',
        },
      },
    }),
  )
  const spansRead = async (refName: string) => {
    getLines.mockClear()
    await firstValueFrom(
      adapter
        .getFeatures({ assemblyName: 'p', refName, start: 400, end: 600 })
        .pipe(toArray()),
    )
    return getLines.mock.calls.map(([, start, end]) => [start, end])
  }
  expect(await spansRead('pLinear')).toEqual([[400, 600]])
  // a circular sequence is read at its last base, then either side of it for the
  // rest of the genes crossing the origin
  expect(await spansRead('pTest')).toEqual([
    [400, 600],
    [999, 1000],
    [899, 999],
    [1000, 1150],
  ])
  getLines.mockRestore()
})
