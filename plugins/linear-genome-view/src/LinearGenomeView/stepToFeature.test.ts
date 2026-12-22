import { findFeaturePast } from './stepToFeature.ts'

import type { StepDirection } from './stepToFeature.ts'

const chr1 = { assemblyName: 'a', refName: 'chr1', start: 0, end: 100_000_000 }
const chr2 = { assemblyName: 'a', refName: 'chr2', start: 0, end: 50_000_000 }

interface Placed {
  refName: string
  start: number
  end: number
}

function setup(
  features: Placed[],
  bytes: (span: number) => number | undefined = () => undefined,
) {
  const reads: Placed[] = []
  return {
    reads,
    find: (
      edge: { index: number; coord: number },
      direction: StepDirection,
      displayedRegions: (typeof chr1 & { reversed?: boolean })[] = [chr1],
    ) =>
      findFeaturePast({
        displayedRegions,
        edge,
        direction,
        readBytes: async r => bytes(r.end - r.start),
        readFeatures: async r => {
          reads.push({ refName: r.refName, start: r.start, end: r.end })
          return features.filter(
            f => f.refName === r.refName && f.start < r.end && f.end > r.start,
          )
        },
      }),
  }
}

const at = (start: number, end: number, refName = 'chr1') => ({
  refName,
  start,
  end,
})

test('the nearest feature wholly past the edge, skipping one crossing it', async () => {
  const { find } = setup([
    at(900, 1100),
    at(9000, 9100),
    at(5000, 5100),
    at(100, 200),
    at(300, 400),
  ])
  expect(await find({ index: 0, coord: 1000 }, 1)).toMatchObject(at(5000, 5100))
  expect(await find({ index: 0, coord: 1000 }, -1)).toMatchObject(at(300, 400))
})

test('an empty stretch is crossed in few reads', async () => {
  const { find, reads } = setup([at(90_000_000, 90_000_100)])
  expect(await find({ index: 0, coord: 1000 }, 1)).toMatchObject(
    at(90_000_000, 90_000_100),
  )
  expect(reads.length).toBeLessThan(10)
})

test('a span over the byte budget is cut before it is read', async () => {
  const { find, reads } = setup([at(30_000_000, 30_000_001)], span => span)
  expect(await find({ index: 0, coord: 0 }, 1)).toMatchObject(
    at(30_000_000, 30_000_001),
  )
  expect(Math.max(...reads.map(r => r.end - r.start))).toBeLessThanOrEqual(
    1_000_000,
  )
})

test('a step runs on into the next displayed region, and ends at the last', async () => {
  const { find } = setup([at(40_000, 40_100, 'chr2'), at(500, 600)])
  const both = [chr1, chr2]
  expect(await find({ index: 0, coord: 99_000_000 }, 1, both)).toMatchObject({
    ...at(40_000, 40_100, 'chr2'),
    index: 1,
  })
  expect(await find({ index: 1, coord: 30_000 }, -1, both)).toMatchObject({
    ...at(500, 600),
    index: 0,
  })
  expect(await find({ index: 1, coord: 50_000 }, 1, both)).toBeUndefined()
  expect(await find({ index: 0, coord: 100 }, -1, both)).toBeUndefined()
})

test('rightward on a reversed region is toward lower bases', async () => {
  const { find } = setup([at(100, 200), at(5000, 5100)])
  const flipped = [{ ...chr1, reversed: true }]
  expect(await find({ index: 0, coord: 1000 }, 1, flipped)).toMatchObject(
    at(100, 200),
  )
  expect(await find({ index: 0, coord: 1000 }, -1, flipped)).toMatchObject(
    at(5000, 5100),
  )
})
