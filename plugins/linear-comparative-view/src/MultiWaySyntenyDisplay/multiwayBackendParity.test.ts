import { MockHal } from '@jbrowse/render-core/hal'
import { paintMarkBlocks } from '@jbrowse/render-core/marks'
import { GpuMarkBackend } from '@jbrowse/render-core/marks/backend'
import { recordingContext } from '@jbrowse/render-core/marks/drawAgainstHit'
import { sharedBackendKey } from '@jbrowse/render-core/sharedBackendKey'

import { rectShader as featureGlyphShader } from '../../../features/src/LinearBasicDisplay/passes/index.ts'
import { interleaveInstances } from '../LinearSyntenyDisplay/instanceInterleave.ts'
import { UNIFORM_OFFSET_F32 as SYNTENY_U } from '../LinearSyntenyDisplay/shaders/syntenyFillStraight.generated.ts'
import { INSTANCE_OFFSET_F32 } from '../LinearSyntenyDisplay/shaders/syntenyFillStraight.iface.generated.ts'
import { createSyntenyPicker } from '../LinearSyntenyDisplay/syntenyPickEngine.ts'
import { KIND_BASE, KIND_CIGAR_D } from '../LinearSyntenyRPC/syntenyKinds.ts'
import { MULTIWAY_MARKS, multiwayBlocks } from './multiwayMarks.ts'
import {
  MULTIWAY_OVERDRAW_PX,
  NO_LANE_TRACKS,
  PX_ORIGIN,
  ribbonPickState,
} from './multiwayRenderTypes.ts'

import type { PickCanvasLike } from '../LinearSyntenyDisplay/syntenyPickEngine.ts'
import type { SyntenyInstanceData } from '../LinearSyntenyRPC/buildSyntenyGeometry.ts'
import type {
  LaneGlyphData,
  MultiWayCell,
  MultiWayLayer,
  MultiWayRenderState,
  RibbonLayer,
} from './multiwayRenderTypes.ts'

const MULTIWAY_PASSES = MULTIWAY_MARKS.map(m => m.pass)
const RIBBON_KEY = sharedBackendKey('ribbons:0')
const GLYPH_KEY = sharedBackendKey('glyphs:1')

const WIDTH = 800
const HEIGHT = 240
const DRAG = 37

// one ribbon, 100..200 over 300..400, in the gutter y 30..110
const ribbon: SyntenyInstanceData = {
  bp1: Float32Array.of(100),
  bp2: Float32Array.of(200),
  bp3: Float32Array.of(400),
  bp4: Float32Array.of(300),
  base0: 0,
  base1: 0,
  kinds: Uint8Array.of(KIND_BASE),
  instanceFeatureIdx: Uint32Array.of(7),
  instanceCount: 1,
  colors: Uint32Array.of(0xff808080),
}

// a CDS box topped at y 120, and its intron line and arrowhead on its centre at y 129
const GLYPH_TOP = 120
const GLYPH_H = 18
const GLYPH_CENTRE = GLYPH_TOP + GLYPH_H / 2
const glyphs: LaneGlyphData = {
  rectPositions: Uint32Array.of(PX_ORIGIN + 500, PX_ORIGIN + 560),
  rectYs: Float32Array.of(GLYPH_TOP),
  rectHeights: Float32Array.of(GLYPH_H),
  rectColors: Uint32Array.of(0xff2020da),
  rectStrands: Float32Array.of(0),
  rectDensityFade: Uint32Array.of(0),
  linePositions: Uint32Array.of(PX_ORIGIN + 400, PX_ORIGIN + 500),
  lineYs: Float32Array.of(GLYPH_CENTRE),
  lineColors: Uint32Array.of(0xff333333),
  lineHeights: Float32Array.of(10),
  lineDirections: Int8Array.of(1),
  arrowXs: Uint32Array.of(PX_ORIGIN + 560),
  arrowYs: Float32Array.of(GLYPH_CENTRE),
  arrowHeights: Float32Array.of(GLYPH_H),
  arrowWidthsBp: Uint32Array.of(160),
  arrowGene: Uint8Array.of(1),
  arrowDirections: Int8Array.of(1),
  arrowColors: Uint32Array.of(0xff333333),
  outlineColor: 0,
  hits: [],
}

const cells = new Map<number, MultiWayCell>([
  [RIBBON_KEY, { kind: 'ribbons', data: ribbon }],
  [GLYPH_KEY, { kind: 'glyphs', data: glyphs }],
])

const ribbonLayer: RibbonLayer = {
  kind: 'ribbons',
  key: 'ribbons:0',
  yTop: 30,
  height: 80,
  curves: false,
  rows: [0, 1],
}

const state: MultiWayRenderState = {
  canvasWidth: WIDTH,
  canvasHeight: HEIGHT,
  viewMap: { scale: 1, offset: DRAG },
  scrollTopPx: 0,
  hoveredFeatureId: 0,
  clickedFeatureId: 0,
  laneMaps: new Map(),
  groundColor: '#fff',
  layers: new Map<number, MultiWayLayer>([
    [RIBBON_KEY, ribbonLayer],
    [GLYPH_KEY, { kind: 'glyphs', key: 'glyphs:1', row: 1 }],
  ]),
  laneTracks: NO_LANE_TRACKS,
}

function drawMultiWay(s: MultiWayRenderState) {
  const { ctx, ops } = recordingContext()
  paintMarkBlocks(ctx, MULTIWAY_MARKS, cells, multiwayBlocks(s), s)
  return {
    fillRects: ops.flatMap(o => (o.op === 'fillRect' ? [o.args] : [])),
    moveTos: ops.flatMap(o => (o.op === 'moveTo' ? [o.args] : [])),
  }
}

function gpuFrame(renderState = state) {
  const hal = new MockHal(MULTIWAY_PASSES)
  const backend = new GpuMarkBackend(hal, MULTIWAY_MARKS)
  for (const [key, cell] of cells) {
    backend.upload(key, cell)
  }
  const render = (s: MultiWayRenderState) =>
    backend.renderBlocks(multiwayBlocks(s), cells, s)
  render(renderState)
  return { hal, render }
}

test('a glyph lands at the same px on both backends: the drag rides the layer transform alone', () => {
  const painted = drawMultiWay(state)
  const fill = painted.fillRects[0]!
  expect(fill[0]).toBe(500 + DRAG)
  expect(fill[1]).toBe(120)

  // the line rides the box's centre, snapped to a half pixel
  const stroke = painted.moveTos.find(
    ([, y]) => Math.abs(y - GLYPH_CENTRE) <= 1,
  )!
  expect(stroke[0]).toBe(400 + DRAG)
  expect(stroke[1]).toBeGreaterThan(fill[1])

  const { hal } = gpuFrame()
  const rectDraw = hal.draws().find(d => d.passId === 'rect')!
  const u = hal.uniformsOf(rectDraw)!
  // u[0] + u[1] is bpRangeX's hp split of the range start
  const rangeStart = u[0]! + u[1]!
  expect(PX_ORIGIN + 500 - rangeStart).toBe(500 + DRAG)
  expect(u[2]).toBe(WIDTH)
  const lineDraw = hal.draws().find(d => d.passId === 'line')!
  expect(hal.uniformsOf(lineDraw)![0]! + hal.uniformsOf(lineDraw)![1]!).toBe(
    rangeStart,
  )
})

test('a ribbon projects through the same pan on both backends', () => {
  const painted = drawMultiWay(state)
  const move = painted.moveTos[0]!
  expect(move[0]).toBe(100 + DRAG)
  expect(move[1]).toBe(30)

  const { hal } = gpuFrame()
  const fill = hal.draws().find(d => d.passId === 'fillStraight')!
  const u = hal.uniformsOf(fill)!
  expect(u[SYNTENY_U.panPx0]).toBe(DRAG)
  expect(u[SYNTENY_U.bpPerPxInv0]).toBe(1)
  expect(u[SYNTENY_U.yTop]).toBe(30)
  expect(u[SYNTENY_U.height]).toBe(80)
})

test('a deletion’s triangle has the same corners on both backends, opaque over the gutter’s ground', () => {
  const triangle: SyntenyInstanceData = {
    ...ribbon,
    bp3: Float32Array.of(150),
    bp4: Float32Array.of(150),
    kinds: Uint8Array.of(KIND_CIGAR_D),
    // #a020f0 at alpha 77, the ribbons' 0.3
    colors: Uint32Array.of(0x4df020a0),
  }
  const { ctx, ops } = recordingContext()
  paintMarkBlocks(
    ctx,
    MULTIWAY_MARKS,
    new Map<number, MultiWayCell>([
      [RIBBON_KEY, { kind: 'ribbons', data: triangle }],
    ]),
    multiwayBlocks(state).slice(0, 1),
    state,
  )
  const points = ops.flatMap(o =>
    o.op === 'moveTo' || o.op === 'lineTo' ? [o.args] : [],
  )
  expect(points).toEqual([
    [100 + DRAG, 30],
    [150 + DRAG, 110],
    [150 + DRAG, 110],
    [200 + DRAG, 30],
  ])
  expect(ops.find(o => o.op === 'fill')!.fillStyle).toBe('rgba(226,188,250,1)')

  const packed = new Float32Array(interleaveInstances(triangle))
  const { hal } = gpuFrame()
  const u = hal.uniformsOf(hal.draws().find(d => d.passId === 'fillStraight')!)!
  const top = (px: number) =>
    px * u[SYNTENY_U.bpPerPxInv0]! + u[SYNTENY_U.panPx0]!
  const foot = (px: number) =>
    px * u[SYNTENY_U.bpPerPxInv1]! + u[SYNTENY_U.panPx1]!
  expect([
    top(packed[INSTANCE_OFFSET_F32.bp1]!),
    foot(packed[INSTANCE_OFFSET_F32.bp4]!),
    foot(packed[INSTANCE_OFFSET_F32.bp3]!),
    top(packed[INSTANCE_OFFSET_F32.bp2]!),
  ]).toEqual(points.map(([x]) => x))
  expect(packed[INSTANCE_OFFSET_F32.kind]).toBe(KIND_CIGAR_D)
})

test('the GPU frame draws the layers in the order the state lists them, ribbons under glyphs', () => {
  const { hal } = gpuFrame()
  expect(hal.draws().map(d => d.passId)).toEqual([
    'fillStraight',
    'line',
    'rect',
    'arrow',
  ])
})

test('a drawCurves toggle draws the other fill pass off the same buffer', () => {
  const { hal, render } = gpuFrame()
  hal.calls = []
  render({
    ...state,
    layers: new Map(state.layers).set(RIBBON_KEY, {
      ...ribbonLayer,
      curves: true,
    }),
  })
  expect(hal.callsOf('uploadBuffer')).toEqual([])
  expect(
    hal
      .callsOf('drawPass')
      .map(c => c.args)
      .find(a => a[0] === 'fillCurve'),
  ).toEqual(['fillCurve', RIBBON_KEY, 'fillStraight'])
})

function polygonPickCtx(): PickCanvasLike {
  let pts: [number, number][] = []
  const inside = (x: number, y: number) => {
    let hit = false
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i]!
      const [xj, yj] = pts[j]!
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
        hit = !hit
      }
    }
    return hit
  }
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    beginPath() {
      pts = []
    },
    closePath() {},
    moveTo(x: number, y: number) {
      pts.push([x, y])
    },
    lineTo(x: number, y: number) {
      pts.push([x, y])
    },
    bezierCurveTo(
      _a: number,
      _b: number,
      _c: number,
      _d: number,
      x: number,
      y: number,
    ) {
      pts.push([x, y])
    },
    fill() {},
    stroke() {},
    isPointInPath: inside,
  }
}

describe('a scrolled stack shifts every layer by the same offset', () => {
  const SCROLL = 50
  const scrolled = { ...state, scrollTopPx: SCROLL }

  test('on Canvas2D', () => {
    const painted = drawMultiWay(scrolled)
    const fill = painted.fillRects[0]!
    expect(fill[0]).toBe(500 + DRAG)
    expect(fill[1]).toBe(GLYPH_TOP - SCROLL)
    const move = painted.moveTos[0]!
    expect(move[1]).toBe(30 - SCROLL)
  })

  test('on the GPU', () => {
    const { hal } = gpuFrame(scrolled)
    const rectDraw = hal.draws().find(d => d.passId === 'rect')!
    expect(
      hal.uniformsOf(rectDraw)![featureGlyphShader.UNIFORM_OFFSET_F32.scrollY],
    ).toBe(SCROLL)
    const fill = hal.draws().find(d => d.passId === 'fillStraight')!
    expect(hal.uniformsOf(fill)![SYNTENY_U.yTop]).toBe(30 - SCROLL)
  })

  test('and the pick answers at the shifted y', () => {
    const pick = createSyntenyPicker(polygonPickCtx)
    const regions = new Map([[RIBBON_KEY, ribbon]])
    expect(
      pick(regions, ribbonPickState(scrolled), WIDTH, 250 + DRAG, 70 - SCROLL),
    ).toEqual({ key: RIBBON_KEY, instanceIndex: 0 })
    expect(
      pick(regions, ribbonPickState(scrolled), WIDTH, 250 + DRAG, 70),
    ).toBeUndefined()
  })
})

describe('a ribbon with one end off the canvas', () => {
  // the top lane slid 500px left: its end at -400..-300, the bottom's at 300..400
  const offLeft: MultiWayRenderState = {
    ...state,
    viewMap: { scale: 1, offset: 0 },
    laneMaps: new Map([[0, { scale: 1, offset: -500 }]]),
  }

  test('draws on Canvas2D', () => {
    const painted = drawMultiWay(offLeft)
    expect(painted.moveTos[0]![0]).toBe(-400)
  })

  test('reaches the GPU cull with the same overdraw', () => {
    const { hal } = gpuFrame(offLeft)
    const fill = hal.draws().find(d => d.passId === 'fillStraight')!
    expect(hal.uniformsOf(fill)![SYNTENY_U.overdrawPx]).toBe(
      MULTIWAY_OVERDRAW_PX,
    )
    expect(ribbonPickState(offLeft).overdrawPx).toBe(MULTIWAY_OVERDRAW_PX)
  })

  test('answers a pick on its visible part', () => {
    const pick = createSyntenyPicker(polygonPickCtx)
    const regions = new Map([[RIBBON_KEY, ribbon]])
    // three quarters down the gutter the ribbon spans 125..225
    expect(pick(regions, ribbonPickState(offLeft), WIDTH, 175, 90)).toEqual({
      key: RIBBON_KEY,
      instanceIndex: 0,
    })
  })
})

test('a pick over the drawn ribbon answers its instance through the same transform', () => {
  const picker = createSyntenyPicker(polygonPickCtx)
  const regions = new Map([[RIBBON_KEY, ribbon]])
  const pick = (x: number, y: number) =>
    picker(regions, ribbonPickState(state), WIDTH, x, y)
  // at mid-height the ribbon spans 200..300 before the drag carries it right
  expect(pick(250 + DRAG, 70)).toEqual({
    key: RIBBON_KEY,
    instanceIndex: 0,
  })
  expect(ribbon.instanceFeatureIdx[0]).toBe(7)
  expect(pick(150, 70)).toBeUndefined()
  expect(pick(250 + DRAG, 20)).toBeUndefined()
})

describe.each([
  ['a slide', { scale: 1, offset: 120 }],
  ['a rescale', { scale: 0.5, offset: 200 }],
  ['a mirror', { scale: -1, offset: 900 }],
])('under %s', (_name, map) => {
  const moving: MultiWayRenderState = {
    ...state,
    laneMaps: new Map([[1, map]]),
  }
  const drawn = (px: number) => map.scale * px + map.offset + DRAG

  test('a glyph lands where the map puts it on both backends', () => {
    const painted = drawMultiWay(moving)
    const fill = painted.fillRects[0]!
    const [x1, x2] = [drawn(500), drawn(560)].sort((a, b) => a - b)
    expect(fill[0]).toBeCloseTo(x1!, 6)
    expect(fill[2]).toBeCloseTo(x2! - x1!, 6)

    const { hal } = gpuFrame(moving)
    const u = hal.uniformsOf(hal.draws().find(d => d.passId === 'rect')!)!
    // u: the hp split of the block's leading end, then its signed length
    const lead = u[0]! + u[1]!
    const gpuX = (px: number) => (WIDTH * (PX_ORIGIN + px - lead)) / u[2]!
    expect(gpuX(500)).toBeCloseTo(drawn(500), 3)
    expect(gpuX(560)).toBeCloseTo(drawn(560), 3)
  })

  test('the ribbon edge on that lane moves with it, the other edge stays', () => {
    const painted = drawMultiWay(moving)
    const move = painted.moveTos[0]!
    expect(move[0]).toBe(100 + DRAG)

    const { hal } = gpuFrame(moving)
    const u = hal.uniformsOf(
      hal.draws().find(d => d.passId === 'fillStraight')!,
    )!
    expect(u[SYNTENY_U.bpPerPxInv0]).toBe(1)
    expect(u[SYNTENY_U.panPx0]).toBe(DRAG)
    expect(u[SYNTENY_U.bpPerPxInv1]).toBeCloseTo(map.scale, 6)
    expect(u[SYNTENY_U.panPx1]).toBeCloseTo(map.offset + DRAG, 3)
  })

  test('the pick answers the ribbon where the map draws it', () => {
    const pick = createSyntenyPicker(polygonPickCtx)
    const regions = new Map([[RIBBON_KEY, ribbon]])
    // a quarter down the gutter, clear of a mirrored edge's mid-height pinch
    const x = 150 + DRAG + (drawn(350) - 150 - DRAG) / 4
    expect(pick(regions, ribbonPickState(moving), WIDTH, x, 50)).toEqual({
      key: RIBBON_KEY,
      instanceIndex: 0,
    })
  })
})

test.each(['#fff', '#121212'])(
  'over a %s band the ribbons stack their alpha, as the pairwise band does',
  groundColor => {
    const { hal } = gpuFrame({ ...state, groundColor })
    const fills = hal.draws().filter(d => d.passId.startsWith('fill'))
    expect(fills.map(d => d.passId)).toEqual(['fillStraight'])
    expect(
      MULTIWAY_PASSES.find(p => p.id === 'fillStraight')!.blendState,
    ).toEqual({ srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' })
  },
)
