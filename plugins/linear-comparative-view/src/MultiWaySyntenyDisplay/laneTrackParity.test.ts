import { SvgCanvas } from '@jbrowse/core/util/SvgCanvas'
import { valueInsetPxOf } from '@jbrowse/plugin-marks'
import { MockHal } from '@jbrowse/render-core/hal'
import { paintMarkBlocks } from '@jbrowse/render-core/marks'
import { GpuMarkBackend } from '@jbrowse/render-core/marks/backend'
import { recordingContext } from '@jbrowse/render-core/marks/drawAgainstHit'
import { sharedBackendKey } from '@jbrowse/render-core/sharedBackendKey'

import * as bar from '../../../../packages/render-core/src/shaders/barMark.iface.generated.ts'
import * as lineStep from '../../../../packages/render-core/src/shaders/lineStepMark.iface.generated.ts'
import * as point from '../../../../packages/render-core/src/shaders/pointMark.iface.generated.ts'
import * as span from '../../../../packages/render-core/src/shaders/spanMark.iface.generated.ts'
import {
  multiwayBlockBand,
  multiwayBlocks,
  multiwayMarkList,
} from './multiwayMarks.ts'

import type {
  LaneTrackLayer,
  MultiWayCell,
  MultiWayRenderState,
} from './multiwayRenderTypes.ts'
import type { MarkEntry } from '@jbrowse/plugin-marks'

// One lane strip, 20 px at stack px 60, scrolled up 10: on screen 50..70.
const WIDTH = 400
const HEIGHT = 200
const STRIP = { top: 50, height: 20 }
const KEY = sharedBackendKey('laneTrack:lane')

const layer: LaneTrackLayer = {
  kind: 'laneTrack',
  key: 'laneTrack:lane',
  row: 0,
  top: 60,
  height: 20,
  entry: 0,
  start: 0,
  end: 100,
  px: [0, WIDTH],
}

// the third value is past the domain's top, so only the clip holds it in;
// a rect stacks its second instance in the second row
const valued = {
  count: 3,
  skipped: 0,
  x: Uint32Array.of(10, 40, 70),
  x2: Uint32Array.of(20, 50, 80),
  y: Float32Array.of(1, 3, 9),
  glyph: Uint8Array.of(0, 0, 0),
  color: 0xff3366cc,
  yMin: 1,
  yMax: 9,
}
const rowed = { ...valued, row: Uint32Array.of(0, 1, 0) }

const VALUED = ['bar', 'line', 'point', 'rule'] as const
const KINDS = [...VALUED, 'rect'] as const

type Kind = (typeof KINDS)[number]

function entryOf(type: Kind): MarkEntry {
  return {
    type,
    minBpPerPx: 0,
    maxBpPerPx: 0,
    placed: true,
    valued: type !== 'rect',
    linkShape: 'dome',
    interpolate: 'step',
  }
}

function sceneOf(type: Kind) {
  const marks = multiwayMarkList([entryOf(type)])
  const cells = new Map<number, MultiWayCell>([
    [
      KEY,
      {
        kind: 'laneTrack',
        data: { layers: [type === 'rect' ? rowed : valued] },
      },
    ],
  ])
  const size = 4
  const state: MultiWayRenderState = {
    canvasWidth: WIDTH,
    canvasHeight: HEIGHT,
    viewMap: { scale: 1, offset: 0 },
    scrollTopPx: 10,
    hoveredFeatureId: 0,
    clickedFeatureId: 0,
    laneMaps: new Map(),
    groundColor: '#fff',
    layers: new Map([[KEY, layer]]),
    laneTracks: {
      scales: [
        {
          domainY: [0, 4],
          scaleTypeY: 'linear',
          symlogConstantY: 1,
          origin: 0,
          rowCount: type === 'rect' ? 2 : 1,
          valueInsetPx: valueInsetPxOf([{ type, size }]),
        },
      ],
      colorScales: [undefined],
      colorsFromY: [false],
      markSizes: [size],
      rowProportions: [0.8],
    },
  }
  return { marks, cells, state, blocks: multiwayBlocks(state) }
}

function gpuDraw(type: Kind) {
  const { marks, cells, state, blocks } = sceneOf(type)
  const hal = new MockHal(marks.map(m => m.pass))
  const backend = new GpuMarkBackend(hal, marks, undefined, multiwayBlockBand)
  for (const [key, cell] of cells) {
    backend.upload(key, cell)
  }
  backend.renderBlocks(blocks, cells, state)
  const [draw] = hal.draws().filter(d => d.passId.endsWith('#0'))
  return { draw: draw!, u: hal.uniformsOf(draw!)! }
}

function canvasOps(type: Kind) {
  const { marks, cells, state, blocks } = sceneOf(type)
  const { ctx, ops } = recordingContext()
  paintMarkBlocks(ctx, marks, cells, blocks, state, multiwayBlockBand)
  return ops
}

// the y extent of each in-domain instance's ink, as the hit test reads it
function inkYs(type: Kind) {
  const { marks, cells, state, blocks } = sceneOf(type)
  const mark = marks.find(m => m.pass.id.endsWith('#0'))!
  return [0, 1].flatMap(i => {
    const r = mark.ink?.(cells.get(KEY)!, blocks[0]!, state, i)
    return r ? [r.top, r.top + r.height] : []
  })
}

describe.each(KINDS)('a lane track %s', type => {
  test('draws one pass of its own, scissored to its strip on the GPU', () => {
    const { draw } = gpuDraw(type)
    expect(draw.passId).toMatch(new RegExp(`^${type}.*#0$`))
    expect(draw.scissor).toEqual({ x: 0, y: 50, w: WIDTH, h: 20 })
  })

  test('paints inside the same strip on Canvas2D', () => {
    const ops = canvasOps(type)
    const clips = ops.flatMap(o => (o.op === 'rect' ? [o.args] : []))
    expect(clips).toContainEqual([0, STRIP.top, WIDTH, STRIP.height])
    expect(ops.some(o => ['fillRect', 'fill', 'stroke'].includes(o.op))).toBe(
      true,
    )
  })

  test('clips the same strip in the SVG export', () => {
    const { marks, cells, state, blocks } = sceneOf(type)
    const ctx = new SvgCanvas()
    paintMarkBlocks(ctx, marks, cells, blocks, state, multiwayBlockBand)
    expect(ctx.getSerializedSvg()).toMatch(
      /<clipPath id="[^"]+"><path d="M0,50h400v20h-400Z"\/><\/clipPath>/,
    )
  })

  test('puts its in-domain ink inside the strip', () => {
    for (const y of inkYs(type)) {
      expect(y).toBeGreaterThanOrEqual(STRIP.top - 1e-6)
      expect(y).toBeLessThanOrEqual(STRIP.top + STRIP.height + 1e-6)
    }
  })
})

// The stack's own marks draw the paper under every lane, which a line
// max-blended into the frame would vanish against.
test('the first lane track linear line unions over the paper', () => {
  const entry: MarkEntry = { ...entryOf('line'), interpolate: 'linear' }
  expect(multiwayMarkList([entry]).at(-1)!.pass.blendState).toEqual({
    op: 'union',
  })
})

const VALUE_UNIFORMS = {
  bar: bar.UNIFORM_OFFSET_F32,
  line: lineStep.UNIFORM_OFFSET_F32,
  point: point.UNIFORM_OFFSET_F32,
  rule: point.UNIFORM_OFFSET_F32,
}

test.each(VALUED)(
  'a lane track %s takes the strip as its band and the entry’s domain on the GPU',
  type => {
    const { u } = gpuDraw(type)
    const at = VALUE_UNIFORMS[type]
    // a line's band is the strip less half its 4 px stroke at each end
    const inset = type === 'line' ? 2 : 0
    expect(u[at.rowOffsetPx]).toBe(STRIP.top + inset)
    expect(u[at.rowHeight]).toBe(STRIP.height)
    if (type === 'line') {
      expect(u[lineStep.UNIFORM_OFFSET_F32.rowBandPx]).toBe(STRIP.height - 4)
    }
    expect([u[at.domainMin], u[at.domainMax]]).toEqual([0, 4])
  },
)

test('a lane track rect splits its strip between the rows any lane packs', () => {
  const { u } = gpuDraw('rect')
  expect(u[span.UNIFORM_OFFSET_F32.scrollTop]).toBe(-STRIP.top)
  expect(u[span.UNIFORM_OFFSET_F32.rowHeight]).toBe(STRIP.height / 2)
  const fills = canvasOps('rect').flatMap(o =>
    o.op === 'fillRect' ? [o.args[1]] : [],
  )
  expect(fills.sort((a, b) => a - b)).toEqual([
    STRIP.top + 1,
    STRIP.top + 1,
    STRIP.top + 11,
  ])
})
