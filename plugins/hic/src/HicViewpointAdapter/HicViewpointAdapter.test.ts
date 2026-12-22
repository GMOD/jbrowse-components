import { HicFile } from '@gmod/hic'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import HicAdapter from '../HicAdapter/HicAdapter.ts'
import hicConfigSchema from '../HicAdapter/configSchema.ts'
import HicViewpointAdapter from './HicViewpointAdapter.ts'
import configSchema from './configSchema.ts'

const HIC = require.resolve('../../../../extra_test_data/test.hic')
const hicLocation = { localPath: HIC, locationType: 'LocalPathLocation' }
const BIN = 2_500_000

function adapterOf(config: Record<string, unknown>) {
  const matrix = new HicAdapter(hicConfigSchema.create({ hicLocation }))
  return new HicViewpointAdapter(
    configSchema.create({ hicLocation, ...config }),
    () => Promise.resolve({ dataAdapter: matrix, sessionIds: new Set() }),
  )
}

async function scoresOf(
  config: Record<string, unknown>,
  refName: string,
  opts?: { bpPerPx: number; resolution?: number },
) {
  const features = await firstValueFrom(
    adapterOf(config)
      .getFeatures(
        { assemblyName: 'hg19', refName, start: 0, end: 200_000_000 },
        opts,
      )
      .pipe(toArray()),
  )
  return features.map(f => [f.get('start'), f.get('end'), f.get('score')])
}

/** The matrix's own counts of one bin of `chr` with every bin of `other`. */
async function row(chr: string, bin: number, other: string) {
  const { records } = await new HicFile({ path: HIC }).getContactRecords(
    'NONE',
    { chr, start: bin * BIN, end: (bin + 1) * BIN },
    { chr: other, start: 0, end: 200_000_000 },
    BIN,
    { bothOrientations: true },
  )
  return new Map(Array.from(records.bin2, (b, i) => [b, records.counts[i]!]))
}

const RAW = { normalization: 'NONE', binSize: BIN }

test('scores each bin by its contacts with the viewpoint, on both sides of it', async () => {
  const scores = await scoresOf(
    { ...RAW, viewpoint: '4:100,000,001-102,500,000' },
    '4',
  )
  const want = await row('4', 40, '4')
  expect(new Map(scores.map(([s, , score]) => [s! / BIN, score]))).toEqual(want)
  const starts = scores.map(([s]) => s!)
  expect(starts).toEqual([...starts].sort((a, b) => a - b))
  expect(starts.some(s => s < 100_000_000)).toBe(true)
  expect(starts.some(s => s > 102_500_000)).toBe(true)
})

test('a viewpoint over two bins adds them up, and reads another chromosome', async () => {
  const scores = await scoresOf(
    { ...RAW, viewpoint: '4:100,000,001-105,000,000' },
    '6',
  )
  const [a, b] = await Promise.all([row('4', 40, '6'), row('4', 41, '6')])
  expect(scores.length).toBeGreaterThan(0)
  for (const [start, , score] of scores) {
    const bin = start! / BIN
    expect(score).toBe((a.get(bin) ?? 0) + (b.get(bin) ?? 0))
  }
})

test('contacts per billion divide by the library total', async () => {
  const viewpoint = '4:100,000,001-102,500,000'
  const total = await new HicFile({ path: HIC }).getTotalContacts()
  const raw = await scoresOf({ ...RAW, viewpoint }, '4')
  const scaled = await scoresOf(
    { ...RAW, viewpoint, unit: 'contactsPerBillion' },
    '4',
  )
  expect(scaled[0]![2]).toBeCloseTo((raw[0]![2]! * 1e9) / total!, 3)
})

test('an unset binSize follows the zoom, and the zoom range says how far it serves', async () => {
  const viewpoint = '4:100,000,001-102,500,000'
  const adapter = adapterOf({ viewpoint })
  const near = await adapter.getZoomRange({ bpPerPx: 1000 })
  expect(near?.minBpPerPx).toBe(0)
  const far = await adapter.getZoomRange({ bpPerPx: near!.maxBpPerPx })
  expect(far?.minBpPerPx).toBe(near!.maxBpPerPx)
  const width = (rows: unknown[][]) => Number(rows[0]![1]) - Number(rows[0]![0])
  const fine = await scoresOf({ viewpoint }, '4', { bpPerPx: 1000 })
  const coarse = await scoresOf(
    { viewpoint },
    '4',
    far && { bpPerPx: far.minBpPerPx },
  )
  expect(width(coarse)).toBeGreaterThan(width(fine))
  expect(
    await adapterOf({ ...RAW, viewpoint }).getZoomRange({ bpPerPx: 1 }),
  ).toBeUndefined()
})

test.each([
  [
    { ...RAW, viewpoint: 'chr4:1-100' },
    /unknown reference sequence name.*chr4.*the file's chromosomes are/,
  ],
  [{ ...RAW, viewpoint: '4' }, /"4" needs a start and an end/],
  [{ ...RAW, viewpoint: '4:999,000,001-999,100,000' }, /past the end of 4/],
  [{ ...RAW, viewpoint: 'ALL:1-3,000,000' }, /unknown reference sequence/],
  [{ viewpoint: '4:1-100', binSize: 7 }, /no 7 bp bins, only/],
  [{ viewpoint: '4:1-100' }, /binSize: unset, it follows the zoom/],
])('%j says what is wrong', async (config, message) => {
  await expect(scoresOf(config, '4')).rejects.toThrow(message)
})

test('a chromosome the file lacks has no contacts', async () => {
  expect(
    await scoresOf({ ...RAW, viewpoint: '4:1-2,500,000' }, 'chrUn'),
  ).toEqual([])
})

// test.hic has no SCALE vector for chrY
test('each feature names the normalization its chromosome got', async () => {
  const adapter = adapterOf({
    viewpoint: '22:20,000,001-22,500,000',
    normalization: 'SCALE',
    binSize: BIN,
  })
  const applied = await Promise.all(
    ['22', 'Y'].map(async refName => {
      const features = await firstValueFrom(
        adapter
          .getFeatures({ assemblyName: 'hg19', refName, start: 0, end: 5e7 })
          .pipe(toArray()),
      )
      return new Set(features.map(f => f.get('normalization')))
    }),
  )
  expect(applied).toEqual([new Set(['SCALE']), new Set(['NONE'])])
})
