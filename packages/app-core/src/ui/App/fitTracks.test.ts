import { fitDisplays, shownDisplays } from './fitTracks.ts'

import type { FitDisplay } from './fitTracks.ts'
import type { AbstractViewModel } from '@jbrowse/core/util'

function display(unfittedHeight: number | undefined, held = false) {
  const d: FitDisplay & { fit?: number } = {
    unfittedHeight,
    heightHeld: held,
    get height() {
      return Math.min(unfittedHeight ?? 50, d.fit ?? Infinity)
    },
    setFitHeight: height => {
      d.fit = height
    },
  }
  return d
}

const heights = (ds: FitDisplay[]) => ds.map(d => d.height)

test('displays that fit draw at their own height', () => {
  const ds = [display(100), display(200)]
  fitDisplays(ds, 300)
  expect(ds.map(d => d.fit)).toEqual([undefined, undefined])
})

test('the tall displays give the most, and the total is the room', () => {
  const ds = [display(50), display(400), display(150)]
  fitDisplays(ds, 300)
  expect(heights(ds).reduce((a, b) => a + b)).toBe(300)
  // 180 of the 480 px above the floors is left, shared as 10 : 360 : 110
  expect(heights(ds)).toEqual([44, 175, 81])
})

test('room coming back restores every height', () => {
  const ds = [display(100), display(400)]
  fitDisplays(ds, 200)
  fitDisplays(ds, 500)
  expect(heights(ds)).toEqual([100, 400])
})

test('no display goes under the floor, and a short one keeps its height', () => {
  const ds = [display(30), display(400), display(400)]
  fitDisplays(ds, 60)
  expect(heights(ds)).toEqual([30, 40, 40])
})

test('a held height and a self-sizing display keep theirs, the rest give', () => {
  const ds = [display(300, true), display(undefined), display(200)]
  fitDisplays(ds, 450)
  expect(heights(ds)).toEqual([300, 50, 100])
})

test('minimized tracks, unmounted views and displays with no fit are skipped', () => {
  const shown = display(200)
  const track = (activeDisplay: unknown, minimized = false) => ({
    activeDisplay,
    minimized,
  })
  const noFit = {
    get height(): number {
      throw new Error('not measured')
    },
  }
  expect(
    shownDisplays([
      { ownTracks: [track(shown), track(display(200), true), track(noFit)] },
      { bodyMounted: false, ownTracks: [track(display(200))] },
      { minimized: true, ownTracks: [track(display(200))] },
    ] as unknown as AbstractViewModel[]),
  ).toEqual([shown])
})
