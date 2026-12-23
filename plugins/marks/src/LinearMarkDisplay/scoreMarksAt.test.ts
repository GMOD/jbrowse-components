import { createLoadedDisplay, features } from './testEnv.ts'

const RECORDS = features([
  { start: 100, end: 101, score: 10 },
  { start: 100, end: 101, score: 90 },
  { start: 5000, end: 5001, score: -40 },
])

const load = (mark: string) =>
  createLoadedDisplay({
    config: {
      marks: [{ mark, encoding: { y: 'score' } }],
    },
    regions: [
      {
        refName: 'ctgA',
        start: 0,
        end: 10_000,
        assemblyName: 'volvox',
        features: RECORDS,
      },
    ],
  }).display

const at = (display: ReturnType<typeof load>, start: number) =>
  display.scoreMarksAt({ refName: 'ctgA', start, end: start })

test('two points on one base each answer where they drew', () => {
  const display = load('point')
  const marks = at(display, 100)
  expect(marks.map(m => m.score)).toEqual([10, 90])
  expect(marks[1]!.y).toBeLessThan(marks[0]!.y)
  expect(at(display, 101)).toEqual([])
})

test('a bar answers at its far end, above or below its origin', () => {
  const bars = load('bar')
  const points = load('point')
  const near = (start: number, i: number) => {
    expect(
      Math.abs(at(bars, start)[i]!.y - at(points, start)[i]!.y),
    ).toBeLessThan(6)
  }
  near(100, 1)
  near(5000, 0)
})
