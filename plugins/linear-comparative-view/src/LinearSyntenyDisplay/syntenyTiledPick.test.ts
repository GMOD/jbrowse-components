import { CIGAR_D, CIGAR_I, CIGAR_M } from '@jbrowse/cigar-utils'

import { buildSyntenyGeometry } from '../LinearSyntenyRPC/buildSyntenyGeometry.ts'
import {
  KIND_BASE_TILE,
  KIND_CIGAR_D,
  KIND_MARKER,
} from '../LinearSyntenyRPC/syntenyKinds.ts'
import { viewportWindow } from '../LinearSyntenyRPC/testUtils.ts'
import { getCigarOpsAt } from './components/util.ts'
import { pickFeatureAtPoint } from './syntenyPickEngine.ts'
import {
  buildFeaturePath,
  computeTransform,
  makeCornerScratch,
  projectCorners,
  ribbonMaxPerpWidth,
} from './syntenyRibbonPath.ts'
import { createGeometricPickCtx } from './testUtils.ts'

import type { SyntenyInstanceData } from '../LinearSyntenyRPC/buildSyntenyGeometry.ts'
import type { PickIndex } from './syntenyPickEngine.ts'
import type {
  SyntenyRenderState,
  SyntenyTrackRenderParams,
} from './syntenyRenderingBackendTypes.ts'

// Transparent-indels mode ('matches') drops each feature's full-span KIND_BASE
// quad and paints one KIND_BASE_TILE per CIGAR match segment instead, so a
// feature has no single instance covering it. What the reader SEES is still one
// ribbon — the tiles carry a 1px minimum footprint and `thinWidthFade` fades
// them so the overlap adds back up to the feature — and the hover has to agree
// with that, which is what `buildPickIndex`'s synthetic feature bodies are for.
//
// A lone feature is asserted against colored-indel mode over the same alignment:
// cigarMode says how indels are SHADED, so it must not decide what is hoverable,
// and colored mode is where that was already true. With another ribbon showing
// through a gap the modes do differ, because then the gap paints nothing and the
// ribbon does.

const BP_PER_PX = 100
const HEIGHT = 100
const VIEW_WIDTH = 1400
const OPAQUE_GRAY = 0xff808080

const packed = (len: number, op: number) => (len << 4) | op

interface Block {
  cigar: number[]
  queryStart: number
  targetStart: number
}

// The spans the ops consume, so a block's declared corners agree with the walk
// its CIGAR describes. A p12/p22 wider than the walk reaches would leave the
// colored mode's quad covering ribbon the alignment never claims, and every
// comparison below reads that difference as a hover the tiled mode lost.
function cigarSpans(cigar: number[]) {
  let query = 0
  let target = 0
  for (const op of cigar) {
    const len = op >>> 4
    if ((op & 0xf) !== CIGAR_I) {
      query += len
    }
    if ((op & 0xf) !== CIGAR_D) {
      target += len
    }
  }
  return { query, target }
}

function geometry(blocks: Block[], matchesOnly: boolean): SyntenyInstanceData {
  const spans = blocks.map(b => cigarSpans(b.cigar))
  const g = buildSyntenyGeometry({
    p11_cumBp: Float64Array.from(blocks, b => b.queryStart),
    p12_cumBp: Float64Array.from(
      blocks,
      (b, i) => b.queryStart + spans[i]!.query,
    ),
    p21_cumBp: Float64Array.from(blocks, b => b.targetStart),
    p22_cumBp: Float64Array.from(
      blocks,
      (b, i) => b.targetStart + spans[i]!.target,
    ),
    queryGridAnchors: Float64Array.from(blocks, b => b.queryStart),
    strands: Int8Array.from(blocks, () => 1),
    parsedCigars: blocks.map(b => b.cigar),
    cigarMode: matchesOnly ? 'matches' : 'full',
    bpPerPx0: BP_PER_PX,
    bpPerPx1: BP_PER_PX,
    viewOff0: 0,
    viewOff1: 0,
    viewWidth: VIEW_WIDTH,
    window0: viewportWindow({
      viewOff: 0,
      viewWidth: VIEW_WIDTH,
      bpPerPx: BP_PER_PX,
    }),
    window1: viewportWindow({
      viewOff: 0,
      viewWidth: VIEW_WIDTH,
      bpPerPx: BP_PER_PX,
    }),
  })
  return { ...g, colors: new Uint32Array(g.instanceCount).fill(OPAQUE_GRAY) }
}

const params: SyntenyTrackRenderParams = {
  yTop: 0,
  height: HEIGHT,
  alpha: 1,
  fadeThinAlignments: true,
  hoveredFeatureId: 0,
  clickedFeatureId: 0,
  offsetPx0: 0,
  offsetPx1: 0,
  bpPerPx0: BP_PER_PX,
  bpPerPx1: BP_PER_PX,
  drawCurves: false,
}

// What a hover at `x` answers, mid-band, over tracks drawn in array order.
function hitAt(
  tracks: SyntenyInstanceData[],
  x: number,
  pickIndices = new WeakMap<Float32Array, PickIndex>(),
  drawCurves = false,
) {
  const state: SyntenyRenderState = {
    canvasWidth: VIEW_WIDTH,
    canvasHeight: HEIGHT,
    overdrawPx: 1000,
    groundColor: '#fff',
    perTrack: new Map(tracks.map((_, key) => [key, { ...params, drawCurves }])),
  }
  return pickFeatureAtPoint({
    ctx: createGeometricPickCtx(),
    state,
    regions: new Map(tracks.entries()),
    pickIndices,
    canvasLogicalWidth: VIEW_WIDTH,
    x,
    y: HEIGHT / 2,
  })
}

// The feature a hover at `x` answers, or undefined for a miss.
function pickedFeatureAt(
  data: SyntenyInstanceData,
  x: number,
  pickIndices?: WeakMap<Float32Array, PickIndex>,
  drawCurves?: boolean,
) {
  const hit = hitAt([data], x, pickIndices, drawCurves)
  return hit ? data.instanceFeatureIdx[hit.instanceIndex] : undefined
}

// Where the ribbon runs at the height the sweeps hover at: a sheared block's
// mid-band x is the average of its two edges', so sweeping its query span alone
// would sample mostly empty canvas.
function midBandSpanPx(block: Block) {
  const { query, target } = cigarSpans(block.cigar)
  const left = (block.queryStart + block.targetStart) / 2 / BP_PER_PX
  const right =
    (block.queryStart + query + block.targetStart + target) / 2 / BP_PER_PX
  return { left, right }
}

// One index for the whole sweep, as a real hover has: rebuilding per position
// would make this hundreds of index builds and say nothing extra.
function sweep(
  data: SyntenyInstanceData,
  from: number,
  to: number,
  drawCurves?: boolean,
) {
  const pickIndices = new WeakMap<Float32Array, PickIndex>()
  const out: (number | undefined)[] = []
  for (let x = from; x <= to; x++) {
    out.push(pickedFeatureAt(data, x, pickIndices, drawCurves))
  }
  return out
}

// The widest any one tile ever gets perpendicular to itself — the measure
// `pickFeatureAtPoint` applies per candidate. Used to keep the sub-pixel test
// below from passing vacuously on tiles that were a pixel wide all along.
function widestTilePx(data: SyntenyInstanceData) {
  const t = computeTransform(params, data)
  const scratch = makeCornerScratch()
  let widest = 0
  for (let i = 0; i < data.instanceCount; i++) {
    if (data.kinds[i] === KIND_BASE_TILE) {
      const c = projectCorners(data, i, t, scratch)
      widest = Math.max(widest, ribbonMaxPerpWidth(c, HEIGHT, false))
    }
  }
  return widest
}

// Is any match tile painted under the hover point? The deletion a hover lands in
// has to be a real hole at the height the sweeps run at, not just on the query
// axis: a deletion SHEARS the ribbon, so the tile after it starts further left
// at mid-band than its top edge suggests.
function tileCoversAt(data: SyntenyInstanceData, x: number) {
  const t = computeTransform(params, data)
  const scratch = makeCornerScratch()
  const ctx = createGeometricPickCtx()
  for (let i = 0; i < data.instanceCount; i++) {
    if (data.kinds[i] === KIND_BASE_TILE) {
      buildFeaturePath(
        ctx,
        projectCorners(data, i, t, scratch),
        0,
        HEIGHT,
        false,
      )
      if (ctx.isPointInPath(x, HEIGHT / 2)) {
        return true
      }
    }
  }
  return false
}

// M50px D20px M50px: one alignment with a deletion wide enough to render, so
// transparent mode leaves a 20px see-through hole where colored mode paints a
// deletion wedge over the full-span quad.
const GAPPED: Block = {
  cigar: [packed(5000, CIGAR_M), packed(2000, CIGAR_D), packed(5000, CIGAR_M)],
  queryStart: 0,
  targetStart: 0,
}

// 2px match tiles either side of 2px deletions, sheared 600px down the band, so
// every tile is far below a pixel perpendicular while the feature they build is
// 400px of solid ribbon. Match at both ends, as an alignment has: a body spans
// the tiles that were EMITTED, so a CIGAR ending in a rendered indel ends in
// see-through ribbon that nothing paints and nothing picks.
const SHEARED_DENSE: Block = {
  cigar: Array.from({ length: 199 }, (_, i) =>
    packed(200, i % 2 === 0 ? CIGAR_M : CIGAR_D),
  ),
  queryStart: 0,
  targetStart: 60_000,
}

test('a hover over a see-through indel answers the feature it belongs to', () => {
  const tiled = geometry([GAPPED], true)
  // Not vacuous: nothing is painted here, so answering is the body's doing.
  expect(tileCoversAt(tiled, 55)).toBe(false)
  expect(pickedFeatureAt(tiled, 55)).toBe(0)
  expect(pickedFeatureAt(geometry([GAPPED], false), 55)).toBe(0)
})

test('a hover says whether it is over a tile or the indel after one', () => {
  const tiled = geometry([GAPPED], true)
  expect(hitAt([tiled], 20)).toEqual({ key: 0, instanceIndex: 0 })
  expect(hitAt([tiled], 55)).toEqual({
    key: 0,
    instanceIndex: 0,
    within: 'gap',
  })
  expect(hitAt([tiled], 90)).toEqual({ key: 0, instanceIndex: 1 })
})

// 600px of match, and a ribbon to draw over it whose 300px deletion runs from
// 580 to 730 mid-band, across the end of the first
const UNDER: Block = {
  cigar: [packed(60_000, CIGAR_M)],
  queryStart: 0,
  targetStart: 0,
}
const OVER: Block = {
  cigar: [
    packed(8000, CIGAR_M),
    packed(30_000, CIGAR_D),
    packed(8000, CIGAR_M),
  ],
  queryStart: 50_000,
  targetStart: 50_000,
}

test('a ribbon visible through a gap takes the hover from it', () => {
  const both = geometry([UNDER, OVER], true)
  const at = (x: number) => pickedFeatureAt(both, x)
  // left of the gap both are inked and the top one answers, in the gap the one
  // that is inked does, and past that one's end the gap answers for its own
  expect([at(550), at(590), at(700), at(750)]).toEqual([1, 0, 1, 1])
  expect(hitAt([both], 700)?.within).toBe('gap')
})

test('a ribbon of a track underneath takes the hover from a gap too', () => {
  const tracks = [geometry([UNDER], true), geometry([OVER], true)]
  const keyAt = (x: number) => hitAt(tracks, x)?.key
  expect([keyAt(550), keyAt(590), keyAt(700), keyAt(750)]).toEqual([1, 0, 1, 1])
})

test('gaps too narrow to see through keep the hover over a ribbon underneath', () => {
  // SHEARED_DENSE is painted as one solid band, its 0.3px gaps under the 1px
  // that each tile beside them paints
  const both = geometry([UNDER, SHEARED_DENSE], true)
  expect(new Set(sweep(both, 310, 590))).toEqual(new Set([1]))
  // curved, each gap is its full 2px at one end and thinner still mid-band
  expect(new Set(sweep(both, 310, 590, true))).toEqual(new Set([1]))
})

test('a feature whose tiles are each sub-pixel is still hoverable', () => {
  const tiled = geometry([SHEARED_DENSE], true)
  // Not vacuous: every tile is on the non-pickable side of the perpW gate, so
  // answering this hover is the body's doing and nothing else's.
  expect(widestTilePx(tiled)).toBeLessThan(1)
  const { left, right } = midBandSpanPx(SHEARED_DENSE)
  const mid = Math.round((left + right) / 2)
  expect(pickedFeatureAt(tiled, mid)).toBe(0)
  expect(pickedFeatureAt(geometry([SHEARED_DENSE], false), mid)).toBe(0)
})

test('transparent indels answer a hover wherever colored indels do', () => {
  for (const block of [GAPPED, SHEARED_DENSE]) {
    // Past both ends, so the sweep covers the empty canvas either side and a
    // mode answering too widely fails as loudly as one answering too narrowly.
    const { left, right } = midBandSpanPx(block)
    const from = Math.max(1, Math.round(left) - 20)
    const to = Math.round(right) + 20
    expect(sweep(geometry([block], true), from, to)).toEqual(
      sweep(geometry([block], false), from, to),
    )
  }
})

// SHEARED_DENSE with one deletion meeting an insertion, 3px of each, halfway
// along. Colored mode tiles a feature that has one (ADR-275), so its deletion
// wedges sit between the tiles.
const SHEARED_UNALIGNED: Block = {
  ...SHEARED_DENSE,
  cigar: SHEARED_DENSE.cigar.flatMap((op, i) =>
    i === 99 ? [packed(300, CIGAR_D), packed(300, CIGAR_I)] : [op],
  ),
}

test('one unaligned stretch leaves a colored ribbon hoverable all along', () => {
  const colored = geometry([SHEARED_UNALIGNED], false)
  expect([...new Set(colored.kinds)].sort()).toEqual([
    KIND_BASE_TILE,
    KIND_MARKER,
    KIND_CIGAR_D,
  ])
  const { left, right } = midBandSpanPx(SHEARED_UNALIGNED)
  const from = Math.max(1, Math.round(left) - 20)
  const to = Math.round(right) + 20
  const answers = sweep(colored, from, to)
  expect(answers).toEqual(sweep(geometry([SHEARED_UNALIGNED], true), from, to))
  expect(answers.filter(f => f === 0).length).toBeGreaterThan(290)
})

test('a colored wedge names its indel, and the unaligned stretch both sides', () => {
  // 50px of match, a 20px deletion, match, 20px of each side unaligned, match
  const colored = geometry(
    [
      {
        cigar: [
          packed(5000, CIGAR_M),
          packed(2000, CIGAR_D),
          packed(5000, CIGAR_M),
          packed(2000, CIGAR_D),
          packed(3000, CIGAR_I),
          packed(5000, CIGAR_M),
        ],
        queryStart: 0,
        targetStart: 0,
      },
    ],
    false,
  )
  const opsAt = (x: number) => {
    const hit = hitAt([colored], x)
    return (
      hit && getCigarOpsAt(colored, hit.instanceIndex, hit.within ?? 'instance')
    )
  }
  expect(opsAt(20)).toEqual([])
  expect(opsAt(55)).toEqual([{ op: 'D', length: 2000 }])
  expect(opsAt(80)).toEqual([])
  expect(opsAt(125)).toEqual([
    { op: 'D', length: 2000 },
    { op: 'I', length: 3000 },
  ])
})

test('a sub-pixel wedge of a sheared ribbon names its indel', () => {
  const colored = geometry([SHEARED_UNALIGNED], false)
  const { left } = midBandSpanPx(SHEARED_UNALIGNED)
  const named = new Set<string>()
  for (let x = left; x < left + 40; x++) {
    const hit = hitAt([colored], x + 0.5)!
    const ops = getCigarOpsAt(
      colored,
      hit.instanceIndex,
      hit.within ?? 'instance',
    )
    named.add(ops.map(o => `${o.length}${o.op}`).join(','))
  }
  expect([...named].sort()).toEqual(['', '200D'])
})

test('a body loses to a feature drawn over it', () => {
  // The second block lies inside the first's deletion, and is emitted after it,
  // so it is on top — the body must not answer for the ribbon underneath.
  const blocks = [
    GAPPED,
    { cigar: [packed(4000, CIGAR_M)], queryStart: 4000, targetStart: 4000 },
  ]
  expect(pickedFeatureAt(geometry(blocks, true), 60)).toBe(1)
  expect(pickedFeatureAt(geometry(blocks, false), 60)).toBe(1)
})

test('a body thinner than a pixel is no more pickable than a tile', () => {
  // The whole-genome exclusion is what keeps the index small (SYNTENY_LOD.md
  // — `kept` is 0 at that zoom), and a body has to obey it too: this feature is
  // 4px of query span smeared over 600px of travel, which every backend draws as
  // a hairline rather than a band.
  const hairline: Block = {
    cigar: [packed(200, CIGAR_M), packed(200, CIGAR_D), packed(200, CIGAR_M)],
    queryStart: 0,
    targetStart: 60_000,
  }
  expect(pickedFeatureAt(geometry([hairline], true), 2)).toBeUndefined()
  expect(pickedFeatureAt(geometry([hairline], false), 2)).toBeUndefined()
})

test('the space between two places of one alignment is no part of it', () => {
  const apart: Block[] = [
    { cigar: [packed(2000, CIGAR_M)], queryStart: 0, targetStart: 0 },
    { cigar: [packed(2000, CIGAR_M)], queryStart: 8000, targetStart: 8000 },
  ]
  const data = {
    ...geometry(apart, true),
    instanceFeatureIdx: new Uint32Array(2),
    instancePlacementIdx: Uint32Array.from([0, 1]),
  }
  expect(data.instanceCount).toBe(2)
  const at = (bp: number) => pickedFeatureAt(data, bp / BP_PER_PX)
  expect([at(1000), at(5000), at(9000)]).toEqual([0, undefined, 0])
})
