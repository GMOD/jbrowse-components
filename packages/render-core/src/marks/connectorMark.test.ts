import {
  CONNECTOR_ARROW,
  CONNECTOR_BOW,
  CONNECTOR_LEADING_2,
  CONNECTOR_MINUS_1,
  CONNECTOR_MINUS_2,
  CONNECTOR_RUN_FIRST,
  CONNECTOR_RUN_LAST,
  CONNECTOR_STRAIGHT,
} from '../shaders/connectorMark.consts.generated.ts'
import * as iface from '../shaders/connectorMark.iface.generated.ts'
import { connectorVisibleT } from '../shaders/connectorMark.js.generated.ts'
import { abgrToCssRgba } from './colorFill.ts'
import { connectorEnds, connectorMark } from './connectorMark.ts'
import { connectorPlacement } from './connectorPlacement.ts'
import { recordingContext } from './drawAgainstHit.ts'
import { shapeHitNearest } from './markHit.ts'

import type { ConnectorChannels, ConnectorParams } from './connectorMark.ts'
import type { ConnectorPlacement } from './connectorPlacement.ts'
import type { LinkRegion } from './linkMark.ts'

// Region 0 is bp 0..1000 over px 0..1000; region 1 bp 5000..6000 over px
// 1000..2000; region 2 is bp 0..1000 drawn right to left over px 2000..3000.
const regions: LinkRegion[] = [
  { anchorPx: 0, anchorBp: 0, signedPxPerBp: 1 },
  { anchorPx: 1000, anchorBp: 5000, signedPxPerBp: 1 },
  { anchorPx: 3000, anchorBp: 0, signedPxPerBp: -1 },
]

const block = {
  displayedRegionIndex: 0,
  start: 0,
  end: 1000,
  screenStartPx: 0,
  screenEndPx: 1000,
  reversed: false,
}

const frame = { canvasWidth: 3000, canvasHeight: 400 }

const params: ConnectorParams = {
  regions,
  rowOffsetPx: 5,
  rowPitchPx: 10,
  arrowPx: 4,
}

interface Row {
  x: number
  x2: number
  region?: number
  row?: number
  row2?: number
  bend?: number
  width?: number
  color?: number
  bits?: number
}

function channels(rows: Row[]): ConnectorChannels {
  return {
    x: Uint32Array.from(rows, r => r.x),
    x2: Uint32Array.from(rows, r => r.x2),
    x2Region: Uint32Array.from(rows, r => r.region ?? 0),
    row: Uint32Array.from(rows, r => r.row ?? 0),
    row2: Uint32Array.from(rows, r => r.row2 ?? 0),
    bend: Float32Array.from(rows, r => r.bend ?? CONNECTOR_BOW),
    width: Float32Array.from(rows, r => r.width ?? 2),
    color: Uint32Array.from(rows, r => r.color ?? 0xcc0000ff),
    bits: Uint8Array.from(rows, r => r.bits ?? 0),
    count: rows.length,
  }
}

// The cubic's four points off the ink's own path.
function cubicOf(c: ConnectorChannels, i = 0) {
  const d = connectorMark.ink!(c, block, frame, params, i)!.stroke!.d
  const [x0, y0, x1, y1, x2, y2, x3, y3] =
    /^M(\S+) (\S+)C(\S+) (\S+) (\S+) (\S+) (\S+) (\S+)/
      .exec(d)!
      .slice(1)
      .map(Number) as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ]
  return { x0, y0, x1, y1, x2, y2, x3, y3 }
}

const hit = shapeHitNearest(connectorMark)!

function hitAt(c: ConnectorChannels, x: number, y: number) {
  return hit(c, block, frame, params, x, y, [0], 25)
}

test('the ends stand at their rows centres, the far one placed through its own region', () => {
  const p = cubicOf(
    channels([{ x: 100, x2: 5200, region: 1, row: 2, row2: 7 }]),
  )
  expect([p.x0, p.y0, p.x3, p.y3]).toEqual([100, 25, 1200, 75])
})

test('a forward pair leaves each end along its read and bows up over a shared row', () => {
  const p = cubicOf(channels([{ x: 100, x2: 400 }]))
  expect(p.x1).toBeGreaterThan(p.x0)
  expect(p.x2).toBeGreaterThan(p.x3)
  expect(p.y1).toBeLessThan(p.y0)
  expect(p.y1).toBe(p.y2)
})

test('a dip drops both controls by 4/3 of its depth, and a leading end flips its handle', () => {
  const p = cubicOf(
    channels([{ x: 100, x2: 400, bend: 30, bits: CONNECTOR_LEADING_2 }]),
  )
  expect(p.y1 - p.y0).toBeCloseTo(40)
  expect(p.x2).toBeLessThan(p.x3)
})

test('a reverse strand and a reversed region each flip the far handle, and together cancel', () => {
  const minus = cubicOf(
    channels([{ x: 100, x2: 400, bits: CONNECTOR_MINUS_2 }]),
  )
  expect(minus.x2).toBeLessThan(minus.x3)
  const onReversed = cubicOf(
    channels([{ x: 100, x2: 600, region: 2, bits: CONNECTOR_MINUS_2 }]),
  )
  expect(onReversed.x3).toBe(2400)
  expect(onReversed.x2).toBeGreaterThan(onReversed.x3)
})

test('a straight connector is its chord', () => {
  const p = cubicOf(
    channels([{ x: 100, x2: 400, row2: 3, bits: CONNECTOR_STRAIGHT }]),
  )
  expect([p.x1, p.y1, p.x2, p.y2]).toEqual([p.x0, p.y0, p.x3, p.y3])
})

test('an elbow runs along the first end row, or turns first and runs along the second, whichever row is upper', () => {
  const pathOf = (bits: number, row: number, row2: number) =>
    connectorMark.ink!(
      channels([{ x: 100, x2: 400, row, row2, bits }]),
      block,
      frame,
      params,
      0,
    )!.stroke!.d
  expect(pathOf(CONNECTOR_RUN_FIRST, 0, 3)).toBe('M100 5C400 5 400 5 400 35')
  expect(pathOf(CONNECTOR_RUN_FIRST, 3, 0)).toBe('M100 35C400 35 400 35 400 5')
  expect(pathOf(CONNECTOR_RUN_LAST, 0, 3)).toBe('M100 5C100 35 100 35 400 35')
  expect(pathOf(CONNECTOR_RUN_LAST, 3, 0)).toBe('M100 35C100 5 100 5 400 5')
})

test('a far end on no region the table holds draws and answers nothing', () => {
  const c = channels([{ x: 100, x2: 400, region: 9 }])
  expect(connectorMark.ink!(c, block, frame, params, 0)).toBeUndefined()
  expect(connectorEnds(c, block, params, 0)).toBeUndefined()
  const { ctx, strokes } = paint(c)
  expect(strokes).toBe(0)
  void ctx
})

test('a far end places where the shader region table holds its region', () => {
  const many = {
    ...params,
    regions: Array.from({ length: 1000 }, (_, i) => ({
      anchorPx: i * 1000,
      anchorBp: 0,
      signedPxPerBp: 1,
    })),
  }
  const endsFrom = (own: number, region: number) =>
    connectorEnds(
      channels([
        { x: 100, x2: 0, region, row: 10, row2: 10, bits: CONNECTOR_STRAIGHT },
      ]),
      { ...block, displayedRegionIndex: own },
      many,
      0,
    )
  // its own region, a neighbour on either side, and a chromosome at the front
  for (const region of [600, 599, 601, 0, 127]) {
    expect(endsFrom(600, region)).toBeDefined()
  }
  expect(endsFrom(999, 999)).toBeDefined()
  expect(endsFrom(0, 255)).toBeDefined()
  expect(endsFrom(0, 256)).toBeUndefined()
  expect(endsFrom(600, 128)).toBeUndefined()
  expect(endsFrom(600, 999)).toBeUndefined()
})

function paint(c: ConnectorChannels) {
  const { ctx } = recordingContext()
  const dashes: number[][] = []
  const styles: string[] = []
  let strokes = 0
  const spy = Object.assign(ctx, {
    setLineDash(d: number[]) {
      dashes.push(d)
    },
    stroke() {
      strokes++
      styles.push(String(spy.strokeStyle))
    },
  })
  connectorMark.paintBlock(spy, c, block, frame, params)
  return { ctx: spy, dashes, styles, strokes }
}

test('the painter strokes in the instance color with its alpha, and never dashes', () => {
  const { dashes, styles, strokes } = paint(
    channels([
      { x: 100, x2: 400, color: 0xcc0000ff },
      { x: 100, x2: 400, bits: CONNECTOR_STRAIGHT },
      { x: 100, x2: 400, bits: CONNECTOR_ARROW },
    ]),
  )
  expect(styles[0]).toBe(abgrToCssRgba(0xcc0000ff))
  expect(strokes).toBe(4)
  expect(dashes.filter(d => d.length > 0)).toEqual([])
})

test('an arrowhead strokes its two arms at the far end', () => {
  const { strokes } = paint(
    channels([{ x: 100, x2: 400, bits: CONNECTOR_ARROW }]),
  )
  expect(strokes).toBe(2)
})

test('no arrowhead where the ends sit closer than its two arms', () => {
  const narrow = (x2: number) =>
    paint(channels([{ x: 100, x2, bend: 20, bits: CONNECTOR_ARROW }])).strokes
  expect(narrow(107)).toBe(1)
  expect(narrow(108)).toBe(2)
})

test('a connector with both ends far off the canvas paints nothing', () => {
  const { strokes } = paint(
    channels([{ x: 100, x2: 400, row: 500, row2: 500 }]),
  )
  expect(strokes).toBe(0)
})

test('the hit is on the stroke, near it within the slop, and not past it', () => {
  const c = channels([
    { x: 100, x2: 400, row: 10, row2: 10, bits: CONNECTOR_STRAIGHT },
  ])
  expect(hitAt(c, 250, 105)?.distSq).toBe(0)
  expect(hitAt(c, 250, 108)?.distSq).toBeCloseTo(4)
  expect(hitAt(c, 250, 120)).toBeUndefined()
})

function cubicPoint(
  p: Omit<ConnectorPlacement, 'strokePx' | 'arrow' | 'back'>,
  t: number,
) {
  const s = 1 - t
  const at = (a: number, b: number, c: number, d: number) =>
    s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d
  return { x: at(p.x0, p.x1, p.x2, p.x3), y: at(p.y0, p.y1, p.y2, p.y3) }
}

const narrowFrame = { canvasWidth: 1000, canvasHeight: 400 }

// How far the hit test puts instance 0's ink from its own curve, at worst over
// the points of the curve on the canvas, and how far those reach back of its
// first end.
function strayFromCurve(c: ConnectorChannels, wide: ConnectorParams) {
  const p = connectorPlacement(c, wide, 0, 0)!
  const away = Math.sign(p.x3 - p.x0)
  let hook = 0
  let furthest = 0
  for (let k = 0; k <= 1000; k++) {
    // dense at both ends, where a far end leaves the canvas its stretch
    const v = k / 1000
    const q = cubicPoint(p, v < 0.5 ? 4 * v ** 3 : 1 - 4 * (1 - v) ** 3)
    if (q.x >= 0 && q.x <= narrowFrame.canvasWidth) {
      const h = hit(c, block, narrowFrame, wide, q.x, q.y, [0], 25)
      hook = Math.max(hook, (p.x0 - q.x) * away)
      furthest = Math.max(furthest, h?.distSq ?? Infinity)
    }
  }
  return { hook, furthest }
}

// The first end stands at x 200, or 10 px off the canvas with its hook reaching
// back over the edge; the far one 700 px to a million away, on a forward or a
// reversed region.
test.each([
  { x: 200, away: 12_000 },
  { x: 200, away: 1_000_000 },
  { x: 800, away: -12_000 },
  { x: 1010, away: 700 },
  { x: -10, away: -700 },
])('a hook at $x is hit where it is drawn, its far end $away px off', at => {
  for (const reversed of [false, true]) {
    const wide: ConnectorParams = {
      ...params,
      regions: [
        { anchorPx: 0, anchorBp: 1e8, signedPxPerBp: 1 },
        { anchorPx: 0, anchorBp: 1e8, signedPxPerBp: reversed ? -1 : 1 },
      ],
    }
    const far = at.x + at.away
    const c = channels([
      {
        x: 1e8 + at.x,
        x2: 1e8 + (reversed ? -far : far),
        region: 1,
        row: 10,
        row2: 10,
        bend: 60,
        width: 1.5,
        bits: at.away > 0 ? CONNECTOR_MINUS_1 : 0,
      },
    ])
    const { hook, furthest } = strayFromCurve(c, wide)
    expect(furthest).toBe(0)
    expect(hook).toBeGreaterThan(at.away === 1_000_000 ? 0.02 : 2)
  }
})

test.each([
  { turn: 'first', bits: CONNECTOR_RUN_LAST },
  { turn: 'second', bits: CONNECTOR_RUN_FIRST },
])('an elbow is hit where it is drawn, its $turn end on the canvas', e => {
  const near = { bp: 1e8 + 500, row: 10 }
  for (const away of [100_000, -100_000, 1_000_000, -1_000_000]) {
    const far = { bp: near.bp + away, row: 30 }
    const [from, to] = e.turn === 'first' ? [near, far] : [far, near]
    const c = channels([
      {
        x: from.bp,
        x2: to.bp,
        row: from.row,
        row2: to.row,
        width: 1,
        bits: e.bits,
      },
    ])
    const wide: ConnectorParams = {
      ...params,
      regions: [{ anchorPx: 0, anchorBp: 1e8, signedPxPerBp: 1 }],
    }
    expect(strayFromCurve(c, wide).furthest).toBe(0)
  }
})

test('connectorVisibleT holds every point on the canvas, and spends the strip on it', () => {
  const W = 1000
  let seed = 7
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const span = () => (random() - 0.5) * 2 * 10 ** (1 + random() * 6)
  let missed = 0
  let furthest = 0
  for (let i = 0; i < 400; i++) {
    const x0 = i % 3 === 0 ? span() : random() * W
    const x3 = x0 + span()
    // handles either way, past each other where the ends stand close
    const handle = () => (random() - 0.5) * 400
    const x1 = x0 + handle()
    const x2 = x3 + handle()
    const [first, last] = connectorVisibleT(x0, x1, x2, x3, 1, W)
    const xAt = (t: number) =>
      cubicPoint({ x0, y0: 0, x1, y1: 0, x2, y2: 0, x3, y3: 0 }, t).x
    for (let k = 0; k <= 1000; k++) {
      // dense at both ends, where a far end leaves the canvas its stretch
      const v = k / 1000
      const t = v < 0.5 ? 4 * v ** 3 : 1 - 4 * (1 - v) ** 3
      const x = xAt(t)
      if (x >= 0 && x <= W && (t < first || t > last)) {
        missed++
      }
    }
    if (x0 >= 0 && x0 <= W && Math.abs(x3 - x0) > 1e4) {
      furthest = Math.max(furthest, Math.abs(xAt(last) - x0))
    }
  }
  expect(missed).toBe(0)
  expect(furthest).toBeLessThan(2 * W)
  expect(connectorVisibleT(100, 200, 700, 800, 1, W)).toEqual([0, 1])
})

test('the arrowhead answers a hover on its arm', () => {
  const c = channels([
    {
      x: 100,
      x2: 400,
      row: 10,
      row2: 10,
      bits: CONNECTOR_STRAIGHT | CONNECTOR_ARROW,
    },
  ])
  // the arms run from (396, 101) and (396, 109) to the tip at (400, 105)
  expect(hitAt(c, 398, 103)?.distSq).toBe(0)
})

test('connectorEnds names both ends in canvas px', () => {
  const c = channels([{ x: 100, x2: 5200, region: 1, row: 1, row2: 2 }])
  expect(connectorEnds(c, block, params, 0)).toEqual({
    x: 100,
    y: 15,
    x2: 1200,
    y2: 25,
  })
})

test('the packed lanes land at the generated offsets', () => {
  const c = channels([
    {
      x: 7,
      x2: 9,
      region: 1,
      row: 3,
      row2: 4,
      bend: 12.5,
      width: 1.5,
      color: 0xff00ff00,
      bits: 37,
    },
  ])
  const buf = connectorMark.pass.pack(c) as ArrayBuffer
  const u32 = new Uint32Array(buf)
  const f32 = new Float32Array(buf)
  const U = iface.INSTANCE_OFFSET_U32
  const F = iface.INSTANCE_OFFSET_F32
  expect([
    u32[U.x],
    u32[U.x2],
    u32[U.x2Region],
    u32[U.row],
    u32[U.row2],
  ]).toEqual([7, 9, 1, 3, 4])
  expect([f32[F.bend], f32[F.width]]).toEqual([12.5, 1.5])
  expect([u32[U.color], u32[U.bits]]).toEqual([0xff00ff00, 37])
})
