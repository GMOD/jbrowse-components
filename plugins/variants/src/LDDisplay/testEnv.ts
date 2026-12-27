import { waitFor } from '@testing-library/react'

import { createDisplayTestEnvironment } from '../shared/testEnv.ts'
import ldDisplayConfigSchema from './configSchemaLDTrack.ts'
import stateModelFactory from './model.ts'

import type { LDDataResult } from '../RenderLDDataRPC/types.ts'
import type { LDDisplayModel } from './model.ts'

export function createTestEnvironment({
  displayConfig,
  extraAssemblyNames,
}: {
  displayConfig?: Record<string, unknown>
  extraAssemblyNames?: string[]
} = {}) {
  const configSchema = ldDisplayConfigSchema()
  return createDisplayTestEnvironment<LDDisplayModel>({
    trackType: 'LDTrack',
    displayName: 'LDTrackDisplay',
    configSchema,
    stateModel: stateModelFactory(configSchema),
    displayConfig,
    extraAssemblyNames,
  })
}

/**
 * Wait for the installed fetch autorun to answer what is on screen: one more
 * RPC than has been made so far, and then its commit.
 */
export async function awaitFetch(
  mockRpcCall: jest.Mock,
  display: { isLoading: boolean },
) {
  const before = mockRpcCall.mock.calls.length
  await waitFor(
    () => {
      expect(mockRpcCall.mock.calls.length).toBeGreaterThan(before)
    },
    { timeout: 3000 },
  )
  await waitFor(() => {
    expect(display.isLoading).toBe(false)
  })
}

// A worker result for `count` evenly spaced SNPs, laid out the way the worker
// does: uniform columns of `uniformW` in the un-rotated frame, with the
// boundaries array the renderers and the hit test walk.
export function ldData(
  count: number,
  widthBp: number,
  overrides?: Partial<LDDataResult>,
): LDDataResult {
  const uniformW = widthBp / (count * Math.SQRT2)
  return {
    snps: Array.from({ length: count }, (_, i) => ({
      id: `rs${i}`,
      refName: 'ctgA',
      start: i * 1000,
      end: i * 1000 + 1,
    })),
    ldValues: Float32Array.from(
      { length: (count * (count - 1)) / 2 },
      (_, i) => i / 10,
    ),
    boundaries: Float32Array.from(
      { length: count + 1 },
      (_, i) => i * uniformW,
    ),
    band: 1_000_000,
    uniformW,
    originBp: 0,
    appliedLayout: 'columns',
    appliedField: 'r2',
    hasR2: true,
    hasDprime: true,
    ...overrides,
  }
}

export type TestRegion =
  | { count: number; overrides?: Partial<LDDataResult> }
  | { result: LDDataResult }

export function createLoadedDisplay({
  config,
  region,
  zoomedOut = false,
}: {
  config?: Record<string, unknown>
  region?: TestRegion
  zoomedOut?: boolean
} = {}) {
  const created = createTestEnvironment({
    displayConfig: config,
  }).createDisplay()
  const { display, view } = created
  if (zoomedOut) {
    view.zoomTo(view.maxBpPerPx)
    view.scrollTo(view.minOffset)
  }
  if (region) {
    display.setRpcData(
      'result' in region
        ? region.result
        : ldData(
            region.count,
            view.dynamicBlocks.totalWidthPxWithoutBorders * view.bpPerPx,
            {
              originBp: view.dynamicBlocks.contentBlocks[0]?.start ?? 0,
              ...region.overrides,
            },
          ),
    )
  }
  return created
}
