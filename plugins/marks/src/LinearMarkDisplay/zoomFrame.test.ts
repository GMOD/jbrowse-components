import { reaction } from 'mobx'

import { AUTO_BIN_KEY_STEP } from './autoBin.ts'
import {
  REGION,
  createLoadedDisplay,
  features,
  workerResult,
} from './testEnv.ts'

function countedOverAZoom(marks: Record<string, unknown>[], zoomBy: number) {
  const { display, view } = createLoadedDisplay({
    config: { marks },
    regions: [
      { ...REGION, features: features([{ start: 100, end: 200, score: 1 }]) },
    ],
  })
  const changes = { layerRequests: 0, skippedFeatures: 0 }
  const disposers = [
    reaction(
      () => display.layerRequests,
      () => {
        changes.layerRequests++
      },
    ),
    reaction(
      () => display.skippedFeatures,
      () => {
        changes.skippedFeatures++
      },
    ),
  ]
  const from = view.bpPerPx
  for (let i = 0; i < 10; i++) {
    view.zoomTo(view.bpPerPx / zoomBy)
  }
  for (const dispose of disposers) {
    dispose()
  }
  expect(view.bpPerPx).toBeLessThan(from)
  return changes
}

// `ScorePlotBody` reads both, so a fresh object per frame renders the plot's
// body, tooltip and corner indicators on every frame of the gesture.
test('a zoom that moves no bin hands back the same requests', () => {
  expect(
    countedOverAZoom(
      [{ mark: 'link', transform: [{ type: 'mate' }] }, { mark: 'rect' }],
      1.05,
    ),
  ).toEqual({ layerRequests: 0, skippedFeatures: 0 })
})

test('a zoom past an auto bin step asks for the narrower bin', () => {
  const { layerRequests } = countedOverAZoom(
    [
      {
        mark: 'rect',
        transform: [{ type: 'bin', step: 'auto' }, { type: 'aggregate' }],
      },
    ],
    2,
  )
  expect(layerRequests).toBeGreaterThan(0)
})

const AUTO_BIN_MARKS = [
  {
    mark: 'bar',
    transform: [
      { type: 'bin', step: 'auto' },
      { type: 'aggregate', ops: [{ op: 'count' }] },
    ],
    encoding: { y: 'count' },
  },
]

// A region loaded whole, stamped at `bpPerPx`: nothing but the zoom can go on
// to make it stale.
function loadedAt(bpPerPx: number) {
  const { display, view } = createLoadedDisplay({
    config: { marks: AUTO_BIN_MARKS },
  })
  view.zoomTo(bpPerPx)
  const feats = features([{ start: 100, end: 200, score: 1 }])
  display.setRpcData(0, workerResult(display, feats), REGION)
  return { display, view }
}

function binStepOf(request: { layers: { transform?: unknown[] }[] }) {
  return (request.layers[0]!.transform![0] as { step: number }).step
}

// The scrim and the cancel both read the settings tier, which the 1/2/5 rung
// the reader crosses must stay out of: ADR-117 counts 11 rungs over a 1 to
// 1600 bp/px sweep, and a 2x wheel zoom crosses one or two of them.
test('a zoom across an auto bin rung refetches with the held plot still drawn', () => {
  const { display, view } = loadedAt(1)
  const settings = display.settingsFetchInputs
  expect(binStepOf(display.plotRequest())).toBe(5)

  view.zoomTo(2)

  expect(binStepOf(display.plotRequest())).toBe(10)
  expect(display.settingsFetchInputs).toEqual(settings)
  expect(display.staleSettingsDrawn).toBe(false)
  expect(display.isCacheValid(0)).toBe(false)
})

test('a settings change on the same plot does raise the scrim', () => {
  const { display } = loadedAt(1)
  const settings = display.settingsFetchInputs

  display.facetByField('name')

  expect(display.settingsFetchInputs).not.toEqual(settings)
  expect(display.staleSettingsDrawn).toBe(true)
  expect(display.isCacheValid(0)).toBe(false)
})

test('a zoom inside an auto bin rung refetches nothing', () => {
  const { display, view } = loadedAt(1)

  view.zoomTo(1.2)

  expect(binStepOf(display.plotRequest())).toBe(5)
  expect(display.isCacheValid(0)).toBe(true)
})

// The key is never what the worker runs: a bin of `AUTO_BIN_KEY_STEP` would
// bin into nothing at all.
test('the fetch sends the width the zoom resolved, not the key’s', () => {
  const { display } = loadedAt(2)

  expect(binStepOf(display.fetchArgs())).toBe(10)
  expect(binStepOf(display.rpcProps())).toBe(AUTO_BIN_KEY_STEP)
})
