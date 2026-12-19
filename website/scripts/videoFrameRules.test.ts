/// <reference types="jest" />

/**
 * The frame decisions a filming run fails a tour on. The run measures in a
 * browser and decides here, so every case is a synthetic measurement.
 */
import {
  BLANK_MAX_PX,
  blankUnder,
  filledHeight,
  frameProblems,
  suggestedHeight,
  viewsInOneColumn,
} from './video-frame-rules.ts'

import type { ContentHeights, ViewBox } from './video-frame-rules.ts'

const frame = { width: 1920, height: 600 }

const content = (over: Partial<ContentHeights> = {}): ContentHeights => ({
  first: 400,
  last: 400,
  tallest: 500,
  drawer: 0,
  overlay: 0,
  arriving: 0,
  ...over,
})

test('a frame the tallest state plus the caption strip fills passes', () => {
  expect(frameProblems(frame, content({ tallest: 500 }))).toEqual([])
  expect(
    frameProblems(frame, content({ tallest: 600 - BLANK_MAX_PX })),
  ).toEqual([])
})

test('more blank than the caption strip and its slack fails', () => {
  const [problem] = frameProblems(frame, content({ tallest: 469 }))
  expect(problem).toMatch('131px of page background')
  expect(problem).toMatch('set viewportHeight to 570')
})

test('an open dialog or menu counts as filled', () => {
  const short = content({ tallest: 222 })
  expect(blankUnder(frame, short)).toBe(378)
  expect(frameProblems(frame, { ...short, overlay: 580 })).toEqual([])
  expect(filledHeight(frame, { ...short, overlay: 580 })).toBe(580)
})

test('a drawer counts as filled, up to the frame', () => {
  expect(filledHeight(frame, content({ tallest: 200, drawer: 2000 }))).toBe(600)
  expect(frameProblems(frame, content({ tallest: 200, drawer: 520 }))).toEqual(
    [],
  )
})

test('a launched view arriving under its source is held to nothing', () => {
  expect(
    frameProblems(frame, content({ tallest: 480, arriving: 1400 })),
  ).toEqual([])
})

test('views taller than the frame fail, as cut off', () => {
  const [problem] = frameProblems(frame, content({ tallest: 640 }))
  expect(problem).toMatch('40px of app below the 600px frame')
  expect(problem).toMatch('set viewportHeight to 740')
})

test('a fix past the 1080px cap says to film one view at a time', () => {
  expect(frameProblems(frame, content({ tallest: 1100 }))[0]).toMatch(
    '1200px is past the 1080px cap',
  )
})

test('a suggested height is even', () => {
  expect(suggestedHeight(483)).toBe(584)
  expect(suggestedHeight(484)).toBe(584)
})

const box = (left: number, right: number, top: number, bottom: number) =>
  ({ left, right, top, bottom, nested: false }) satisfies ViewBox

test('one view is not a stack', () => {
  expect(viewsInOneColumn([])).toBe(0)
  expect(viewsInOneColumn([box(0, 1920, 50, 500)])).toBe(1)
})

test('two views one above the other are a stack', () => {
  expect(
    viewsInOneColumn([box(0, 1920, 50, 500), box(0, 1920, 510, 900)]),
  ).toBe(2)
})

test('a view scrolled out of the frame is still in the stack', () => {
  expect(
    viewsInOneColumn([box(0, 1920, -600, -10), box(0, 1920, 0, 500)]),
  ).toBe(2)
})

test('side-by-side panes are not a stack', () => {
  expect(
    viewsInOneColumn([box(0, 960, 50, 900), box(962, 1920, 50, 900)]),
  ).toBe(1)
  // a shared border is not a shared column
  expect(
    viewsInOneColumn([box(0, 962, 50, 900), box(958, 1920, 50, 900)]),
  ).toBe(1)
})

test('a pane split under one of two side-by-side panes is a stack', () => {
  expect(
    viewsInOneColumn([
      box(0, 960, 50, 900),
      box(962, 1920, 50, 470),
      box(962, 1920, 480, 900),
    ]),
  ).toBe(2)
})

test('a view nested in another, or with no box, does not count', () => {
  expect(
    viewsInOneColumn([
      box(0, 1920, 50, 900),
      { ...box(0, 1920, 120, 400), nested: true },
      box(0, 0, 0, 0),
    ]),
  ).toBe(1)
})
