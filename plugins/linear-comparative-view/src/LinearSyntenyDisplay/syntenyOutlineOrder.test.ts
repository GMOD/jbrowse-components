import { CIGAR_D, CIGAR_M } from '@jbrowse/cigar-utils'
import { createCanvas } from '@napi-rs/canvas'

import { buildSyntenyGeometry } from '../LinearSyntenyRPC/buildSyntenyGeometry.ts'
import { viewportWindow } from '../LinearSyntenyRPC/testUtils.ts'
import { drawSyntenyTrack } from './drawSyntenyTrack.ts'
import {
  interleaveInstances,
  packClickedOutlineInstances,
} from './instanceInterleave.ts'

const VIEW_W = 800
const HEIGHT = 100
const BP_PER_PX = 1000

function twoOverlappingFeatures() {
  const window = viewportWindow({
    viewOff: 0,
    viewWidth: VIEW_W,
    bpPerPx: 1000,
  })
  return buildSyntenyGeometry({
    p11_cumBp: Float64Array.from([100_000, 150_000]),
    p12_cumBp: Float64Array.from([400_000, 450_000]),
    p21_cumBp: Float64Array.from([100_000, 150_000]),
    p22_cumBp: Float64Array.from([400_000, 450_000]),
    queryGridAnchors: Float64Array.from([0, 0]),
    strands: Int8Array.from([1, 1]),
    parsedCigars: [[], []],
    cigarMode: 'full',
    bpPerPx0: BP_PER_PX,
    bpPerPx1: BP_PER_PX,
    viewOff0: 0,
    viewOff1: 0,
    viewWidth: VIEW_W,
    window0: window,
    window1: window,
  })
}

function drawnOps(
  g: ReturnType<typeof buildSyntenyGeometry>,
  clickedFeatureId: number,
  color = 0xff0000ff,
) {
  const ctx = createCanvas(VIEW_W, HEIGHT).getContext('2d')
  const ops: string[] = []
  const recording = new Proxy(ctx, {
    get(target, key) {
      const value = Reflect.get(target, key, target)
      if (key === 'fill' || key === 'stroke') {
        return () => {
          ops.push(`${key} ${String(target.strokeStyle)}`)
        }
      }
      return typeof value === 'function' ? value.bind(target) : value
    },
    set(target, key, value) {
      return Reflect.set(target, key, value, target)
    },
  })
  drawSyntenyTrack(
    recording,
    { ...g, colors: new Uint32Array(g.kinds.length).fill(color) },
    {
      yTop: 0,
      height: HEIGHT,
      alpha: 0.5,
      hoveredFeatureId: 0,
      clickedFeatureId,
      offsetPx0: 0,
      offsetPx1: 0,
      bpPerPx0: BP_PER_PX,
      bpPerPx1: BP_PER_PX,
      drawCurves: false,
      fadeThinAlignments: false,
    },
    VIEW_W,
    300,
    '#fff',
  )
  return ops
}

const packed = (len: number, op: number) => (len << 4) | op

// one chain over two displayed slices, drawn as a tile in each or a base in each
function twoPlaces(cigarMode: 'matches' | 'full') {
  const window = viewportWindow({
    viewOff: 0,
    viewWidth: VIEW_W,
    bpPerPx: 1000,
  })
  return buildSyntenyGeometry({
    p11_cumBp: Float64Array.from([100_000, 200_000]),
    p12_cumBp: Float64Array.from([200_000, 300_000]),
    p21_cumBp: Float64Array.from([100_000, 200_000]),
    p22_cumBp: Float64Array.from([200_000, 300_000]),
    placementFeatureIdx: Uint32Array.from([0, 0]),
    queryGridAnchors: Float64Array.from([0, 0]),
    strands: Int8Array.from([1]),
    parsedCigars: [[packed(100_000, CIGAR_M)], [packed(100_000, CIGAR_M)]],
    cigarMode,
    bpPerPx0: BP_PER_PX,
    bpPerPx1: BP_PER_PX,
    viewOff0: 0,
    viewOff1: 0,
    viewWidth: VIEW_W,
    window0: window,
    window1: window,
  })
}

// M100px D20px M100px D20px M100px in transparent-indel mode: three match tiles
function threeTiles() {
  const window = viewportWindow({
    viewOff: 0,
    viewWidth: VIEW_W,
    bpPerPx: 1000,
  })
  return buildSyntenyGeometry({
    p11_cumBp: Float64Array.from([100_000]),
    p12_cumBp: Float64Array.from([440_000]),
    p21_cumBp: Float64Array.from([100_000]),
    p22_cumBp: Float64Array.from([400_000]),
    queryGridAnchors: Float64Array.from([0]),
    strands: Int8Array.from([1]),
    parsedCigars: [
      [
        packed(100_000, CIGAR_M),
        packed(20_000, CIGAR_D),
        packed(100_000, CIGAR_M),
        packed(20_000, CIGAR_D),
        packed(100_000, CIGAR_M),
      ],
    ],
    cigarMode: 'matches',
    bpPerPx0: BP_PER_PX,
    bpPerPx1: BP_PER_PX,
    viewOff0: 0,
    viewOff1: 0,
    viewWidth: VIEW_W,
    window0: window,
    window1: window,
  })
}

test('a clicked feature drawn as match tiles is outlined once, not per tile', () => {
  const clicked = drawnOps(threeTiles(), 1)
  expect(clicked.filter(op => op.startsWith('fill'))).toHaveLength(3)
  // the red strokes are the location ticks, which are not the outline's ink
  const outline = (op: string) => op.startsWith('stroke rgba(0, 0, 0')
  expect(clicked.filter(outline)).toHaveLength(1)
  expect(drawnOps(threeTiles(), 0).filter(outline)).toHaveLength(0)
  // a feature a filter has painted to nothing has no outline either
  expect(drawnOps(threeTiles(), 1, 0x000000ff).filter(outline)).toHaveLength(0)
})

test('the clicked outline strokes after every fill, so no later ribbon covers it', () => {
  const g = twoOverlappingFeatures()
  const ops = drawnOps(g, 1)
  const fills = ops.filter(op => op.startsWith('fill'))
  const lastFill = ops.lastIndexOf(fills.at(-1)!)
  const outlineStrokes = ops
    .map((op, i) => [op, i] as const)
    .filter(([op]) => op.startsWith('stroke'))
  expect(fills).toHaveLength(2)
  expect(outlineStrokes.length).toBeGreaterThan(0)
  for (const [, i] of outlineStrokes) {
    expect(i).toBeGreaterThan(lastFill)
  }
})

test.each(['matches', 'full'] as const)(
  'a clicked alignment is outlined in every place it draws (%s)',
  cigarMode => {
    const g = twoPlaces(cigarMode)
    expect([...g.instanceFeatureIdx]).toEqual(
      new Array(g.instanceCount).fill(0),
    )
    const outline = (op: string) => op.startsWith('stroke rgba(0, 0, 0')
    expect(drawnOps(g, 1).filter(outline)).toHaveLength(2)
    const data = { ...g, colors: new Uint32Array(g.instanceCount) }
    const { count } = packClickedOutlineInstances(
      data,
      1,
      interleaveInstances(data),
    )
    expect(count).toBe(2)
  },
)
