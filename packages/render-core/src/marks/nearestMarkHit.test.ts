import { backToFront, nearestMarkHit, valueWindow } from './nearestMarkHit.ts'
import { pointMark } from './pointMark.ts'
import { defineMark } from './types.ts'

import type { HitWindow } from './nearestMarkHit.ts'
import type { PointChannels } from './pointMark.ts'

interface Region {
  under?: PointChannels
  over?: PointChannels
}

const frame = { canvasWidth: 200, canvasHeight: 100 }

// 10 bp per px, so bp 500 is x=50; value 5 on [0, 10] is y=50
const left = {
  displayedRegionIndex: 0,
  start: 0,
  end: 1000,
  screenStartPx: 0,
  screenEndPx: 100,
  reversed: false,
}
const right = {
  ...left,
  displayedRegionIndex: 1,
  screenStartPx: 100,
  screenEndPx: 200,
}

function points(bp: number[], value: number[]): PointChannels {
  return {
    x: Uint32Array.from(bp),
    x2: Uint32Array.from(bp),
    y: Float32Array.from(value),
    glyph: new Uint8Array(bp.length),
    color: new Uint32Array(bp.length),
    count: bp.length,
  }
}

const markOn = (lane: keyof Region) =>
  defineMark({
    shape: pointMark,
    channels: (r: Region) => r[lane],
    params: () => ({ domain: [0, 10] as [number, number], diameterPx: 4 }),
  })

const MARKS = [markOn('under'), markOn('over')]

function everyInstance(r: Region, mark: number) {
  return backToFront(0, (mark === 0 ? r.under : r.over)?.count ?? 0)
}

function hitAt(
  regions: (Region | undefined)[],
  xPx: number,
  yPx: number,
  candidates: (
    r: Region,
    mark: number,
    reach: HitWindow,
  ) => Iterable<number> | undefined = everyInstance,
) {
  return nearestMarkHit(
    MARKS,
    [left, right],
    i => regions[i],
    frame,
    xPx,
    yPx,
    { radiusPx: 8, candidates },
  )
}

describe('nearestMarkHit', () => {
  test('answers the mark, block, region and instance whose ink is nearest', () => {
    const regions = [{ under: points([100, 500], [5, 5]) }]
    expect(hitAt(regions, 55, 50)).toEqual({
      mark: 0,
      block: left,
      region: regions[0],
      index: 1,
      x: 52,
      y: 50,
      distSq: 9,
    })
  })

  test('a nearer instance in a later block wins', () => {
    const regions = [
      { under: points([990], [5]) },
      { under: points([30], [5]) },
    ]
    // bp 990 on the left is x=99, bp 30 on the right is x=103
    expect(hitAt(regions, 102, 50)?.block).toBe(right)
    expect(hitAt(regions, 100, 50)?.block).toBe(left)
  })

  test('ink running past its region answers from the column edge, never over the next region', () => {
    const regions = [
      { under: points([990], [5]) },
      { under: points([0, 80], [5, 5]) },
    ]
    // left's disc is centred at x=99 and 20 px wide, so unclipped it covers
    // every cursor below; right's stand at x=100 and x=108
    const at = (xPx: number, held: (Region | undefined)[] = regions) =>
      nearestMarkHit(
        [
          defineMark({
            shape: pointMark,
            channels: (r: Region) => r.under,
            params: () => ({
              domain: [0, 10] as [number, number],
              diameterPx: 20,
            }),
          }),
        ],
        [left, right],
        i => held[i],
        frame,
        xPx,
        50,
        { radiusPx: 8, candidates: everyInstance },
      )
    expect(at(99)?.block).toBe(left)
    expect(at(100)?.block).toBe(right)
    expect(at(103)?.block).toBe(right)
    expect(at(103, [regions[0], undefined])).toMatchObject({
      block: left,
      distSq: 9,
    })
  })

  test('ink short of the column edge is as far from a cursor past it as it is drawn', () => {
    // bp 930 is x=93, its disc ending at x=95
    const regions = [{ under: points([930], [5]) }]
    expect(hitAt(regions, 102, 50)?.distSq).toBe(49)
    expect(hitAt(regions, 104, 50)).toBeUndefined()
  })

  test('on a tie the mark painted on top wins, and a nearer one underneath still does', () => {
    const tied = [{ under: points([500], [5]), over: points([500], [5]) }]
    expect(hitAt(tied, 50, 50)?.mark).toBe(1)
    const bothUnderCursor = [
      { under: points([500], [5]), over: points([520], [5]) },
    ]
    expect(hitAt(bothUnderCursor, 50, 50)?.mark).toBe(1)
    const nearerUnder = [
      { under: points([500], [5]), over: points([550], [5]) },
    ]
    expect(hitAt(nearerUnder, 50, 50)?.mark).toBe(0)
  })

  test('nothing within the radius answers nothing', () => {
    expect(hitAt([{ under: points([500], [5]) }], 50, 60)).toBeUndefined()
  })

  test('a block the radius does not reach, with no region, or whose mark is gated off, is not asked', () => {
    const asked: [number, number][] = []
    const record = (r: Region, mark: number, reach: HitWindow) => {
      asked.push([reach.block.displayedRegionIndex, mark])
      return everyInstance(r, mark)
    }
    const both = { under: points([900], [9]), over: points([900], [9]) }
    hitAt([both, both], 50, 50, record)
    expect(asked).toEqual([
      [0, 1],
      [0, 0],
    ])
    asked.length = 0
    // x=100 is within the radius of both columns
    hitAt([undefined, both], 100, 50, record)
    expect(asked).toEqual([
      [1, 1],
      [1, 0],
    ])
    asked.length = 0
    hitAt([{ over: both.over }, {}], 50, 50, record)
    expect(asked).toEqual([[0, 1]])
  })

  test('undefined candidates leave the mark out of that block', () => {
    const regions = [{ under: points([500], [5]), over: points([500], [5]) }]
    expect(
      hitAt(regions, 50, 50, (r, mark) =>
        mark === 1 ? undefined : everyInstance(r, mark),
      )?.mark,
    ).toBe(0)
  })

  test('the window handed to candidates spans the radius in bp, and the radius past the glyph in value', () => {
    const windows: HitWindow[] = []
    hitAt([{ under: points([500], [5]) }], 50, 50, (r, mark, reach) => {
      windows.push(reach)
      return everyInstance(r, mark)
    })
    const [reach] = windows
    expect([reach!.bpMin, reach!.bpMax]).toEqual([420, 580])
    // 8px and the diamond's 1.6 radii, over 100px of a 0-10 domain
    expect(reach!.valueMin).toBeCloseTo(3.88, 9)
    expect(reach!.valueMax).toBeCloseTo(6.12, 9)
  })
})

test('backToFront walks a range from its end', () => {
  expect([...backToFront(2, 5)]).toEqual([4, 3, 2])
  expect([...backToFront(3, 3)]).toEqual([])
})

describe('valueWindow', () => {
  test('reads the radius back through the scale', () => {
    expect(valueWindow(50, 5, frame, { domain: [0, 10] })).toEqual([4.5, 5.5])
    const [lo, hi] = valueWindow(50, 5, frame, {
      domain: [1, 1024],
      scaleType: 'log',
    })
    expect(lo).toBeCloseTo(2 ** 4.5, 9)
    expect(hi).toBeCloseTo(2 ** 5.5, 9)
  })

  test('reads symlog back through the constant it was placed by', () => {
    const c = 0.5
    const tMax = Math.log1p(1000 / c)
    const [lo, hi] = valueWindow(50, 5, frame, {
      domain: [0, 1000],
      scaleType: 'symlog',
      symlogConstant: c,
    })
    expect(lo).toBeCloseTo(c * Math.expm1(0.45 * tMax), 9)
    expect(hi).toBeCloseTo(c * Math.expm1(0.55 * tMax), 9)
  })

  test('an end within reach of a plot edge opens, where values clamp', () => {
    expect(valueWindow(3, 5, frame, { domain: [0, 10] })[1]).toBe(Infinity)
    expect(valueWindow(97, 5, frame, { domain: [0, 10] })[0]).toBe(-Infinity)
  })

  test('a reversed scale reads down from the top, and its edges open the other way', () => {
    const reversed = {
      domain: [0, 10] satisfies [number, number],
      reverse: true,
    }
    const [lo, hi] = valueWindow(20, 5, frame, reversed)
    expect(lo).toBeCloseTo(1.5, 9)
    expect(hi).toBeCloseTo(2.5, 9)
    expect(valueWindow(3, 5, frame, reversed)[0]).toBe(-Infinity)
    expect(valueWindow(97, 5, frame, reversed)[1]).toBe(Infinity)
  })

  test('a point inset from the edge is reachable from the full radius below it', () => {
    // the domain max draws at y=3.2, 6.8 px above a cursor at y=10
    const [, hi] = valueWindow(10, 8, frame, { domain: [0, 10], insetPx: 3.2 })
    expect(hi).toBeGreaterThanOrEqual(10)
  })

  // 150 px in three 50 px bands, the [0, 100] domain ruling each one
  const banded = { canvasWidth: 200, canvasHeight: 150 }
  const rows = { domain: [0, 100] as [number, number], rowHeight: 50 }
  const rounded = (w: [number, number]) => w.map(v => Number(v.toFixed(9)))

  test('each row band is read through its own band, not the whole plot', () => {
    // the centre of every band is the middle of the domain, not 88 then 22
    expect(rounded(valueWindow(25, 8, banded, rows))).toEqual([34, 66])
    expect(rounded(valueWindow(75, 8, banded, rows))).toEqual([34, 66])
    expect(rounded(valueWindow(125, 8, banded, rows))).toEqual([34, 66])
    expect(rounded(valueWindow(25, 8, banded, { ...rows, origin: 0 }))).toEqual(
      [34, Infinity],
    )
  })

  test('a radius that crosses a band seam reaches both bands, and one that does not stays in its own', () => {
    expect(valueWindow(55, 8, banded, rows)).toEqual([-Infinity, Infinity])
    expect(rounded(valueWindow(55, 3, banded, rows))).toEqual([84, 96])
  })

  test('a scroll moves every band up by its offset, and the rows below the plot come into reach', () => {
    const scrolled = { ...rows, rowOffsetPx: -25 }
    expect(rounded(valueWindow(0, 8, banded, scrolled))).toEqual([34, 66])
    expect(rounded(valueWindow(50, 8, banded, scrolled))).toEqual([34, 66])
    expect(rounded(valueWindow(140, 8, banded, scrolled))).toEqual([54, 86])
    expect(valueWindow(25, 8, banded, scrolled)).toEqual([-Infinity, Infinity])
  })

  test('a bar opens away from its origin on the cursor side', () => {
    expect(valueWindow(20, 5, frame, { domain: [0, 10], origin: 0 })).toEqual([
      7.5,
      Infinity,
    ])
    expect(valueWindow(80, 5, frame, { domain: [-10, 10], origin: 0 })).toEqual(
      [-Infinity, -5],
    )
  })

  test('a radius reaching the origin reaches every bar, which all stand on it', () => {
    expect(valueWindow(53, 5, frame, { domain: [-10, 10], origin: 0 })).toEqual(
      [-Infinity, Infinity],
    )
  })

  test("an end within `edgePx` of a band edge opens, where a bar's clip strip stands", () => {
    expect(valueWindow(92, 5, frame, { domain: [0, 10] })[0]).toBeCloseTo(0.3)
    expect(valueWindow(92, 5, frame, { domain: [0, 10], edgePx: 3 })[0]).toBe(
      -Infinity,
    )
    expect(valueWindow(8, 5, frame, { domain: [0, 10], edgePx: 3 })[1]).toBe(
      Infinity,
    )
  })
})
