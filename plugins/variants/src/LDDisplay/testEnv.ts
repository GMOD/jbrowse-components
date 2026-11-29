import { waitFor } from '@testing-library/react'

import { createDisplayTestEnvironment } from '../shared/testEnv.ts'
import ldDisplayConfigSchema from './configSchemaLDTrack.ts'
import stateModelFactory from './model.ts'

import type { LDDataResult } from '../RenderLDDataRPC/types.ts'
import type { LDDisplayModel } from './model.ts'

export function createTestEnvironment({
  displayConfig,
}: { displayConfig?: Record<string, unknown> } = {}) {
  const configSchema = ldDisplayConfigSchema()
  return createDisplayTestEnvironment<LDDisplayModel>({
    trackType: 'LDTrack',
    displayName: 'LDTrackDisplay',
    configSchema,
    stateModel: stateModelFactory(configSchema),
    displayConfig,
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

export type TestRegion = { count?: number } & Partial<LDDataResult>

// A display stood up from data: `config` is the display's config as a user
// writes it, `region` is what the fetch of the one displayed region answered
// (`count` evenly spaced SNPs across the view, any other field of the result
// overriding), and `view` is the scale and scroll (`zoomedOut` shrinks the
// region to less than the viewport, which centers it and leaves a gap to its
// left, the only state the view scrolls left of the start).
export function createLoadedDisplay({
  config,
  region,
  view: viewState = {},
}: {
  config?: Record<string, unknown>
  region?: TestRegion
  view?: { bpPerPx?: number; zoomedOut?: boolean }
} = {}) {
  const created = createTestEnvironment({
    displayConfig: config,
  }).createDisplay()
  const { display, view } = created
  const { bpPerPx = 10, zoomedOut = false } = viewState
  view.zoomTo(zoomedOut ? view.maxBpPerPx : bpPerPx)
  view.scrollTo(zoomedOut ? view.minOffset : 0)
  const width = view.dynamicBlocks.totalWidthPxWithoutBorders
  if (region) {
    const { count = 0, ...overrides } = region
    display.setRpcData(
      ldData(count, width * view.bpPerPx, {
        originBp: view.dynamicBlocks.contentBlocks[0]?.start ?? 0,
        ...overrides,
      }),
    )
  }
  return { ...created, width }
}
