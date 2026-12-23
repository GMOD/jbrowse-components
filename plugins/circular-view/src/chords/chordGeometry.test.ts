import { SimpleFeature } from '@jbrowse/core/util'

import {
  getEndpoint,
  ribbonControlPoints,
  ribbonOutlines,
} from './chordGeometry.ts'
import { chordLabel } from './chordLabel.ts'
import {
  chordControlPoint,
  widenedSpan,
} from './shaders/chordStage.js.generated.ts'

test('falls back to the feature end on its own contig', () => {
  const feature = new SimpleFeature({
    uniqueId: 'x',
    refName: 'chr1',
    start: 100,
    end: 200,
  })
  expect(getEndpoint(feature)).toEqual({
    ownPosition: 100,
    refName: 'chr1',
    position: 200,
  })
})

test('uses an explicit mate field (already 0-based)', () => {
  const feature = new SimpleFeature({
    uniqueId: 'x',
    refName: 'chr1',
    start: 100,
    end: 200,
    mate: { refName: 'chr2', start: 500, end: 600 },
  })
  expect(getEndpoint(feature)).toEqual({
    ownPosition: 100,
    refName: 'chr2',
    position: 500,
  })
})

test('converts a VCF breakend ALT mate from 1-based to 0-based', () => {
  const feature = new SimpleFeature({
    uniqueId: 'x',
    refName: 'chr1',
    start: 100,
    end: 200,
    ALT: ['A[chr3:900['],
  })
  expect(getEndpoint(feature)).toEqual({
    ownPosition: 100,
    refName: 'chr3',
    position: 899,
  })
})

test('converts a symbolic translocation (INFO END/CHR2) to 0-based', () => {
  const feature = new SimpleFeature({
    uniqueId: 'x',
    refName: 'chr1',
    start: 100,
    end: 200,
    ALT: ['<TRA>'],
    INFO: { END: [900], CHR2: ['chr3'] },
  })
  expect(getEndpoint(feature)).toEqual({
    ownPosition: 100,
    refName: 'chr3',
    position: 899,
  })
})

test.each([
  [1, 1, 3999, 52999],
  [1, -1, 3999, 50000],
  [-1, 1, 1000, 52999],
])(
  'a bedpe row stranded %i %i lands both ends on the block edges its strands name',
  (strand, mateStrand, own, far) => {
    const feature = new SimpleFeature({
      uniqueId: 'x',
      refName: 'chr1',
      start: 1000,
      end: 4000,
      strand,
      mate: { refName: 'chr1', start: 50000, end: 53000, strand: mateStrand },
    })
    expect(getEndpoint(feature)).toEqual({
      ownPosition: own,
      refName: 'chr1',
      position: far,
    })
    expect(chordLabel(feature)).toBe(
      `chr1:${(own + 1).toLocaleString('en-US')} → chr1:${(far + 1).toLocaleString('en-US')}`,
    )
  },
)

describe('chordControlPoint', () => {
  const radius = 143
  const bezierRadius = 14.3
  const chordControlRadius = (ends: {
    startRadians: number
    endRadians: number
    radius: number
    bezierRadius: number
  }) =>
    Math.hypot(
      ...chordControlPoint(
        ends.startRadians,
        ends.endRadians,
        ends.radius,
        ends.bezierRadius,
      ),
    )

  test('an antipodal chord keeps the full bow', () => {
    expect(
      chordControlRadius({
        startRadians: 0,
        endRadians: Math.PI,
        radius,
        bezierRadius,
      }),
    ).toBeCloseTo(bezierRadius)
  })

  // the mirrored second genome ends where the first begins, so its chr1 band
  // crosses the circle's first angle
  test('ends either side of the first angle bow by their short arc', () => {
    const across = chordControlRadius({
      startRadians: 0.05 * Math.PI,
      endRadians: 1.95 * Math.PI,
      radius,
      bezierRadius,
    })
    const within = chordControlRadius({
      startRadians: 0.05 * Math.PI,
      endRadians: 0.15 * Math.PI,
      radius,
      bezierRadius,
    })
    expect(across).toBeCloseTo(within)
  })

  test('the control point sits on the bisector of the short arc', () => {
    const [x, y] = chordControlPoint(
      0.05 * Math.PI,
      1.95 * Math.PI,
      radius,
      bezierRadius,
    )
    expect(Math.atan2(y, x)).toBeCloseTo(0)
    expect(x).toBeGreaterThan(radius / 2)
  })

  test('a quarter-circle chord bows partway', () => {
    const r = chordControlRadius({
      startRadians: 0,
      endRadians: Math.PI / 2,
      radius,
      bezierRadius,
    })
    expect(r).toBeGreaterThan(bezierRadius)
    expect(r).toBeLessThan(radius)
  })

  test('a local event collapses to the rim instead of spiking to the center', () => {
    // the separation a 172 bp deletion subtends at whole-genome scale, which is
    // the median DEL in the C-GIAB benchmark
    expect(
      chordControlRadius({
        startRadians: 1,
        endRadians: 1 + 2.6e-7,
        radius,
        bezierRadius,
      }),
    ).toBeCloseTo(radius)
  })

  test('depth grows with separation', () => {
    const depths = [0.01, 0.1, 0.5, 1, 2, 3].map(sweep =>
      chordControlRadius({
        startRadians: 0,
        endRadians: sweep,
        radius,
        bezierRadius,
      }),
    )
    expect(depths).toEqual([...depths].sort((a, b) => b - a))
  })
})

describe('ribbonControlPoints', () => {
  const radius = 200
  const bezierRadius = 20
  const rim = (a: number) => [radius * Math.cos(a), radius * Math.sin(a)]
  const midpoint = (from: number, c: number[], to: number) => {
    const [x0, y0] = rim(from)
    const [x1, y1] = rim(to)
    return [(x0! + 2 * c[0]! + x1!) / 4, (y0! + 2 * c[1]! + y1!) / 4]
  }

  // 7D to 4C on the oat circle: one curve turns a little under half the
  // circle and the other a little over, so their short ways run opposite
  test('an antipodal ribbon is no wider at the centre than at its ends', () => {
    const angles = { a1: 0, a2: 0.05, m1: Math.PI + 0.04, m2: Math.PI + 0.08 }
    const [band] = ribbonOutlines(angles, radius)
    const { out, back } = ribbonControlPoints(band, radius, bezierRadius)
    const [lx, ly] = midpoint(angles.a2, out, angles.m1)
    const [qx, qy] = midpoint(angles.m2, back, angles.a1)
    const narrowerEnd = radius * 0.04
    expect(Math.hypot(lx! - qx!, ly! - qy!)).toBeLessThan(narrowerEnd)
  })

  test('a ribbon between neighbours curves each way the short way', () => {
    const angles = { a1: 0, a2: 0.1, m1: 0.5, m2: 0.6 }
    const [band] = ribbonOutlines(angles, radius)
    const { out, back } = ribbonControlPoints(band, radius, bezierRadius)
    const short = (startRadians: number, endRadians: number) =>
      chordControlPoint(startRadians, endRadians, radius, bezierRadius)
    expect(out).toEqual(short(angles.a2, angles.m1))
    back.forEach((v, i) => {
      expect(v).toBeCloseTo(short(angles.m2, angles.a1)[i]!)
    })
  })
})

describe("a ribbon's neck", () => {
  const R = 200
  const twisted = (ownPx: number, matePx: number) => ({
    a1: 1,
    a2: 1 + ownPx / R,
    m1: 3 + matePx / R,
    m2: 3,
  })
  const widthPx = (ownPx: number, matePx: number) => {
    const neck = ribbonOutlines(twisted(ownPx, matePx), R).at(-1)!
    expect(neck.a2 - neck.a1).toBeCloseTo(neck.m2 - neck.m1)
    expect((neck.a1 + neck.a2) / 2).toBeCloseTo(1 + ownPx / R / 2)
    expect((neck.m1 + neck.m2) / 2).toBeCloseTo(3 + matePx / R / 2)
    return (neck.a2 - neck.a1) * R
  }

  test('is as wide as a ribbon with both ends at the floor', () => {
    expect(widthPx(2, 2)).toBeCloseTo(2)
  })

  test('is all there is to draw with both ends at the floor', () => {
    // as the floor leaves them, rounding and all
    const [a1, a2] = widenedSpan(1.3, 1.3001, R)
    const [m2, m1] = widenedSpan(4.1, 4.1002, R)
    expect(ribbonOutlines({ a1, a2, m1, m2 }, R)).toHaveLength(1)
    expect(ribbonOutlines(twisted(2.01, 2), R)).toHaveLength(2)
  })

  test('narrows as the wider end grows, from no step at the floor', () => {
    expect(widthPx(2.01, 2)).toBeCloseTo(1.99)
    expect(widthPx(2, 4)).toBeCloseTo(1)
    expect(widthPx(40, 2)).toBeCloseTo(0.1)
  })

  test('is absent from a ribbon whose curves do not cross', () => {
    const outlines = (a1: number, a2: number, m1: number, m2: number) =>
      ribbonOutlines({ a1, a2, m1, m2 }, R)
    expect(outlines(1, 1.01, 3, 3.01)).toHaveLength(1)
    expect(outlines(1.01, 1, 3.01, 3)).toHaveLength(1)
  })
})
