import { connectorPlacement } from '../../../packages/render-core/src/marks/connectorPlacement.ts'
import { viewRegionUniforms } from '../../../packages/render-core/src/marks/linkMark.ts'
import * as bar from '../../../packages/render-core/src/shaders/barMark.generated.ts'
import * as connector from '../../../packages/render-core/src/shaders/connectorMark.generated.ts'
import { extendToMinWidthPx } from '../../../packages/render-core/src/shaders/hpmath.js.generated.ts'
import * as lineCenter from '../../../packages/render-core/src/shaders/lineCenterMark.generated.ts'
import {
  GAP_Y,
  NO_PREV_X,
} from '../../../packages/render-core/src/shaders/lineCommon.generated.ts'
import * as lineStep from '../../../packages/render-core/src/shaders/lineStepMark.generated.ts'
import { SMALL_POINT_MAX_DIAMETER } from '../../../packages/render-core/src/shaders/pointGlyph.generated.ts'
import { crispSquareTopLeftPx } from '../../../packages/render-core/src/shaders/pointGlyph.js.generated.ts'
import * as point from '../../../packages/render-core/src/shaders/pointMark.generated.ts'
import {
  pointYPx,
  valueToYPxScaled,
} from '../../../packages/render-core/src/shaders/pointMark.js.generated.ts'
import {
  drawnRowHeightPx,
  rowBandOffsetPx,
} from '../../../packages/render-core/src/shaders/rowRect.js.generated.ts'
import * as span from '../../../packages/render-core/src/shaders/spanMark.generated.ts'
import {
  abgr,
  box,
  boxShape,
  defineFixture,
  paintOver,
  rgba,
  union,
} from '../fixture.ts'

import type { BlendState } from '../../../packages/render-core/src/hal/types.ts'
import type { ConnectorPlacement } from '../../../packages/render-core/src/marks/connectorPlacement.ts'
import type { LinkRegion } from '../../../packages/render-core/src/marks/linkRegion.ts'
import type { Budget, PixelFixture, Rgba, Shape } from '../fixture.ts'

const SHADERS = 'packages/render-core/src/shaders'
const W = 200
const H = 60
const START = 20000
const BP_PER_PX = 3.7
const bp = (px: number) => Math.round(START + px * BP_PER_PX)
const px = (b: number) => (b - START) / BP_PER_PX
const BP_RANGE: [number, number, number] = [START, 0, W * BP_PER_PX]
const DOMAIN = [0, 100] as const

const zero4: [number, number, number, number] = [0, 0, 0, 0]
const NO_RAMP = {
  rampMode: 0,
  rampMin: 0,
  rampMax: 1,
  rampMidNorm: 0.5,
  colorCutCount: 0,
  colorCuts: [zero4, zero4] as [typeof zero4, typeof zero4],
  colorBands: [
    zero4,
    zero4,
    zero4,
    zero4,
    zero4,
    zero4,
    zero4,
    zero4,
    zero4,
  ] as [
    typeof zero4,
    typeof zero4,
    typeof zero4,
    typeof zero4,
    typeof zero4,
    typeof zero4,
    typeof zero4,
    typeof zero4,
    typeof zero4,
  ],
  noValueColor: zero4,
}

const PALETTE = [
  [31, 119, 180],
  [214, 39, 40],
  [44, 160, 44],
  [148, 103, 189],
] as const

// ---- point ----

interface Point {
  x: number
  value: number
  glyph: number
}

function pointUniforms(radiusPx: number, rule: number, minWidthPx = 0) {
  return (dpr: number) => ({
    bpRangeX: BP_RANGE,
    canvasHeight: H,
    domainMin: DOMAIN[0],
    domainMax: DOMAIN[1],
    valueScaleType: 0,
    valueSymlogConstant: 1,
    ...NO_RAMP,
    zero: 0,
    viewportWidth: W,
    radiusPx,
    triangleRadiusYPx: radiusPx,
    rowHeight: H,
    rowOffsetPx: 0,
    reverse: 0,
    insetPx: 0,
    devicePixelRatio: dpr,
    rowTableKeys: -1,
    rule,
    minWidthPx,
  })
}

const valueY = (value: number) =>
  pointYPx(value, DOMAIN[0], DOMAIN[1], H, 0, 0, 1)

function glyphShape(p: Point, r: number): Shape['inside'] {
  const cx = px(bp(p.x))
  const cy = valueY(p.value)
  const crisp =
    p.glyph === point.GLYPH_DISC && 2 * r <= SMALL_POINT_MAX_DIAMETER
  switch (crisp ? point.GLYPH_SQUARE : p.glyph) {
    case point.GLYPH_TRIANGLE:
      return (x, y) => {
        const lx = (x - cx) / r
        const ly = (cy - y) / r
        return ly <= 1 && Math.abs(lx) <= (ly + 1) / 2
      }
    case point.GLYPH_DIAMOND:
      return (x, y) =>
        Math.abs(x - cx) + Math.abs(y - cy) <= r * point.DIAMOND_GLYPH_SCALE
    case point.GLYPH_SQUARE: {
      const d = 2 * r
      const left = crispSquareTopLeftPx(cx, d)
      const top = crispSquareTopLeftPx(cy, d)
      return box(left, top, left + d, top + d)
    }
    default:
      return (x, y) => Math.hypot(x - cx, y - cy) <= r
  }
}

function pointFixture(
  name: string,
  about: string,
  radiusPx: number,
  points: Point[],
  budget?: Budget,
) {
  const color = (i: number) => PALETTE[i % PALETTE.length]!
  return defineFixture({
    name,
    slang: `${SHADERS}/pointMark.slang`,
    about,
    mod: point,
    width: W,
    height: H,
    count: points.length,
    instances: {
      x: points.map(p => bp(p.x)),
      x2: points.map(p => bp(p.x)),
      y: points.map(p => p.value),
      color: points.map((_, i) => abgr(color(i))),
      glyph: points.map(p => p.glyph),
      row: points.map(() => 0),
    },
    uniforms: pointUniforms(radiusPx, 0),
    reference: paintOver(
      points.map((p, i) => ({
        inside: glyphShape(p, radiusPx),
        color: rgba(color(i)),
      })),
    ),
    budget,
  })
}

const scattered = (n: number, spacing: number, glyphs: number[]): Point[] =>
  Array.from({ length: n }, (_, i) => ({
    x: 9.3 + i * spacing + ((i * 7) % 3) * 0.37,
    value: 12.4 + ((i * 37) % 76) + 0.31 * i,
    glyph: glyphs[i % glyphs.length]!,
  }))
const { GLYPH_DISC, GLYPH_TRIANGLE, GLYPH_DIAMOND, GLYPH_SQUARE } = point

// [x px, x2 px, value]: sub-pixel ends; the last two abut at one value, as
// adjacent segments' means do.
const RULES = [
  [6.3, 48.7, 81.3],
  [55.1, 55.4, 63.7],
  [62.6, 110.2, 40.45],
  [120.3, 150.65, 22.1],
  [150.65, 191.2, 22.1],
] as const
const RULE_RADIUS = 1.3
const RULE_MIN_WIDTH = 2

const ruleFixture = defineFixture({
  name: 'mark-rule',
  slang: `${SHADERS}/pointMark.slang`,
  about: `rules ${2 * RULE_RADIUS} px thick across sub-pixel extents, the last two abutting`,
  mod: point,
  width: W,
  height: H,
  count: RULES.length,
  instances: {
    x: RULES.map(r => bp(r[0])),
    x2: RULES.map(r => bp(r[1])),
    y: RULES.map(r => r[2]),
    color: RULES.map(() => abgr(PALETTE[0])),
    glyph: RULES.map(() => 0),
    row: RULES.map(() => 0),
  },
  uniforms: pointUniforms(RULE_RADIUS, 1, RULE_MIN_WIDTH),
  reference: paintOver(
    RULES.map(([x1, x2, value]) => {
      const a = px(bp(x1))
      const b = extendToMinWidthPx(a, px(bp(x2)), RULE_MIN_WIDTH)
      const cy = valueY(value)
      return {
        inside: box(
          Math.min(a, b),
          cy - RULE_RADIUS,
          Math.max(a, b),
          cy + RULE_RADIUS,
        ),
        color: rgba(PALETTE[0]),
      }
    }),
  ),
  budget: { meanErr: 0.05 },
})

// ---- span ----

interface Span {
  x: number
  x2: number
  row: number
  color: number
}

function spanFixture(
  name: string,
  about: string,
  spans: Span[],
  rowHeight: number,
  rowProportion: number,
  minCellPx: number,
  rows: 'exact' | 'device' = 'exact',
) {
  const offset = rowBandOffsetPx(rowHeight, rowProportion)
  const band = drawnRowHeightPx(rowHeight, rowProportion)
  const scene = (dpr: number) => {
    const onDevicePx = (y: number) =>
      rows === 'device' ? Math.round(y * dpr) / dpr : y
    return paintOver(
      spans.map(s => {
        const a = px(bp(s.x))
        const b = extendToMinWidthPx(a, px(bp(s.x2)), minCellPx)
        const top = offset + rowHeight * s.row
        const t = onDevicePx(top)
        const bottom = Math.max(onDevicePx(top + band), t + 1 / dpr)
        return boxShape(
          Math.min(a, b),
          t,
          Math.max(a, b),
          rows === 'device' ? bottom : top + band,
          rgba(PALETTE[s.color]!),
        )
      }),
    )
  }
  const scenes = new Map<number, ReturnType<typeof scene>>()
  return defineFixture({
    name,
    slang: `${SHADERS}/spanMark.slang`,
    about,
    mod: span,
    width: W,
    height: H,
    count: spans.length,
    instances: {
      x: spans.map(s => bp(s.x)),
      x2: spans.map(s => bp(s.x2)),
      row: spans.map(s => s.row),
      color: spans.map(s => abgr(PALETTE[s.color]!)),
    },
    uniforms: dpr => ({
      bpRangeX: BP_RANGE,
      canvasHeight: H,
      devicePixelRatio: dpr,
      minCellDenomPx: W,
      minCellPx,
      zero: 0,
      rowHeight,
      rowProportion,
      scrollTop: 0,
      rowTableKeys: -1,
      ...NO_RAMP,
    }),
    reference: (x, y, dpr) => {
      let f = scenes.get(dpr)
      if (!f) {
        f = scene(dpr)
        scenes.set(dpr, f)
      }
      return f(x, y)
    },
  })
}

const sparseSpans: Span[] = Array.from({ length: 24 }, (_, i) => {
  const x = 4.3 + ((i * 53.7) % 180)
  return {
    x,
    x2: x + (i % 4 === 0 ? 0.4 : 3.6 + ((i * 11) % 30) * 0.83),
    row: i % 8,
    color: i % 4,
  }
})

// Run-merged cells tiling each row, as MAF draws them: widths from a fifth of
// a pixel to a few, every edge shared with the next cell's.
const tilingSpans: Span[] = []
for (let row = 0; row < 10; row++) {
  let x = 0.37 * row
  let i = 0
  while (x < W) {
    const width = i % 5 === 0 ? 2.9 : 0.2 + ((i * 7 + row) % 9) * 0.13
    tilingSpans.push({ x, x2: x + width, row, color: (i + row) % 4 })
    x += width
    i++
  }
}

// ---- step line ----

const valueYPx = (v: number) =>
  valueToYPxScaled(v, DOMAIN[0], DOMAIN[1], H, 0, 1)

type Span3 = readonly [number, number, number]

// [x px, x2 px, value]; a gap after the third run drops to the origin
const WIDE_STEPS = [
  [5.4, 30.2, 20.3],
  [30.2, 61.7, 55.8],
  [61.7, 80.3, 37.15],
  [95.6, 120.1, 70.4],
  [120.1, 150.9, 70.4],
  [150.9, 160.2, 12.6],
  [160.2, 194.7, 88.3],
] as const satisfies readonly Span3[]
const STEP_ALPHA = 0.6
const ORIGIN = 0

function abuts(
  a: readonly number[] | undefined,
  b: readonly number[] | undefined,
) {
  return a !== undefined && b !== undefined && bp(a[1]!) === bp(b[0]!)
}

// Bins 0.7 to 2.1 px wide, a joint in nearly every pixel column.
function denseSteps(value: (i: number) => number) {
  const steps: Span3[] = []
  let x = 4.2
  let i = 0
  while (x < W - 6) {
    const width = 0.7 + ((i * 7) % 5) * 0.35
    steps.push([x, x + width, value(i)])
    x += width
    i++
  }
  return steps
}

// Bins with a gap on both sides, most narrower than the stroke.
const ISOLATED_STEPS = Array.from({ length: 18 }, (_, i): Span3 => {
  const x = 6.3 + i * 10.7
  return [x, x + 0.3 + (i % 7) * 0.28, 25 + ((i * 37) % 70)]
})

// The packer's neighbours: the value before where it abuts, and the instance's
// own where the next one does, which rises from there itself.
function stepNeighbours(steps: readonly Span3[]) {
  return {
    prevY: steps.map((s, i) =>
      abuts(steps[i - 1], s) ? steps[i - 1]![2] : GAP_Y,
    ),
    nextY: steps.map((s, i) => (abuts(s, steps[i + 1]) ? s[2] : GAP_Y)),
  }
}

// The step's one color over the union of its quads.
function stepShape(
  steps: readonly Span3[],
  lineWidth: number,
  color: Rgba,
): Shape {
  const { prevY, nextY } = stepNeighbours(steps)
  const hw = lineWidth / 2
  const pieces: Shape['inside'][] = []
  steps.forEach(([x1v, x2v, v], i) => {
    const x1 = px(bp(x1v))
    const x2 = px(bp(x2v))
    const y = valueYPx(v)
    const prev = valueYPx(prevY[i] === GAP_Y ? ORIGIN : prevY[i]!)
    const next = valueYPx(nextY[i] === GAP_Y ? ORIGIN : nextY[i]!)
    pieces.push(
      box(x1 - hw, Math.min(prev, y) - hw, x1 + hw, Math.max(prev, y) + hw),
      box(x1 - hw, y - hw, x2 + hw, y + hw),
      box(x2 - hw, Math.min(y, next) - hw, x2 + hw, Math.max(y, next) + hw),
    )
  })
  return union(color, pieces)
}

interface StepSeries {
  steps: readonly Span3[]
  ink: readonly [number, number, number]
}

const WIDE_SERIES: StepSeries = { steps: WIDE_STEPS, ink: PALETTE[1] }

function stepFixture({
  name,
  about,
  lineWidth,
  series = [WIDE_SERIES],
  alpha = STEP_ALPHA,
  budget,
}: {
  name: string
  about: string
  lineWidth: number
  series?: readonly StepSeries[]
  alpha?: number
  budget?: Budget
}) {
  const steps = series.flatMap(s => s.steps)
  const neighbours = series.map(s => stepNeighbours(s.steps))
  return defineFixture({
    name,
    slang: `${SHADERS}/lineStepMark.slang`,
    about,
    mod: lineStep,
    width: W,
    height: H,
    count: steps.length,
    instances: {
      x: steps.map(s => bp(s[0])),
      x2: steps.map(s => bp(s[1])),
      y: steps.map(s => s[2]),
      color: series.flatMap(s => s.steps.map(() => abgr(s.ink, alpha))),
      row: steps.map(() => 0),
      prevY: neighbours.flatMap(n => n.prevY),
      nextY: neighbours.flatMap(n => n.nextY),
    },
    uniforms: dpr => ({
      bpRangeX: BP_RANGE,
      canvasHeight: H,
      domainMin: DOMAIN[0],
      domainMax: DOMAIN[1],
      valueScaleType: 0,
      valueSymlogConstant: 1,
      ...NO_RAMP,
      colorFromY: 0,
      rowHeight: H,
      rowBandPx: H,
      rowOffsetPx: 0,
      origin: ORIGIN,
      lineWidth,
      zero: 0,
      viewportWidth: W,
      devicePixelRatio: dpr,
      rowTableKeys: -1,
    }),
    translucent: alpha < 1 ? alpha : undefined,
    reference: paintOver(
      series.map(s => stepShape(s.steps, lineWidth, rgba(s.ink, alpha))),
    ),
    budget,
  })
}

// ---- linear line over earlier marks ----

const BAR_FILL = [222, 222, 222] as const
const LINE_INK = [40, 40, 40] as const

// [x px, x2 px, value]: light bars from the origin, which the line crosses
const UNDER_BARS: readonly Span3[] = [
  [30.4, 75.9, 85.2],
  [75.9, 121.3, 60.7],
  [121.3, 166.8, 92.4],
]

// [x px, x2 px, value]: the spans whose midpoints the line joins
const LINE_SPANS: readonly Span3[] = Array.from({ length: 24 }, (_, i) => {
  const x = 4.6 + i * 7.9
  return [x, x + 6.1, 50 + 38 * Math.sin(i * 0.9)] as const
})

const LINE_ALPHA = 0.6

// [x px, x2 px, value]: spans 0.7-2.1 px wide, a joint in nearly every pixel
// column, the value swinging every few
const DENSE_LINE_SPANS = denseSteps(i => 50 + 35 * Math.sin(i * 1.7))

const barShapes = UNDER_BARS.map(([x1, x2, v]) =>
  boxShape(px(bp(x1)), valueYPx(v), px(bp(x2)), H, rgba(BAR_FILL)),
)

const underBars = defineFixture({
  name: 'mark-bar-under',
  slang: `${SHADERS}/barMark.slang`,
  about: 'light bars a later mark draws over',
  mod: bar,
  width: W,
  height: H,
  count: UNDER_BARS.length,
  instances: {
    x: UNDER_BARS.map(s => bp(s[0])),
    x2: UNDER_BARS.map(s => bp(s[1])),
    y: UNDER_BARS.map(s => s[2]),
    color: UNDER_BARS.map(() => abgr(BAR_FILL)),
    row: UNDER_BARS.map(() => 0),
  },
  uniforms: dpr => ({
    bpRangeX: BP_RANGE,
    canvasHeight: H,
    domainMin: DOMAIN[0],
    domainMax: DOMAIN[1],
    valueScaleType: 0,
    valueSymlogConstant: 1,
    ...NO_RAMP,
    originYPx: H,
    rowHeight: H,
    rowBandPx: H,
    rowOffsetPx: 0,
    zero: 0,
    minCellDenomPx: W,
    minWidthPx: 0,
    devicePixelRatio: dpr,
    rowTableKeys: -1,
  }),
  reference: paintOver(barShapes),
})

function capsule(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  hw: number,
): Shape['inside'] {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  return (x, y) => {
    const t =
      len2 > 0
        ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2))
        : 0
    return Math.hypot(x - ax - t * dx, y - ay - t * dy) <= hw
  }
}

// The line's one color over the union of its capsules, as the reference draws
// it.
function lineShape(
  spans: readonly Span3[],
  lineWidth: number,
  color: Rgba,
): Shape {
  const mid = ([x1, x2]: Span3) => (px(bp(x1)) + px(bp(x2))) / 2
  const pieces = spans.map((s, i) => {
    const prev = spans[i - 1] ?? s
    return capsule(
      mid(prev),
      valueYPx(prev[2]),
      mid(s),
      valueYPx(s[2]),
      lineWidth / 2,
    )
  })
  return union(color, pieces)
}

function linearLineFixture({
  name,
  about,
  lineWidth,
  spans = LINE_SPANS,
  ink = LINE_INK,
  alpha = 1,
  blendState,
  under = [],
  underShapes = [],
  over = [],
  overShapes = [],
  budget,
}: {
  name: string
  about: string
  lineWidth: number
  spans?: readonly Span3[]
  ink?: readonly [number, number, number]
  alpha?: number
  blendState?: BlendState
  under?: readonly PixelFixture[]
  underShapes?: readonly Shape[]
  over?: readonly PixelFixture[]
  overShapes?: readonly Shape[]
  budget?: Budget
}) {
  return defineFixture({
    name,
    slang: `${SHADERS}/lineCenterMark.slang`,
    about,
    mod: lineCenter,
    width: W,
    height: H,
    count: spans.length,
    instances: {
      x: spans.map(s => bp(s[0])),
      x2: spans.map(s => bp(s[1])),
      y: spans.map(s => s[2]),
      color: spans.map(() => abgr(ink, alpha)),
      row: spans.map(() => 0),
      prevX: spans.map((_, i) => (i > 0 ? bp(spans[i - 1]![0]) : NO_PREV_X)),
      prevX2: spans.map((_, i) => (i > 0 ? bp(spans[i - 1]![1]) : 0)),
      prevY: spans.map((_, i) => (i > 0 ? spans[i - 1]![2] : 0)),
    },
    uniforms: dpr => ({
      bpRangeX: BP_RANGE,
      canvasHeight: H,
      domainMin: DOMAIN[0],
      domainMax: DOMAIN[1],
      valueScaleType: 0,
      valueSymlogConstant: 1,
      ...NO_RAMP,
      colorFromY: 0,
      rowHeight: H,
      rowBandPx: H,
      rowOffsetPx: 0,
      origin: 0,
      lineWidth,
      zero: 0,
      viewportWidth: W,
      devicePixelRatio: dpr,
      rowTableKeys: -1,
    }),
    translucent: alpha < 1 && under.length === 0 ? alpha : undefined,
    reference: paintOver([
      ...underShapes,
      lineShape(spans, lineWidth, rgba(ink, alpha)),
      ...overShapes,
    ]),
    blendState,
    under,
    over,
    budget,
  })
}

const UNION: BlendState = { op: 'union' }

// Read at one sample, where the bars' own edges are the largest error, so
// the gate is the mean: under a max blend the line is missing across every
// bar and these fixtures score 3-7.5%, unioned in a layer 0.4-0.8%.
const OVER_MARKS_BUDGET: Budget = { meanErr: 0.015 }

// [x px, x2 px, value]: a second series, lighter, which the first crosses
const SECOND_SPANS: readonly Span3[] = Array.from({ length: 20 }, (_, i) => {
  const x = 9.1 + i * 9.3
  return [x, x + 7.2, 30 + 25 * Math.cos(i * 0.7)] as const
})
const SECOND_INK = [70, 130, 180] as const

const secondLine = linearLineFixture({
  name: 'mark-line-linear-second',
  about: 'a lighter linear line over the bars, under another',
  lineWidth: 2,
  spans: SECOND_SPANS,
  ink: SECOND_INK,
  blendState: UNION,
  under: [underBars],
})

// Points at the line's own joints, which a later layer draws over it.
const OVER_POINTS: Point[] = LINE_SPANS.filter((_, i) => i % 3 === 1).map(
  ([x1, x2, value], i) => ({
    x: (x1 + x2) / 2,
    value,
    glyph: [GLYPH_DISC, GLYPH_SQUARE, GLYPH_DIAMOND][i % 3]!,
  }),
)
const OVER_POINT_RADIUS = 2.6
const overPoints = pointFixture(
  'mark-point-over-line',
  'points a later mark draws over a line',
  OVER_POINT_RADIUS,
  OVER_POINTS,
)
const overPointShapes = OVER_POINTS.map((p, i) => ({
  inside: glyphShape(p, OVER_POINT_RADIUS),
  color: rgba(PALETTE[i % PALETTE.length]!),
}))

// ---- connector ----

type Pt = readonly [number, number]

const CUBIC_BUCKET_PX = 4

// The butt-capped stroke of a placed cubic, off chords under half a pixel long
// wherever the curve is near the canvas.
function strokedCubic(p: ConnectorPlacement): Shape['inside'] {
  const at = (t: number): Pt => {
    const s = 1 - t
    const [a, b, c, d] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]
    return [
      a * p.x0 + b * p.x1 + c * p.x2 + d * p.x3,
      a * p.y0 + b * p.y1 + c * p.y2 + d * p.y3,
    ]
  }
  const hw = p.strokePx / 2
  const buckets = new Map<string, (readonly [Pt, Pt])[]>()
  const cell = (v: number) => Math.floor(v / CUBIC_BUCKET_PX)
  const keep = (a: Pt, b: Pt) => {
    for (
      let i = cell(Math.min(a[0], b[0]) - hw);
      i <= cell(Math.max(a[0], b[0]) + hw);
      i++
    ) {
      for (
        let j = cell(Math.min(a[1], b[1]) - hw);
        j <= cell(Math.max(a[1], b[1]) + hw);
        j++
      ) {
        const key = `${i},${j}`
        buckets.set(key, [...(buckets.get(key) ?? []), [a, b]])
      }
    }
  }
  const split = (t0: number, a: Pt, t1: number, b: Pt, depth: number) => {
    // a hook reaches no further off its chord than a handle
    const offCanvas =
      Math.max(a[0], b[0]) < -connector.CONNECTOR_MAX_HANDLE_PX ||
      Math.min(a[0], b[0]) > W + connector.CONNECTOR_MAX_HANDLE_PX
    if (depth > 6 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5) {
      keep(a, b)
    } else if (depth <= 6 || !offCanvas) {
      const t = (t0 + t1) / 2
      const m = at(t)
      split(t0, a, t, m, depth + 1)
      split(t, m, t1, b, depth + 1)
    }
  }
  split(0, at(0), 1, at(1), 0)
  return (x, y) =>
    (buckets.get(`${cell(x)},${cell(y)}`) ?? []).some(([a, b]) => {
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      const t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)
      return (
        t >= -0.01 &&
        t <= 1.01 &&
        Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) <= hw
      )
    })
}

const {
  CONNECTOR_LEADING_2,
  CONNECTOR_MINUS_1,
  CONNECTOR_MINUS_2,
  CONNECTOR_RUN_FIRST,
  CONNECTOR_RUN_LAST,
} = connector
// The handle leaves the first end leftward, away from an end to its right.
const HOOK_RIGHT = CONNECTOR_LEADING_2 | CONNECTOR_MINUS_1

const CONNECTOR_BP_PER_PX = 8
const CONNECTOR_ANCHOR = 100_000_000
const connectorBp = (at: number) =>
  Math.round(CONNECTOR_ANCHOR + at * CONNECTOR_BP_PER_PX)

// The second region is drawn right to left about the same px.
const CONNECTOR_REGIONS: readonly LinkRegion[] = [1, -1].map(sign => ({
  anchorPx: 0,
  anchorBp: CONNECTOR_ANCHOR,
  signedPxPerBp: sign / CONNECTOR_BP_PER_PX,
}))

interface Connector {
  /** Canvas px of the two ends. */
  x: number
  x2: number
  row: number
  row2: number
  bend: number
  bits: number
  onReversed?: boolean
}

const ELSEWHERE_REGION: LinkRegion = {
  anchorPx: -5000,
  anchorBp: 0,
  signedPxPerBp: 1 / CONNECTOR_BP_PER_PX,
}

function connectorFixture(
  name: string,
  about: string,
  connectors: readonly Connector[],
  budget: Budget,
  // the displayed region drawing, in a view of many more
  own = 0,
) {
  const regions = Array.from(
    { length: own === 0 ? CONNECTOR_REGIONS.length : 1000 },
    (_, i) => CONNECTOR_REGIONS[i - own] ?? ELSEWHERE_REGION,
  )
  const params = {
    regions,
    rowOffsetPx: 5,
    rowPitchPx: 8,
    arrowPx: 4,
  }
  const channels = {
    x: Uint32Array.from(connectors, c => connectorBp(c.x)),
    x2: Uint32Array.from(connectors, c =>
      connectorBp(c.onReversed ? -c.x2 : c.x2),
    ),
    x2Region: Uint32Array.from(connectors, c => (c.onReversed ? own + 1 : own)),
    row: Uint32Array.from(connectors, c => c.row),
    row2: Uint32Array.from(connectors, c => c.row2),
    bend: Float32Array.from(connectors, c => c.bend),
    width: new Float32Array(connectors.length).fill(1.5),
    color: Uint32Array.from(connectors, (_, i) =>
      abgr(PALETTE[i % PALETTE.length]!),
    ),
    bits: Uint8Array.from(connectors, c => c.bits),
    count: connectors.length,
  }
  const scene = (dpr: number) =>
    paintOver(
      connectors.map((_, i) => ({
        inside: strokedCubic(
          connectorPlacement(channels, params, own, i, dpr)!,
        ),
        color: rgba(PALETTE[i % PALETTE.length]!),
      })),
    )
  const scenes = new Map<number, ReturnType<typeof scene>>()
  return defineFixture({
    name,
    slang: `${SHADERS}/connectorMark.slang`,
    about,
    mod: connector,
    width: W,
    height: H,
    count: connectors.length,
    instances: channels,
    uniforms: dpr => ({
      canvasHeight: H,
      canvasWidth: W,
      devicePixelRatio: dpr,
      rowOffsetPx: params.rowOffsetPx,
      rowPitchPx: params.rowPitchPx,
      maxHandlePx: connector.CONNECTOR_MAX_HANDLE_PX,
      arrowPx: params.arrowPx,
      zero: 0,
      ...viewRegionUniforms(regions, own),
    }),
    reference: (x, y, dpr) => {
      const f = scenes.get(dpr) ?? scene(dpr)
      scenes.set(dpr, f)
      return f(x, y)
    },
    budget,
  })
}

export default [
  pointFixture(
    'mark-point',
    'disc, triangle and diamond glyphs, radius 4.2',
    4.2,
    scattered(15, 12.4, [GLYPH_DISC, GLYPH_TRIANGLE, GLYPH_DIAMOND]),
    { max: 0.5, meanErr: 0.025 },
  ),
  pointFixture(
    'mark-point-square',
    'the crisp square glyph, radius 4.2, its corner on the CSS px grid',
    4.2,
    scattered(15, 12.4, [GLYPH_SQUARE]),
    { max: 0.1, meanErr: 0.01 },
  ),
  pointFixture(
    'mark-point-small',
    'radius 1.2, where the disc draws as the crisp square',
    1.2,
    scattered(24, 7.9, [GLYPH_DISC, GLYPH_TRIANGLE, GLYPH_DIAMOND]),
    { max: 0.5, meanErr: 0.1 },
  ),
  ruleFixture,
  spanFixture(
    'mark-span-sparse',
    'sparse intervals on 8 rows, floored to 2 px, as the multi-row painter draws them',
    sparseSpans,
    7.3,
    0.8,
    2,
  ),
  spanFixture(
    'mark-span-tiling',
    'cells 0.2-3 px wide tiling 10 rows, as MAF draws them, no floor',
    tilingSpans,
    6,
    0.9,
    0,
  ),
  spanFixture(
    'mark-span-sparse-c2d',
    'mark-span-sparse against rows on device px, as the Canvas2D painter draws them',
    sparseSpans,
    7.3,
    0.8,
    2,
    'device',
  ),
  spanFixture(
    'mark-span-tiling-c2d',
    'mark-span-tiling against rows on device px, as the Canvas2D painter draws them',
    tilingSpans,
    6,
    0.9,
    0,
    'device',
  ),
  stepFixture({
    name: 'mark-step-1px',
    about: 'a 1 px step line at alpha 0.6, where a joint blended twice shows',
    lineWidth: 1,
    budget: { twice: 0 },
  }),
  stepFixture({
    name: 'mark-step-2px',
    about: 'mark-step-1px at 2 px',
    lineWidth: 2,
    budget: { twice: 0 },
  }),
  stepFixture({
    name: 'mark-step-dense-flat',
    about: 'a level 1 px step line over bins 0.7-2.1 px wide, at alpha 0.6',
    lineWidth: 1,
    series: [{ steps: denseSteps(() => 40.37), ink: PALETTE[1] }],
    budget: { twice: 0 },
  }),
  stepFixture({
    name: 'mark-step-isolated',
    about:
      'bins 0.3-2 px wide standing apart, a 1.5 px stroke at alpha 0.6 up one side and down the other',
    lineWidth: 1.5,
    series: [{ steps: ISOLATED_STEPS, ink: PALETTE[1] }],
    budget: { twice: 0 },
  }),
  // No budget: rises closer together than the stroke is wide blend twice.
  stepFixture({
    name: 'mark-step-dense',
    about: 'mark-step-dense-flat with the value swinging at every bin',
    lineWidth: 1,
    series: [{ steps: DENSE_LINE_SPANS, ink: PALETTE[1] }],
  }),
  // Every level edge on a device pixel, so one sample is as good as four.
  stepFixture({
    name: 'mark-step-series',
    about:
      'two opaque series of one mark at the same value over half the width, the later one on top',
    lineWidth: 4,
    alpha: 1,
    series: [
      {
        steps: [
          [10, 70, 20],
          [70, 130, 50],
          [130, 190, 20],
        ],
        ink: PALETTE[1],
      },
      {
        steps: [
          [10, 70, 20],
          [70, 130, 20],
          [130, 190, 40],
        ],
        ink: PALETTE[0],
      },
    ],
    budget: { meanErr: 0.05 },
  }),
  linearLineFixture({
    name: 'mark-line-linear',
    about:
      'a dark 1.5 px linear line alone, its capsules joined at each midpoint',
    lineWidth: 1.5,
    budget: { max: 0.25, meanErr: 0.04 },
  }),
  linearLineFixture({
    name: 'mark-line-linear-translucent',
    about: 'mark-line-linear at alpha 0.6, where a joint blended twice shows',
    lineWidth: 1.5,
    alpha: LINE_ALPHA,
    budget: { max: 0.15, meanErr: 0.04, twice: 0 },
  }),
  // Its holes are max's: where no one capsule covers a pixel as the union
  // does, the pixel takes the largest share rather than the union's.
  linearLineFixture({
    name: 'mark-line-linear-dense',
    about: 'a 1 px linear line through spans 0.7-2.1 px wide, at alpha 0.6',
    lineWidth: 1,
    spans: DENSE_LINE_SPANS,
    alpha: LINE_ALPHA,
    budget: { meanErr: 0.08, twice: 0, holes: 230 },
  }),
  linearLineFixture({
    name: 'mark-line-linear-over-bars',
    about:
      'mark-line-linear drawn after light bars, as a later marks[] layer is',
    lineWidth: 1.5,
    blendState: UNION,
    budget: OVER_MARKS_BUDGET,
    under: [underBars],
    underShapes: barShapes,
  }),
  linearLineFixture({
    name: 'mark-line-linear-translucent-over-bars',
    about: 'mark-line-linear-over-bars at alpha 0.6',
    lineWidth: 1.5,
    alpha: LINE_ALPHA,
    blendState: UNION,
    budget: OVER_MARKS_BUDGET,
    under: [underBars],
    underShapes: barShapes,
  }),
  linearLineFixture({
    name: 'mark-line-linear-two-layers',
    about: 'mark-line-linear over a second linear line over the bars',
    lineWidth: 1.5,
    blendState: UNION,
    budget: OVER_MARKS_BUDGET,
    under: [underBars, secondLine],
    underShapes: [...barShapes, lineShape(SECOND_SPANS, 2, rgba(SECOND_INK))],
  }),
  linearLineFixture({
    name: 'mark-line-linear-under-points',
    about: 'mark-line-linear-over-bars with points a later mark draws over it',
    lineWidth: 1.5,
    blendState: UNION,
    budget: OVER_MARKS_BUDGET,
    under: [underBars],
    underShapes: barShapes,
    over: [overPoints],
    overShapes: overPointShapes,
  }),
  connectorFixture(
    'mark-connector-on-screen',
    'split-read connectors whose two ends are both on the canvas',
    [
      { x: 30, x2: 170, row: 0, row2: 0, bend: 30, bits: CONNECTOR_LEADING_2 },
      {
        x: 60,
        x2: 140,
        row: 1,
        row2: 3,
        bend: 30,
        bits: CONNECTOR_LEADING_2 | CONNECTOR_MINUS_2,
      },
    ],
    { meanErr: 0.05 },
  ),
  connectorFixture(
    'mark-connector-elbow-far-end',
    'elbows turning on the canvas, the other end a hundred thousand to a million px off either side',
    [
      {
        x: 20,
        x2: 1_000_000,
        row: 0,
        row2: 5,
        bend: 0,
        bits: CONNECTOR_RUN_LAST,
      },
      {
        x: -1_000_000,
        x2: 180,
        row: 6,
        row2: 1,
        bend: 0,
        bits: CONNECTOR_RUN_FIRST,
      },
      {
        x: 100,
        x2: -100_000,
        row: 0,
        row2: 6,
        bend: 0,
        bits: CONNECTOR_RUN_LAST,
      },
    ],
    { meanErr: 0.05 },
  ),
  connectorFixture(
    'mark-connector-far-end',
    'split-read connectors hooking at one end, the other 700 to a million px off the canvas on either side',
    [
      // the hook at the near end, the far one right, left and on a reversed region
      { x: 60, x2: 12_060, row: 0, row2: 0, bend: 60, bits: HOOK_RIGHT },
      { x: 120, x2: -12_060, row: 1, row2: 1, bend: 60, bits: 0 },
      {
        x: 90,
        x2: 1_000_000,
        row: 2,
        row2: 6,
        bend: 60,
        bits: HOOK_RIGHT,
        onReversed: true,
      },
      // both ends past the right edge, the hook reaching back over it
      { x: 215, x2: 915, row: 4, row2: 4, bend: 40, bits: HOOK_RIGHT },
    ],
    { meanErr: 0.05 },
  ),
  connectorFixture(
    'mark-connector-late-region',
    'a dip in region 600 of 1000, and one from it into region 601',
    [
      { x: 20, x2: 90, row: 1, row2: 1, bend: 20, bits: 0 },
      { x: 110, x2: 30, row: 3, row2: 5, bend: 20, bits: 0, onReversed: true },
    ],
    { meanErr: 0.05 },
    600,
  ),
]
