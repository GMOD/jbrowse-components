import { reaction } from 'mobx'

import { REGION, createLoadedDisplay, features } from './testEnv.ts'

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
