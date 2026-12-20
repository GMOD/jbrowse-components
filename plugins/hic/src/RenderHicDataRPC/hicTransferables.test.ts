import { getAdapter } from '@jbrowse/core/data_adapters/dataAdapterCache'

import { toContacts } from './contacts.fixture.ts'
import { executeRenderHicData } from './executeRenderHicData.ts'

import type { MultiRegionContacts } from '../HicAdapter/HicAdapter.ts'
import type { HicColorField } from '../LinearHicDisplay/hicColorConfigSchema.ts'
import type { HicDataResult } from './types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { RpcResult } from '@jbrowse/core/util/librpc'

jest.mock('@jbrowse/core/data_adapters/dataAdapterCache', () => ({
  getAdapter: jest.fn(),
}))

async function render(contacts: MultiRegionContacts, field: HicColorField) {
  jest.mocked(getAdapter).mockResolvedValue({
    dataAdapter: {
      getMultiRegionContactRecords: () => Promise.resolve(contacts),
    },
  } as unknown as Awaited<ReturnType<typeof getAdapter>>)
  return await executeRenderHicData({
    pluginManager: {} as PluginManager,
    args: {
      sessionId: 'test',
      adapterConfig: {},
      regions: [
        { refName: 'a', start: 0, end: 1000, assemblyName: 'a' },
        { refName: 'b', start: 0, end: 1000, assemblyName: 'a' },
      ],
      axisBlocks: [
        { refName: 'a', offsetBp: 0 },
        { refName: 'b', offsetBp: 1000 },
      ],
      originBp: 0,
      binSize: 10,
      normalization: 'KR',
      field,
      quantile: 0.95,
    },
  })
}

// What postMessage does to a reply's transfer list. A buffer an earlier reply
// already moved throws here as it does there.
function post({ transferables }: RpcResult) {
  for (const buffer of transferables) {
    ;(buffer as ArrayBuffer).transfer()
  }
}

// Fresh per call, as `getExpectedValues` reads them: an intra pair's vector
// is a buffer to move, an inter pair's average is not. Two runs share the
// intra one, which the list must name once.
function overExpected() {
  const contacts = toContacts([
    { bin1: 0, bin2: 0, counts: 16, region1Idx: 0, region2Idx: 0 },
    { bin1: 5, bin2: 5, counts: 2, region1Idx: 0, region2Idx: 1 },
    { bin1: 7, bin2: 8, counts: 9, region1Idx: 1, region2Idx: 1 },
  ])
  const intra = {
    kind: 'intra' as const,
    firstDistance: 0,
    values: Float64Array.of(8, 4),
  }
  contacts.pairs[0]!.expected = intra
  contacts.pairs[1]!.expected = { kind: 'inter', average: 0.5 }
  contacts.pairs[2]!.expected = intra
  return contacts
}

function overControl() {
  const contacts = toContacts([
    { bin1: 0, bin2: 0, counts: 9, region1Idx: 0, region2Idx: 0 },
  ])
  contacts.pairs[0]!.control = {
    counts: Float32Array.of(4),
    depth: 1,
    controlDepth: 1,
    contactsPerCount: 1,
    controlContactsPerCount: 1,
  }
  return contacts
}

// The shape of the hg002_haplotypes incident: a buffer shared across calls (a
// module-level empty) is moved by the first reply and breaks the next
test('consecutive replies, empty ones included, each transfer only their own buffers', async () => {
  const empty = () => toContacts([])
  post(await render(empty(), 'observed/expected'))
  post(await render(empty(), 'observed/expected'))

  const ratio = await render(overExpected(), 'observed/expected')
  const [intra, inter] = ratio.value.pairRuns.map(run => run.expected)
  expect(inter).toEqual({ kind: 'inter', average: 0.5 })
  expect(ratio.transferables).toEqual([
    ratio.value.instances.buffer,
    intra?.kind === 'intra' && intra.values.buffer,
  ])
  post(ratio)

  const control = await render(overControl(), 'observed/control')
  expect(control.transferables).toHaveLength(3)
  post(control)

  post(await render(empty(), 'observed/control'))
})
