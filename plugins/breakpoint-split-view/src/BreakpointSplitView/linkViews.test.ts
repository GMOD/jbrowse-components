import { createTestSession } from '@jbrowse/web/testUtils'
import { waitFor } from '@testing-library/react'
import { autorun } from 'mobx'

import type { BreakpointViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const REGION = {
  assemblyName: 'volvox',
  refName: 'ctgA',
  start: 0,
  end: 50_000,
}

async function linkedPair() {
  const view = (await createTestSession().launchView('BreakpointSplitView', {
    linkViews: true,
    views: [
      { type: 'LinearGenomeView', displayedRegions: [REGION] },
      { type: 'LinearGenomeView', displayedRegions: [REGION] },
    ],
  })) as BreakpointViewModel
  for (const [i, v] of view.views.entries()) {
    v.setWidth(800)
    v.setWindow(8000, 10_000 + i * 20_000)
  }
  return view.views
}

function bpUnder(v: { windowStartBp: number; bpPerPx: number }, px: number) {
  return v.windowStartBp + px * v.bpPerPx
}

test('a cursor-anchored zoom zooms every linked view about the same pixel', async () => {
  const [a, b] = await linkedPair()
  const anchor = bpUnder(b!, 100)
  a!.zoomTo(a!.bpPerPx / 2, 100)
  expect(b!.bpPerPx).toBe(a!.bpPerPx)
  expect(bpUnder(b!, 100)).toBeCloseTo(anchor)
})

function spendMs(ms: number) {
  const end = performance.now() + ms
  while (performance.now() < end) {
    // a row's repaint
  }
}

test('a pan interrupted by another keeps linked views the same distance apart', async () => {
  const [a, b] = await linkedPair()
  const [startA, startB] = [a!.windowStartBp, b!.windowStartBp]
  const dispose = autorun(() => {
    spendMs(a!.windowStartBp ? 5 : 0)
  })
  a!.slide(0.5)
  await waitFor(() => {
    expect(a!.windowStartBp).toBeGreaterThan(startA + 1000)
  })
  expect(b!.windowStartBp - startB).toBeCloseTo(a!.windowStartBp - startA)
  const interruptedAt = a!.windowStartBp
  a!.slide(0.5)
  await waitFor(() => {
    expect(a!.windowStartBp).toBeCloseTo(interruptedAt + 4000)
  })
  expect(b!.windowStartBp - startB).toBeCloseTo(a!.windowStartBp - startA)
  dispose()
})

test('a pan of a second linked view takes over from the first', async () => {
  const [a, b] = await linkedPair()
  const [startA, startB] = [a!.windowStartBp, b!.windowStartBp]
  a!.slide(0.5)
  await waitFor(() => {
    expect(a!.windowStartBp).toBeGreaterThan(startA + 1000)
  })
  const interruptedAt = b!.windowStartBp
  b!.slide(0.5)
  await waitFor(() => {
    expect(b!.windowStartBp).toBeCloseTo(interruptedAt + 4000)
  })
  expect(b!.windowStartBp - startB).toBeCloseTo(a!.windowStartBp - startA)
})

test('a zoom of a second linked view takes over from the first', async () => {
  const [a, b] = await linkedPair()
  const start = a!.bpPerPx
  a!.zoom(start / 2)
  await waitFor(() => {
    expect(a!.bpPerPx).toBeLessThan(start)
  })
  b!.zoom(start * 2)
  await waitFor(() => {
    expect(b!.bpPerPx).toBeCloseTo(start * 2)
  })
  expect(a!.bpPerPx).toBeCloseTo(start * 2)
})

async function unlinkedPair(ends: number[]) {
  const view = (await createTestSession().launchView('BreakpointSplitView', {
    views: ends.map(end => ({
      type: 'LinearGenomeView',
      displayedRegions: [{ ...REGION, end }],
    })),
  })) as BreakpointViewModel
  for (const v of view.views) {
    v.setWidth(800)
  }
  return { view, a: view.views[0], b: view.views[1] }
}

test('Square view squares a row too short to reach the coarsest scale', async () => {
  const { view, a, b } = await unlinkedPair([50_000, 5000])
  a!.setWindow(40_000, 0)
  b!.setWindow(800, 0)
  view.squareView()
  expect(b!.bpPerPx).toBeCloseTo(b!.maxBpPerPx)
  expect(a!.bpPerPx).toBeCloseTo(b!.bpPerPx)
})

test('Square view puts every row on the coarsest scale, each about its center', async () => {
  const { view, a, b } = await unlinkedPair([50_000, 50_000])
  a!.setWindow(800, 20_000)
  b!.setWindow(16_000, 10_000)
  const centerA = bpUnder(a!, 400)

  view.squareView()

  expect(a!.bpPerPx).toBeCloseTo(20)
  expect(bpUnder(a!, 400)).toBeCloseTo(centerA)
  expect(b!.windowStartBp).toBeCloseTo(10_000)
  expect(b!.bpPerPx).toBeCloseTo(20)
})
