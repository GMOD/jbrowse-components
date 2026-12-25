import { clipBlock } from '../blockClipUtils.ts'
import * as center from '../shaders/lineCenterMark.iface.generated.ts'
import { GAP_Y, NO_PREV_X } from '../shaders/lineCommon.generated.ts'
import * as step from '../shaders/lineStepMark.iface.generated.ts'
import { abgrToCssRgba } from './colorFill.ts'
import { recordingContext as mockCtx } from './drawAgainstHit.ts'
import { lineCenterMark, lineMarkOf, lineStepMark } from './lineMark.ts'
import { shapeHitNearest } from './markHit.ts'
import { HIDDEN_ROW, NO_ROW_COLOR, buildRowTable } from './rowTable.ts'

import type { LineChannels, LineParams } from './lineMark.ts'

const RED = 0xff0000ff
const BLUE = 0xffff0000

// 100 bp over 1000 px: 10 px a base.
const block = {
  displayedRegionIndex: 0,
  start: 0,
  end: 100,
  screenStartPx: 0,
  screenEndPx: 1000,
  reversed: false,
}

const frame = { canvasWidth: 1000, canvasHeight: 100 }

const params: LineParams = {
  domain: [0, 10],
  origin: 0,
  lineWidth: 2,
}

function channels(
  rows: { x: number; x2: number; y: number; row?: number; color?: number }[],
  gapBp?: LineChannels['gapBp'],
): LineChannels {
  return {
    x: Uint32Array.from(rows, r => r.x),
    x2: Uint32Array.from(rows, r => r.x2),
    y: Float32Array.from(rows, r => r.y),
    row: Uint32Array.from(rows, r => r.row ?? 0),
    color: Uint32Array.from(rows, r => r.color ?? RED),
    count: rows.length,
    ...(gapBp === undefined ? {} : { gapBp }),
  }
}

// Three abutting spans, then a gap, then one more: one run of three and a
// run of one.
const stepped = channels([
  { x: 10, x2: 20, y: 2 },
  { x: 20, x2: 30, y: 6 },
  { x: 30, x2: 40, y: 4 },
  { x: 60, x2: 70, y: 8 },
])

// The f32 lane holds the sentinel as float32.
const GAP = Math.fround(GAP_Y)

// Painted px to the thousandth, since a value's y goes through the scale.
function px(calls: readonly { x: number; y: number; w: number; h: number }[]) {
  return calls.map(c =>
    [c.x, c.y, c.w, c.h].map(v => Math.round(v * 1000) / 1000),
  )
}

function u32(buf: ArrayBufferLike, stride: number, i: number, word: number) {
  return new Uint32Array(buf as ArrayBuffer)[i * stride + word]!
}

function f32(buf: ArrayBufferLike, stride: number, i: number, word: number) {
  return new Float32Array(buf as ArrayBuffer)[i * stride + word]!
}

test('the step record carries each abutting neighbour and a gap sentinel otherwise', () => {
  const buf = lineStepMark.pass.pack(stepped) as ArrayBuffer
  expect(buf.byteLength).toBe(4 * step.INSTANCE_STRIDE_BYTES)
  const words = step.INSTANCE_STRIDE_WORDS
  const prev = (i: number) => f32(buf, words, i, step.INSTANCE_OFFSET_F32.prevY)
  const next = (i: number) => f32(buf, words, i, step.INSTANCE_OFFSET_F32.nextY)
  expect([prev(0), prev(1), prev(2), prev(3)]).toEqual([GAP, 2, 6, GAP])
  // a joined next collapses onto the next instance's rise, so it is the
  // instance's own value; a gap after drops to the origin
  expect([next(0), next(1), next(2), next(3)]).toEqual([2, 6, GAP, GAP])
  expect(u32(buf, words, 1, step.INSTANCE_OFFSET_U32.color)).toBe(RED)
})

test('a step painted after a linear line keeps its own join and cap', () => {
  const { ctx } = mockCtx()
  lineCenterMark.paintBlock(ctx, stepped, block, frame, params)
  expect([ctx.lineJoin, ctx.lineCap]).toEqual(['round', 'round'])
  lineStepMark.paintBlock(ctx, stepped, block, frame, params)
  expect([ctx.lineJoin, ctx.lineCap]).toEqual(['miter', 'butt'])
})

test('a row change breaks a step run even where the spans abut', () => {
  const buf = lineStepMark.pass.pack(
    channels([
      { x: 10, x2: 20, y: 2, row: 0 },
      { x: 20, x2: 30, y: 6, row: 1 },
    ]),
  ) as ArrayBuffer
  const words = step.INSTANCE_STRIDE_WORDS
  expect(f32(buf, words, 1, step.INSTANCE_OFFSET_F32.prevY)).toBe(GAP)
  expect(f32(buf, words, 0, step.INSTANCE_OFFSET_F32.nextY)).toBe(GAP)
})

test('the linear record links each instance to the previous one on its row within the gap', () => {
  const buf = lineCenterMark.pass.pack(
    channels(
      [
        { x: 10, x2: 20, y: 2 },
        { x: 20, x2: 30, y: 6 },
        { x: 60, x2: 70, y: 8 },
      ],
      25,
    ),
  ) as ArrayBuffer
  expect(buf.byteLength).toBe(3 * center.INSTANCE_STRIDE_BYTES)
  const words = center.INSTANCE_STRIDE_WORDS
  const prevX = (i: number) =>
    u32(buf, words, i, center.INSTANCE_OFFSET_U32.prevX)
  expect([prevX(0), prevX(1), prevX(2)]).toEqual([NO_PREV_X, 10, NO_PREV_X])
  expect(f32(buf, words, 1, center.INSTANCE_OFFSET_F32.prevY)).toBe(2)
  // no gap declared: one run per row
  const joined = lineCenterMark.pass.pack(
    channels([
      { x: 10, x2: 20, y: 2 },
      { x: 60, x2: 70, y: 8 },
    ]),
  ) as ArrayBuffer
  expect(u32(joined, words, 1, center.INSTANCE_OFFSET_U32.prevX)).toBe(10)
})

// A run-length file holds one value over a long stretch in one row, whose middle
// lies far from its neighbours' though no base is missing.
test('a long span links to the spans it touches, and a hole past the gap still breaks', () => {
  const runs = channels(
    [
      { x: 0, x2: 2, y: 2 },
      { x: 2, x2: 4, y: 3 },
      { x: 4, x2: 60, y: 6 },
      { x: 60, x2: 62, y: 4 },
      { x: 80, x2: 82, y: 5 },
    ],
    4,
  )
  const buf = lineCenterMark.pass.pack(runs) as ArrayBuffer
  expect(
    [0, 1, 2, 3, 4].map(i =>
      u32(
        buf,
        center.INSTANCE_STRIDE_WORDS,
        i,
        center.INSTANCE_OFFSET_U32.prevX,
      ),
    ),
  ).toEqual([NO_PREV_X, 0, 2, 4, NO_PREV_X])
})

test('a gap per series breaks each at its own', () => {
  const rows = [0, 30, 60].map(x => ({ x, x2: x + 10, y: 2 }))
  const buf = lineCenterMark.pass.pack({
    ...channels([...rows, ...rows], [20, 40]),
    series: Uint32Array.of(0, 0, 0, 1, 1, 1),
  }) as ArrayBuffer
  expect(
    Array.from({ length: 6 }, (_, i) =>
      u32(
        buf,
        center.INSTANCE_STRIDE_WORDS,
        i,
        center.INSTANCE_OFFSET_U32.prevX,
      ),
    ),
  ).toEqual([NO_PREV_X, NO_PREV_X, NO_PREV_X, NO_PREV_X, 0, 30])
})

// The second series lies wholly past the first, where no position rule could
// tell the join between them from a step along one.
test('a series change on one row starts a new run, for either variant', () => {
  const seriesOf = {
    ...channels([
      { x: 10, x2: 20, y: 2 },
      { x: 20, x2: 30, y: 8 },
      { x: 30, x2: 40, y: 5 },
      { x: 40, x2: 50, y: 1 },
    ]),
    series: Uint32Array.of(0, 0, 1, 1),
  }
  const centerBuf = lineCenterMark.pass.pack(seriesOf) as ArrayBuffer
  const prevX = (i: number) =>
    u32(
      centerBuf,
      center.INSTANCE_STRIDE_WORDS,
      i,
      center.INSTANCE_OFFSET_U32.prevX,
    )
  expect([prevX(0), prevX(1), prevX(2), prevX(3)]).toEqual([
    NO_PREV_X,
    10,
    NO_PREV_X,
    30,
  ])
  const stepBuf = lineStepMark.pass.pack(seriesOf) as ArrayBuffer
  const prevY = (i: number) =>
    f32(stepBuf, step.INSTANCE_STRIDE_WORDS, i, step.INSTANCE_OFFSET_F32.prevY)
  expect([prevY(0), prevY(1), prevY(2), prevY(3)]).toEqual([GAP, 2, GAP, 5])
})

test('the step painter strokes a rise, the tops, the steps and a drop at each gap', () => {
  const { ctx, calls } = mockCtx()
  lineStepMark.paintBlock(ctx, stepped, block, frame, params)
  // y: value 0 at 100 px, 10 at 0 px; each edge a box `lineWidth` wide
  expect(px(calls)).toEqual([
    [99, 79, 2, 22], // rise from the origin at x 100 to y 2 (80 px)
    [99, 79, 102, 2], // top of the first span
    [199, 39, 2, 42], // step up to 6 (40 px) at the shared edge
    [199, 39, 102, 2],
    [299, 39, 2, 22], // step down to 4 (60 px)
    [299, 59, 102, 2],
    [399, 59, 2, 42], // drop to the origin at the gap
    [599, 19, 2, 82], // the second run rises from the origin
    [599, 19, 102, 2],
    [699, 19, 2, 82],
  ])
  expect(calls.every(c => c.fillStyle === abgrToCssRgba(RED))).toBe(true)
})

test("the step's ink is each instance's rise, top and drop, the stroke a highlight follows", () => {
  const ink = (i: number) => lineStepMark.ink!(stepped, block, frame, params, i)
  expect(ink(0)).toMatchObject({ left: 99, top: 79, width: 102, height: 22 })
  expect(ink(1)).toMatchObject({ left: 199, top: 39, width: 102, height: 42 })
  expect(ink(2)).toMatchObject({ left: 299, top: 39, width: 102, height: 62 })
  // a rise from the value before, the top, and a drop to the origin at the gap
  expect(ink(2)!.stroke).toEqual({
    d: 'M300 40L300 60L400 60L400 100',
    widthPx: 2,
    originX: 0,
    originY: 0,
  })
  expect(ink(3)).toMatchObject({ left: 599, width: 102 })
  expect(ink(3)!.top).toBeCloseTo(19)
  expect(ink(3)!.height).toBeCloseTo(82)
})

test('the linear painter joins midpoints on a row and dots a run start', () => {
  const c = channels(
    [
      { x: 10, x2: 20, y: 2 },
      { x: 20, x2: 30, y: 6 },
      { x: 60, x2: 70, y: 8 },
    ],
    25,
  )
  const { ctx, calls } = mockCtx()
  lineCenterMark.paintBlock(ctx, c, block, frame, params)
  expect(px(calls)).toEqual([
    [149, 79, 2, 2], // the run's first midpoint, a dot
    [149, 39, 102, 42], // to the second midpoint at 250, 40
    [649, 19, 2, 2], // past the gap, a new run's dot
  ])
  // an instance's ink is the half segments meeting at it
  expect(lineCenterMark.ink!(c, block, frame, params, 1)).toEqual({
    left: 199,
    top: 39,
    width: 52,
    height: 22,
    stroke: { d: 'M200 60L250 40', widthPx: 2, originX: 0, originY: 0 },
  })
  // a path of no length strokes nothing, so the dot is lit as its box
  const dot = lineCenterMark.ink!(c, block, frame, params, 2)!
  expect([dot.left, dot.width, dot.height, dot.stroke]).toEqual([
    649,
    2,
    2,
    undefined,
  ])
  expect(dot.top).toBeCloseTo(19)
})

test('a row the table hides paints nothing, has no ink and breaks the run around it', () => {
  const c = channels([
    { x: 10, x2: 20, y: 2, row: 0 },
    { x: 20, x2: 30, y: 6, row: 1 },
    { x: 30, x2: 40, y: 4, row: 0 },
  ])
  const table = buildRowTable(
    Uint32Array.of(0, HIDDEN_ROW),
    Uint32Array.of(NO_ROW_COLOR, NO_ROW_COLOR),
  )
  const banded: LineParams = { ...params, rowHeight: 50, rowTable: table }
  const { ctx, calls } = mockCtx()
  lineStepMark.paintBlock(ctx, c, block, frame, banded)
  expect(calls.every(r => r.y < 50)).toBe(true)
  expect(lineStepMark.ink!(c, block, frame, banded, 1)).toBeUndefined()
  expect(lineStepMark.ink!(c, block, frame, banded, 2)).toBeDefined()
})

test('a row color override paints the row', () => {
  const c = channels([{ x: 10, x2: 20, y: 2, row: 0 }])
  const table = buildRowTable(Uint32Array.of(0), Uint32Array.of(BLUE))
  const { ctx, calls } = mockCtx()
  lineStepMark.paintBlock(ctx, c, block, frame, { ...params, rowTable: table })
  expect(calls[0]!.fillStyle).toBe(abgrToCssRgba(BLUE))
})

// Two series on one row that cross, the second drawn over the first, so the
// second's instances are asked first. A cursor on the first series' stroke,
// inside the box the second's crossing stroke lies in, answers the first.
describe('a hover where two series cross answers the stroke under the cursor', () => {
  const crossing = (
    rows: { x: number; x2: number; y: number }[],
  ): LineChannels => ({ ...channels(rows), series: Uint32Array.of(0, 0, 1, 1) })
  const hitAt = (
    shape: typeof lineStepMark,
    c: LineChannels,
    reversed: boolean,
    x: number,
    y: number,
  ) =>
    shapeHitNearest(shape)!(
      c,
      { ...block, reversed },
      frame,
      params,
      reversed ? frame.canvasWidth - x : x,
      y,
      [3, 2, 1, 0],
      64,
    )

  // midpoints (150, 90) to (450, 10), and (150, 10) to (450, 90)
  test.each([false, true])('linear, reversed %s', reversed => {
    const c = crossing([
      { x: 10, x2: 20, y: 1 },
      { x: 40, x2: 50, y: 9 },
      { x: 10, x2: 20, y: 9 },
      { x: 40, x2: 50, y: 1 },
    ])
    // each half of a segment answers the instance at its own end
    for (const [x, y, index] of [
      [225, 70, 0],
      [375, 30, 1],
      [225, 30, 2],
      [375, 70, 3],
    ] as const) {
      expect(hitAt(lineCenterMark, c, reversed, x, y)).toMatchObject({
        index,
        distSq: 0,
      })
    }
    expect(hitAt(lineCenterMark, c, reversed, 225, 75)?.index).toBe(0)
  })

  // the first steps up at x 200 to a top at y 20, the second down to y 80
  test.each([false, true])('step, reversed %s', reversed => {
    const c = crossing([
      { x: 10, x2: 20, y: 2 },
      { x: 20, x2: 30, y: 8 },
      { x: 10, x2: 20, y: 8 },
      { x: 20, x2: 30, y: 2 },
    ])
    expect(hitAt(lineStepMark, c, reversed, 250, 20)).toMatchObject({
      index: 1,
      distSq: 0,
    })
    expect(hitAt(lineStepMark, c, reversed, 250, 80)).toMatchObject({
      index: 3,
      distSq: 0,
    })
    expect(hitAt(lineStepMark, c, reversed, 250, 25)?.index).toBe(1)
  })
})

test('interpolate picks the variant', () => {
  expect(lineMarkOf('step', false)).toBe(lineStepMark)
  expect(lineMarkOf('linear', false)).toBe(lineCenterMark)
})

test('a linear line over earlier marks unions in a layer of its own', () => {
  const over = lineMarkOf('linear', true)
  expect(lineCenterMark.pass.blendState).toEqual({ op: 'max' })
  expect(over.pass.blendState).toEqual({ op: 'union' })
  expect({ ...over.pass, blendState: undefined }).toEqual({
    ...lineCenterMark.pass,
    blendState: undefined,
    pack: over.pass.pack,
  })
  expect(lineMarkOf('step', true)).toBe(lineStepMark)
})

test('under a threshold a step is stroked once per band, a rise across the cut changing color at it', () => {
  const c = channels([
    { x: 10, x2: 20, y: 2 },
    { x: 20, x2: 30, y: 8 },
  ])
  c.colorValue = c.y
  const { ctx, calls } = mockCtx()
  lineStepMark.paintBlock(ctx, c, block, frame, {
    ...params,
    colorScale: { cuts: [5], colors: Uint32Array.of(RED, BLUE) },
    colorFromY: true,
  })
  const red = abgrToCssRgba(RED)
  const blue = abgrToCssRgba(BLUE)
  expect(calls.map(r => [r.fillStyle, ...px([r])[0]!])).toEqual([
    // below the cut at y 5 (50 px): the first rise, the first top, and the
    // lower halves of the joint's rise and the final drop
    [red, 99, 79, 2, 22],
    [red, 99, 79, 102, 2],
    [red, 199, 49, 2, 32],
    [red, 299, 49, 2, 52],
    // above it: the upper halves and the second top
    [blue, 199, 19, 2, 32],
    [blue, 199, 19, 102, 2],
    [blue, 299, 19, 2, 32],
  ])
})

// A gray ramp, so a color names its position: entry i is gray level i.
const GRAY = Uint8Array.from({ length: 256 * 4 }, (_, i) =>
  i % 4 === 3 ? 255 : Math.floor(i / 4),
)

test('under a ramp a rise is stroked through the ramp, a band at a time, as the shader reads it', () => {
  const c = channels([
    { x: 10, x2: 20, y: 1 },
    { x: 20, x2: 30, y: 9 },
  ])
  c.colorValue = c.y
  const { ctx, calls } = mockCtx()
  lineStepMark.paintBlock(ctx, c, block, frame, {
    ...params,
    colorScale: { domain: [0, 10], scale: 'linear', lut: GRAY },
    colorFromY: true,
  })
  const grays = calls.map(r => {
    const m = /rgba\((\d+),\d+,\d+/.exec(r.fillStyle as string)!
    return { level: Number(m[1]), top: r.y }
  })
  // many colors, darker low and lighter high, as the GPU's per-fragment read
  expect(new Set(grays.map(g => g.level)).size).toBeGreaterThan(10)
  const high = grays.filter(g => g.top < 20)
  const low = grays.filter(g => g.top > 80)
  expect(Math.min(...high.map(g => g.level))).toBeGreaterThan(
    Math.max(...low.map(g => g.level)),
  )
})

test('a line on a cut takes the color above it, the cut compared in float32 as the shader does', () => {
  const c = channels([
    { x: 10, x2: 20, y: 0.7 },
    { x: 20, x2: 30, y: 0.7 },
  ])
  c.colorValue = c.y
  const { ctx, calls } = mockCtx()
  lineCenterMark.paintBlock(ctx, c, block, frame, {
    ...params,
    domain: [0, 1],
    colorScale: { cuts: [0.7], colors: Uint32Array.of(RED, BLUE) },
    colorFromY: true,
  })
  expect(calls.length).toBeGreaterThan(0)
  expect(new Set(calls.map(r => r.fillStyle))).toEqual(
    new Set([abgrToCssRgba(BLUE)]),
  )
})

// Both tops draw clamped onto the band's top edge, where a clamped cut at 15
// would land too and tie with each.
test('past the domain, a step top takes its own side of a cut past the domain', () => {
  const c = channels([
    { x: 10, x2: 20, y: 12 },
    { x: 60, x2: 70, y: 20 },
  ])
  c.colorValue = c.y
  const { ctx, calls } = mockCtx()
  lineStepMark.paintBlock(ctx, c, block, frame, {
    ...params,
    colorScale: { cuts: [15], colors: Uint32Array.of(RED, BLUE) },
    colorFromY: true,
  })
  const tops = calls.filter(r => r.w > r.h)
  expect(tops.map(r => [r.x < 500, r.fillStyle])).toEqual([
    [true, abgrToCssRgba(RED)],
    [false, abgrToCssRgba(BLUE)],
  ])
})

test('a threshold over another field colors each instance by its own value', () => {
  const c = channels([
    { x: 10, x2: 20, y: 9 },
    { x: 20, x2: 30, y: 9 },
  ])
  c.colorValue = Float32Array.of(0, 100)
  const { ctx, calls } = mockCtx()
  lineStepMark.paintBlock(ctx, c, block, frame, {
    ...params,
    colorScale: { cuts: [50], colors: Uint32Array.of(RED, BLUE) },
  })
  const tops = calls.filter(r => r.w > 50)
  expect(tops.map(r => r.fillStyle)).toEqual([
    abgrToCssRgba(RED),
    abgrToCssRgba(BLUE),
  ])
})

test('along y, a row the table recolors paints its override', () => {
  const c = channels([
    { x: 10, x2: 20, y: 2 },
    { x: 20, x2: 30, y: 8 },
  ])
  c.colorValue = c.y
  const GREEN = 0xff00ff00
  const table = buildRowTable(Uint32Array.of(0), Uint32Array.of(GREEN))
  const { ctx, calls } = mockCtx()
  lineStepMark.paintBlock(ctx, c, block, frame, {
    ...params,
    colorScale: { cuts: [5], colors: Uint32Array.of(RED, BLUE) },
    colorFromY: true,
    rowTable: table,
  })
  expect(new Set(calls.map(r => r.fillStyle))).toEqual(
    new Set([abgrToCssRgba(GREEN)]),
  )
})

test('the uniforms say whether the color field is the plotted y', () => {
  const clip = clipBlock(block, frame.canvasWidth, frame.canvasHeight, {
    x: 1,
    y: 1,
  })!
  const colorFromY = (p: LineParams) => {
    const scratch = new ArrayBuffer(step.UNIFORMS_SIZE_BYTES)
    lineStepMark.writeUniforms(scratch, clip, block, frame, p)
    return new Int32Array(scratch)[step.UNIFORM_OFFSET_I32.colorFromY]
  }
  expect(colorFromY(params)).toBe(0)
  expect(colorFromY({ ...params, colorFromY: true })).toBe(1)
})
