import { withRegionsRearranged } from '@jbrowse/core/util/Base1DUtils'
import { autorun } from 'mobx'

import { Dotplot1DView } from './1dview.ts'

// 1000bp of content in a 500px view. At bpPerPx=4 the content is 250px — half
// the view — which is the regime the offset bounds used to special-case.
function setup(bpPerPx: number) {
  const view = Dotplot1DView.create({
    bpPerPx,
    offsetPx: 0,
    displayedRegions: [
      { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  view.setVolatileWidth(500)
  return view
}

// screen px of a genomic coordinate on this axis
function locusPx(view: ReturnType<typeof setup>, coord: number) {
  return coord / view.bpPerPx - view.offsetPx
}

test('offset bounds stay open when content is narrower than the view', () => {
  const view = setup(4)
  expect(view.displayedRegionsTotalPx).toBeLessThan(view.width)
  // a degenerate range here is what made zoomTo discard its anchor
  expect(view.minOffset).toBeLessThan(view.maxOffset)
})

test('center() still centers content narrower than the view', () => {
  const view = setup(4)
  view.center()
  expect(-view.offsetPx).toBe((view.width - view.displayedRegionsTotalPx) / 2)
})

test('zooming in holds an off-center locus under its anchor when zoomed out', () => {
  const view = setup(4)
  view.center()
  // anchor near the left edge of the view, well off-center
  const anchorPx = 140
  const coord = (anchorPx + view.offsetPx) * view.bpPerPx
  expect(locusPx(view, coord)).toBeCloseTo(anchorPx, 6)

  view.zoomTo(view.bpPerPx / 1.5, anchorPx)

  // the previous bounds pinned offsetPx to the new centered offset, landing the
  // locus at 85px — 55px from the cursor — on this very first step
  expect(Math.abs(locusPx(view, coord) - anchorPx)).toBeLessThan(2)
})

// Two 100kb regions on one axis — the second starting at 50000, so a block
// clamped against the wrong one lands somewhere else — with 500px of viewport
// scrolled to straddle the join, so both are partly on screen.
function setupTwoRegions() {
  const view = Dotplot1DView.create({
    bpPerPx: 1,
    offsetPx: 0,
    displayedRegions: [
      { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 100000 },
      { assemblyName: 'volvox', refName: 'ctgB', start: 50000, end: 150000 },
    ],
  })
  view.setVolatileWidth(500)
  view.scrollTo(99900)
  return view
}

test('an axis fetches the window round what it shows', () => {
  const view = setupTwoRegions()
  // the 500px on screen widened by the 2000px pan buffer, snapped out to that
  // grid, and clamped to each region's own bounds
  expect(view.fetchRegions).toEqual([
    { refName: 'ctgA', assemblyName: 'volvox', start: 96000, end: 100000 },
    { refName: 'ctgB', assemblyName: 'volvox', start: 50000, end: 54000 },
  ])
})

test('a pan inside the buffer does not rebuild the regions to fetch', () => {
  const view = setupTwoRegions()
  view.scrollTo(96500)
  const built: unknown[] = []
  const dispose = autorun(() => {
    built.push(view.fetchRegions)
  })
  for (let i = 0; i < 30; i++) {
    view.scroll(10)
  }
  expect(built).toHaveLength(1)
  view.scroll(2000)
  expect(built).toHaveLength(2)
  dispose()
})

test('anchored zoom stays stable across repeated steps', () => {
  const view = setup(4)
  view.center()
  const anchorPx = 140
  const coord = (anchorPx + view.offsetPx) * view.bpPerPx
  for (let i = 0; i < 6; i++) {
    view.zoomTo(view.bpPerPx / 1.1, anchorPx)
  }
  // zoomTo rounds offsetPx to whole px, so a few steps accumulate sub-px drift
  expect(Math.abs(locusPx(view, coord) - anchorPx)).toBeLessThan(2)
})

// what Re-order chromosomes does to an axis: ctgA and ctgB swap, and ctgA flips
describe('regions swapped under an axis', () => {
  const swap = (view: ReturnType<typeof setupTwoRegions>) => {
    const [a, b] = view.displayedRegions
    view.editDisplayedRegions(
      withRegionsRearranged(view.displayedRegions, [
        b!,
        { ...a!, reversed: true },
      ]),
    )
  }
  const centerOf = (view: ReturnType<typeof setupTwoRegions>) => {
    const { refName, coord0 } = view.pxToBp(view.width / 2)
    return `${refName}:${coord0}`
  }

  test('a zoomed-in axis stays on its locus', () => {
    const view = setupTwoRegions()
    view.scrollTo(20000)
    expect(centerOf(view)).toBe('ctgA:20250')
    swap(view)
    expect(view.displayedRegions.map(r => r.refName)).toEqual(['ctgB', 'ctgA'])
    expect(Math.abs(view.pxToBp(view.width / 2).coord0 - 20250)).toBeLessThan(2)
  })

  test('a locus that lands at the end leaves no blank past it', () => {
    const view = setupTwoRegions()
    view.scrollTo(0)
    swap(view)
    expect(view.offsetPx).toBe(view.displayedRegionsTotalPx - view.width)
  })

  test('an axis showing everything does not move', () => {
    const view = setupTwoRegions()
    view.setBpPerPx(1000)
    view.center()
    const { offsetPx } = view
    swap(view)
    expect(view.offsetPx).toBe(offsetPx)
  })
})
