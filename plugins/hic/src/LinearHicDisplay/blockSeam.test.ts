import { getAdapter } from '@jbrowse/core/data_adapters/dataAdapterCache'

import HicAdapter from '../HicAdapter/HicAdapter.ts'
import configSchema from '../HicAdapter/configSchema.ts'
import { executeRenderHicData } from '../RenderHicDataRPC/executeRenderHicData.ts'
import { getInstancePosition } from './components/shaders/hic.iface.generated.ts'
import { createTestEnvironment } from './testEnv.ts'

import type {
  HicDataResult,
  RenderHicDataArgs,
} from '../RenderHicDataRPC/types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'

jest.mock('@jbrowse/core/data_adapters/dataAdapterCache', () => ({
  ...jest.requireActual('@jbrowse/core/data_adapters/dataAdapterCache'),
  getAdapter: jest.fn(),
}))

const HIC = require.resolve('../../../../extra_test_data/test.hic')
const BIN = 2_500_000

function emptyResult(args: RenderHicDataArgs): HicDataResult {
  return {
    instances: new Float32Array(0),
    numContacts: 0,
    minScore: 0,
    maxScore: 0,
    quantileScore: 0,
    quantile: args.quantile,
    binWidth: args.binSize / Math.SQRT2,
    originBp: args.originBp,
    binSize: args.binSize,
    appliedNormalizations: [args.normalization],
    appliedField: 'observed',
    regions: [],
    pairRuns: [],
  }
}

async function fetchArgsOfWideView() {
  jest.useFakeTimers()
  const env = createTestEnvironment({
    assemblyRegions: [
      { assemblyName: 'volvox', refName: '1', start: 0, end: 249_000_000 },
    ],
  })
  env.mockRpcCall.mockImplementation(
    (_sid: string, method: string, args: RenderHicDataArgs) =>
      Promise.resolve(
        method === 'CoreGetInfo'
          ? { norms: ['NONE'], resolutions: [BIN] }
          : emptyResult(args),
      ),
  )
  const { view } = env.createDisplay({
    displayedRegions: [
      { assemblyName: 'volvox', refName: '1', start: 51e6, end: 151e6 },
    ],
  })
  view.setWidth(2400)
  view.showAllRegions()
  await jest.advanceTimersByTimeAsync(1100)
  jest.useRealTimers()
  const call = env.mockRpcCall.mock.calls
    .filter(c => c[1] === 'RenderHicData')
    .at(-1)!
  return {
    blockCount: view.staticBlocks.contentBlocks.length,
    args: call[2] as RenderHicDataArgs,
  }
}

function positionCounts(d: HicDataResult) {
  const seen = new Map<string, number>()
  for (let i = 0; i < d.numContacts; i++) {
    const key = [0, 1]
      .map(axis => Math.round(getInstancePosition(d.instances, i, axis)))
      .join(',')
    seen.set(key, (seen.get(key) ?? 0) + 1)
  }
  return [...seen.values()]
}

test('a displayed region cut into several static blocks fetches and draws each bin once', async () => {
  const { blockCount, args } = await fetchArgsOfWideView()
  expect(blockCount).toBeGreaterThan(1)

  jest.mocked(getAdapter).mockResolvedValue({
    dataAdapter: new HicAdapter(
      configSchema.create({
        hicLocation: { localPath: HIC, locationType: 'LocalPathLocation' },
      }),
    ),
  } as unknown as Awaited<ReturnType<typeof getAdapter>>)
  const out = await executeRenderHicData({
    pluginManager: {} as PluginManager,
    args: { ...args, sessionId: 'test', normalization: 'NONE' },
  })
  const counts = positionCounts(
    (out as unknown as { value: HicDataResult }).value,
  )
  expect(counts.length).toBeGreaterThan(0)
  expect(counts.filter(n => n > 1)).toEqual([])
  expect(args.regions).toHaveLength(1)
})
