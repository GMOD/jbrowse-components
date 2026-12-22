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
  bytes: (span: number, start: number) => number | undefined = () => undefined,
) {
  const reads: Placed[] = []
  return {
    reads,
    find: (
      edge: { index: number; bp: number },
      direction: StepDirection,
      displayedRegions: (typeof chr1 & { reversed?: boolean })[] = [chr1],
      isCurrent?: () => boolean,
    ) =>
      findFeaturePast({
        displayedRegions,
        edge,
        direction,
        isCurrent,
        readBytes: async r => bytes(r.end - r.start, r.start),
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
  expect(await find({ index: 0, bp: 1000 }, 1)).toMatchObject(at(5000, 5100))
  expect(await find({ index: 0, bp: 1000 }, -1)).toMatchObject(at(300, 400))
})

test('an empty stretch is crossed in few reads', async () => {
  const { find, reads } = setup([at(90_000_000, 90_000_100)])
  expect(await find({ index: 0, bp: 1000 }, 1)).toMatchObject(
    at(90_000_000, 90_000_100),
  )
  expect(reads.length).toBeLessThan(10)
})

test('a span over the byte budget is cut before it is read', async () => {
  const { find, reads } = setup([at(10_000_000, 10_000_001)], span => span)
  expect(await find({ index: 0, bp: 0 }, 1)).toMatchObject(
    at(10_000_000, 10_000_001),
  )
  expect(Math.max(...reads.map(r => r.end - r.start))).toBeLessThanOrEqual(
    1_000_000,
  )
})

test('a step runs on into the next displayed region, and ends at the last', async () => {
  const { find } = setup([at(40_000, 40_100, 'chr2'), at(500, 600)])
  const both = [chr1, chr2]
  expect(await find({ index: 0, bp: 99_000_000 }, 1, both)).toMatchObject({
    ...at(40_000, 40_100, 'chr2'),
    index: 1,
  })
  expect(await find({ index: 1, bp: 30_000 }, -1, both)).toMatchObject({
    ...at(500, 600),
    index: 0,
  })
  expect(await find({ index: 1, bp: 50_000 }, 1, both)).toEqual({
    status: 'end',
  })
  expect(await find({ index: 0, bp: 100 }, -1, both)).toEqual({ status: 'end' })
})

test('rightward on a reversed region is toward lower bases', async () => {
  const { find } = setup([at(100, 200), at(5000, 5100)])
  const flipped = [{ ...chr1, reversed: true }]
  expect(await find({ index: 0, bp: 1000 }, 1, flipped)).toMatchObject(
    at(100, 200),
  )
  expect(await find({ index: 0, bp: 1000 }, -1, flipped)).toMatchObject(
    at(5000, 5100),
  )
})

test('a base touching the screen edge from outside is next, one inside it is not', async () => {
  const { find } = setup([at(1000, 1001), at(2000, 2001), at(999, 1000)])
  expect(await find({ index: 0, bp: 2000 }, 1)).toMatchObject(at(2000, 2001))
  expect(await find({ index: 0, bp: 1000 }, -1)).toMatchObject(at(999, 1000))
})

test('a gene shown exon by exon is one stop, and none when it is on screen', async () => {
  const exons = [
    [1000, 1100],
    [2000, 2100],
    [3000, 3100],
    [9000, 9500],
  ].map(([start, end]) => ({ ...chr1, start: start!, end: end! }))
  const { find } = setup([at(900, 3200), at(9100, 9200)])
  expect(await find({ index: 0, bp: 1050 }, 1, exons)).toMatchObject({
    ...at(9100, 9200),
    index: 3,
  })
  expect(await find({ index: 3, bp: 9050 }, -1, exons)).toMatchObject({
    ...at(3000, 3100),
    index: 2,
  })
  expect(await find({ index: 2, bp: 3000 }, -1, exons)).toEqual({
    status: 'end',
  })
})

test('a dense stretch with nothing to show is given up on, not read whole', async () => {
  const { find, reads } = setup([], span => span * 5)
  const outcome = await find({ index: 0, bp: 0 }, 1)
  expect(outcome).toMatchObject({ status: 'gaveUp' })
  expect(reads.length).toBeLessThan(200)
  const contigs = Array.from({ length: 20_000 }, (_, i) => ({
    ...chr1,
    refName: `c${i}`,
    end: 50_000,
  }))
  const many = setup([])
  expect(await many.find({ index: 0, bp: 0 }, 1, contigs)).toMatchObject({
    status: 'gaveUp',
  })
  expect(many.reads).toHaveLength(200)
})

test('an index that resolves no finer than its bins is not read a base-pair crumb at a time', async () => {
  const { find, reads } = setup(
    [at(60_000, 60_001)],
    span => Math.ceil(span / 16_384) * 1_600_000,
  )
  expect(await find({ index: 0, bp: 0 }, 1)).toMatchObject(at(60_000, 60_001))
  expect(reads.length).toBeLessThan(10)
})

test('a search the view has moved on from stops between reads', async () => {
  let current = true
  const { find, reads } = setup([at(90_000_000, 90_000_001)], () => {
    current = reads.length < 2
    return 0
  })
  expect(await find({ index: 0, bp: 0 }, 1, [chr1], () => current)).toEqual({
    status: 'stopped',
  })
  expect(reads).toHaveLength(2)
})

test('a dense cluster is cut to size though a smaller span costs the same', async () => {
  const dense = [4_700_000, 8_700_000] as const
  const { find, reads } = setup([at(8_000_000, 8_000_001)], (span, start) =>
    Math.max(0, Math.min(start + span, dense[1]) - Math.max(start, dense[0])),
  )
  expect(await find({ index: 0, bp: 0 }, 1)).toMatchObject(
    at(8_000_000, 8_000_001),
  )
  for (const { start, end } of reads) {
    expect(
      Math.min(end, dense[1]) - Math.max(start, dense[0]),
    ).toBeLessThanOrEqual(1_000_000)
  }
})

test('small contigs take about a read each, so one far along is reached', async () => {
  const contigs = Array.from({ length: 150 }, (_, i) => ({
    ...chr1,
    refName: `c${i}`,
    end: 50_000,
  }))
  const { find } = setup([at(40_000, 40_100, 'c120')])
  expect(await find({ index: 0, bp: 0 }, 1, contigs)).toMatchObject({
    index: 120,
  })
})
