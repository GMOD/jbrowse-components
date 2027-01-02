import { clipBlock } from '../blockClipUtils.ts'
import {
  LINK_ELSEWHERE,
  LINK_FOOT_PX,
  LINK_LINE_MIN_PX,
  LINK_NO_REGION,
  LINK_NO_SIZE,
  LINK_SHAPE_LINE,
  LINK_STEM_PX,
} from '../shaders/linkMark.consts.generated.ts'
import * as iface from '../shaders/linkMark.iface.generated.ts'
import { viewRegionSlot } from '../shaders/linkMark.js.generated.ts'
import { abgrToCssRgba } from './colorFill.ts'
import { recordingContext as mockCtx } from './drawAgainstHit.ts'
import {
  LINK_FOOT_FORWARD,
  LINK_FOOT_REVERSE,
  linkApexes,
  linkFeet,
  linkMark,
  linksOnCanvas,
  linksReachingX,
} from './linkMark.ts'
import { linkedRegion } from './linkRegion.ts'
import { shapeHitNearest } from './markHit.ts'
import { HIDDEN_ROW, NO_ROW_COLOR, buildRowTable } from './rowTable.ts'

import type { LinkChannels, LinkParams, LinkRegion } from './linkMark.ts'

const RED = 0xff0000ff
const BLUE = 0xffff0000

// Two displayed regions side by side: region 0 is bp 0..1000 over px 0..1000,
// region 1 is bp 5000..6000 over px 1000..2000. The block draws region 0.
const regions: LinkRegion[] = [
  { anchorPx: 0, anchorBp: 0, signedPxPerBp: 1 },
  { anchorPx: 1000, anchorBp: 5000, signedPxPerBp: 1 },
]

const block = {
  displayedRegionIndex: 0,
  start: 0,
  end: 1000,
  screenStartPx: 0,
  screenEndPx: 1000,
  reversed: false,
}

const frame = { canvasWidth: 2000, canvasHeight: 100 }

const params: LinkParams = {
  domain: [0, 10],
  regions,
  linkShape: 'dome',
  valued: false,
  sizePx: 2,
}
const domeParams = params

function channels(
  rows: {
    x: number
    x2: number
    region?: number
    y?: number
    size?: number
    color?: number
  }[],
  lanes: { y?: boolean; size?: boolean } = {},
): LinkChannels {
  return {
    x: Uint32Array.from(rows, r => r.x),
    x2: Uint32Array.from(rows, r => r.x2),
    x2Region: Uint32Array.from(rows, r => r.region ?? 0),
    ...(lanes.y ? { y: Float32Array.from(rows, r => r.y ?? 0) } : {}),
    ...(lanes.size
      ? { size: Float32Array.from(rows, r => r.size ?? NaN) }
      : {}),
    color: Uint32Array.from(rows, r => r.color ?? RED),
    count: rows.length,
  }
}

// One instance's anchor, where a display reads a whole region's off one frame.
const apexAt = (
  c: LinkChannels,
  b: typeof block,
  f: typeof frame,
  p: LinkParams,
  i: number,
) => linkApexes(c, b, f, p)(i)

const hit = shapeHitNearest(linkMark)!

function hitAt(c: LinkChannels, x: number, y: number, p = params) {
  return hit(
    c,
    block,
    frame,
    p,
    x,
    y,
    Array.from({ length: c.count }, (_, i) => i),
    Infinity,
  )
}

test('a dome is a half-ellipse from foot to foot, its apex the half-width clamped to the band', () => {
  const c = channels([
    { x: 100, x2: 200 },
    { x: 300, x2: 700 },
  ])
  // 100 px wide: rx 50, ry 50, a semicircle inside the 100 px band, padded
  // by half the 2 px stroke on every side
  expect(linkMark.ink!(c, block, frame, params, 0)).toMatchObject({
    left: 99,
    top: 49,
    width: 102,
    height: 52,
  })
  // 400 px wide: rx 200, ry clamped to the band's 100 less half the stroke,
  // so the ink stops at the band's top edge
  expect(linkMark.ink!(c, block, frame, params, 1)).toMatchObject({
    left: 299,
    top: 0,
    width: 402,
    height: 101,
  })
})

// The highlight strokes the curve rather than shading its box, so the path
// is the painter's own trace: one half-ellipse foot to foot, and for a far
// pair two legs with no arc across the band.
test('a link s ink carries its curve as a path', () => {
  const dome = linkMark.ink!(
    channels([{ x: 100, x2: 200 }]),
    block,
    frame,
    params,
    0,
  )!
  expect(dome.stroke).toEqual({
    d: 'M100 100A50 50 0 0 1 200 100',
    widthPx: 2,
    originX: 0,
    originY: 0,
  })
  const far = linkMark.ink!(
    channels([{ x: 100, x2: 5000 + 7100, region: 1 }]),
    block,
    frame,
    { ...params, linkShape: 'arc' },
    0,
  )!
  const d = far.stroke!.d
  expect(d.match(/M/g)).toHaveLength(2)
  expect(d).not.toContain('A')
  const ys = [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(m =>
    Number(m[2]),
  )
  expect(Math.min(...ys)).toBeGreaterThanOrEqual(far.top)
  expect(Math.max(...ys)).toBeLessThanOrEqual(far.top + far.height)
})

test('an arc is a true semicircle that may leave the band', () => {
  const c = channels([{ x: 300, x2: 700 }])
  expect(
    linkMark.ink!(c, block, frame, { ...params, linkShape: 'arc' }, 0),
  ).toMatchObject({ top: -101, height: 202 })
})

test('a valued link puts its apex at the value on the band scale', () => {
  const c = channels([{ x: 100, x2: 200, y: 5 }], { y: true })
  expect(
    linkMark.ink!(c, block, frame, { ...params, valued: true }, 0),
  ).toMatchObject({ top: 49, height: 52 })
  // inset 10: the value range runs from 10 px above the baseline to 10 px
  // below the band top, so the mid value stands 50 px up as before and the
  // domain's floor 10 px up
  expect(
    linkMark.ink!(c, block, frame, { ...params, valued: true, insetPx: 10 }, 0),
  ).toMatchObject({ top: 49, height: 52 })
  expect(
    linkMark.ink!(
      channels([{ x: 100, x2: 200, y: 0 }], { y: true }),
      block,
      frame,
      { ...params, valued: true, insetPx: 10 },
      0,
    ),
  ).toMatchObject({ top: 89, height: 12 })
})

test('a mate on another displayed region places through that region', () => {
  const c = channels([{ x: 900, x2: 5100, region: 1 }])
  // foot at px 900, mate at px 1100: a 200 px dome centred on the seam
  expect(linkMark.ink!(c, block, frame, params, 0)).toMatchObject({
    left: 899,
    top: 0,
    width: 202,
    height: 101,
  })
})

test('a mate on no region draws a stem at the placed foot', () => {
  const c = channels([{ x: 500, x2: 42, region: LINK_NO_REGION }])
  expect(linkMark.ink!(c, block, frame, params, 0)).toMatchObject({
    left: 499,
    top: 100 - LINK_STEM_PX - 1,
    width: 2,
    height: LINK_STEM_PX + 2,
  })
  const near = hitAt(c, 500, 95)
  expect(near).toMatchObject({ index: 0, distSq: 0 })
  expect(hitAt(c, 504, 95)!.distSq).toBeCloseTo(9)
})

test('the size lane strokes each link through the size scale, and no number takes the thinnest', () => {
  const c = channels(
    [
      { x: 100, x2: 200, size: 0 },
      { x: 300, x2: 400, size: 100 },
      { x: 500, x2: 600 },
    ],
    { size: true },
  )
  const scaled: LinkParams = {
    ...params,
    sizeScale: { domain: [0, 100], scale: 'linear', range: [2, 10] },
  }
  const widths = [0, 1, 2].map(
    i => linkMark.ink!(c, block, frame, scaled, i)!.height - 50,
  )
  expect(widths).toEqual([2, 10, 2])
})

test('a wide pair whose scale holds its apex is an arch, so a view inside the pair shows it passing over', () => {
  // px 100 to px 8100: 8000 px apart on a 2000 px view, past three widths. Its
  // value stands at 60 px of a 100 px band, far under its half-width, so it
  // keeps that apex and is not the circle a far arc becomes.
  const c = channels([{ x: 100, x2: 5000 + 7100, region: 1, y: 6 }], {
    y: true,
  })
  const valued: LinkParams = { ...params, valued: true }
  const ink = linkMark.ink!(c, block, frame, valued, 0)!
  expect(ink.left).toBe(99)
  expect(ink.width).toBeCloseTo(8002)
  // chords, dense over the 2000 px the view shows and sparse past it: a canvas
  // flattens an arc this wide too coarsely to hold its foot
  const d = ink.stroke!.d
  expect(d.startsWith('M100 100L')).toBe(true)
  expect(d.endsWith('L8100 100')).toBe(true)
  // its halves are 0.8 of the view wide, and a level stretch joins them
  expect(d).toContain('L1700 40L6500 40L')
  const xs = d.split('L').map(p => Number.parseFloat(p.replace('M', '')))
  expect(xs.filter(x => x <= 2000).length).toBeGreaterThan(60)
  expect(xs.filter(x => x > 2100).length).toBeLessThan(16)
  // level at the apex across the middle of the pair, where the legs of a
  // circle would have left the canvas empty
  const mid = linkMark.hitNearest!(c, block, frame, valued, 4100, 40, [0], 9)
  expect(mid).toMatchObject({ index: 0, distSq: 0 })
})

test('an arch climbs out of its foot alike however far off the other foot is', () => {
  const valued: LinkParams = { ...params, valued: true }
  // the y the hit test finds the curve at, 200 px in from the foot at px 100
  const riseAt200 = (x2: number) => {
    const c = channels([{ x: 100, x2, y: 6 }], { y: true })
    const y = Array.from({ length: 401 }, (_, k) => k / 4).find(
      y =>
        linkMark.hitNearest!(c, block, frame, valued, 300, y, [0], 9)
          ?.distSq === 0,
    )!
    return 100 - y
  }
  const near = riseAt200(6000)
  expect(near).toBeGreaterThan(28)
  expect(riseAt200(60_000)).toBeCloseTo(near)
  expect(riseAt200(17_000_000)).toBeCloseTo(near)
})

test('zooming a pair past the width it becomes an arch at moves no ink', () => {
  const valued: LinkParams = { ...params, valued: true }
  // half-widths either side of 0.8 of the 2000 px view
  const [ellipse, arch] = [3199.9, 3200.1].map(px => {
    const c = channels([{ x: 0, x2: px * 1000, y: 6 }], { y: true })
    const regions = [{ anchorPx: 0, anchorBp: 0, signedPxPerBp: 0.001 }]
    return apexAt(c, block, frame, { ...valued, regions }, 0)!
  })
  const ink = (px: number, x: number) => {
    const c = channels([{ x: 0, x2: px * 1000, y: 6 }], { y: true })
    const regions = [{ anchorPx: 0, anchorBp: 0, signedPxPerBp: 0.001 }]
    const at = { ...valued, regions }
    return Array.from({ length: 1001 }, (_, k) => k / 10).find(
      y =>
        linkMark.hitNearest!(c, block, frame, at, x, y, [0], 9)?.distSq === 0,
    )
  }
  expect(arch!.rise).toBeCloseTo(ellipse!.rise, 1)
  for (const x of [5, 100, 900, 1900]) {
    expect(ink(3200.1, x)).toBeCloseTo(ink(3199.9, x)!, 1)
  }
})

test('a label on an arch keeps to its middle, held inside the stretch in view', () => {
  // the same 8000 px pair on the 2000 px view, which shows its left quarter
  const c = channels([{ x: 100, x2: 5000 + 7100, region: 1, y: 6 }], {
    y: true,
  })
  const valued: LinkParams = { ...params, valued: true }
  const anchor = apexAt(c, block, frame, valued, 0)!
  // a quarter of the view in from the edge its middle is past
  expect(anchor.x).toBe(1500)
  expect(anchor.halfWidth).toBe(4000)
  // 1400 px up a half 1600 px wide
  expect(anchor.rise).toBeCloseTo(60 * Math.sqrt(1 - (200 / 1600) ** 2))
  expect(
    linkMark.hitNearest!(c, block, frame, valued, anchor.x, anchor.y, [0], 9),
  ).toMatchObject({ index: 0, distSq: 0 })
  // arches over the whole view keep their labels apart, each at its middle
  const centred = channels([{ x: 0, x2: 7000, y: 6 }], { y: true })
  const scrolled = {
    ...valued,
    regions: [{ anchorPx: -2900, anchorBp: 0, signedPxPerBp: 1 }],
  }
  // the pair runs px -2900 to 4100, and its middle is in view, so it is held
  // nowhere
  expect(apexAt(centred, block, frame, scrolled, 0)).toMatchObject({ x: 600 })
  // the arch's middle crosses the view's left edge between these two pans
  const [before, after] = [-3499, -3501].map(anchorPx =>
    apexAt(
      centred,
      block,
      frame,
      {
        ...valued,
        regions: [{ anchorPx, anchorBp: 0, signedPxPerBp: 1 }],
      },
      0,
    )!,
  )
  expect(Math.abs(before!.x - after!.x)).toBeLessThanOrEqual(2)
  // a pair no wider than the view stands its label on its own apex
  const near = channels([{ x: 100, x2: 200 }])
  expect(apexAt(near, block, frame, params, 0)).toMatchObject({
    x: 150,
    rise: 50,
  })
})

test('a far pair answers the leg the cursor is beside, not its mate off screen', () => {
  // A 7000 px pair whose right foot stands at px 900 and whose left foot is
  // off the canvas. Both legs are the same circle, so only the leg each point
  // is held to tells them apart.
  const far: LinkRegion[] = [
    { anchorPx: 0, anchorBp: 0, signedPxPerBp: 1 },
    { anchorPx: -7000, anchorBp: 0, signedPxPerBp: 1 },
  ]
  const rightFoot = channels([{ x: 900, x2: 900, region: 1 }])
  // the same geometry mirrored: the left foot on the canvas, the right one off
  const mirrored: LinkRegion[] = [
    { anchorPx: 100, anchorBp: 0, signedPxPerBp: 1 },
    { anchorPx: 7100, anchorBp: 0, signedPxPerBp: 1 },
  ]
  const leftFoot = channels([{ x: 0, x2: 0, region: 1 }])
  // the cursor's px in from the foot, over a near-miss band no wider than the
  // 8 px the display searches
  const near = (
    c: LinkChannels,
    regions: LinkRegion[],
    dx: number,
    dy: number,
  ) =>
    linkMark.hitNearest!(
      c,
      block,
      frame,
      { ...params, regions },
      (regions === far ? 900 : 100) + dx,
      100 + dy,
      [0],
      64,
    )?.distSq
  for (const [dx, dy, distSq] of [
    [0, 2, 1],
    [-2, 2, 3.34],
    [0, 4, 9],
  ]) {
    expect(near(rightFoot, far, dx!, dy!)).toBeCloseTo(distSq!, 2)
    expect(near(leftFoot, mirrored, -dx!, dy!)).toBeCloseTo(distSq!, 2)
  }
})

test('a far dome off the top of its scale is the circle its band clips to legs', () => {
  // a read pair's y is its own half-span, and a dome with no y rises as far
  // as its band lets it: neither names an apex inside the band
  const pair = [{ x: 100, x2: 5000 + 7100, region: 1, y: 11 }]
  const clamped = channels(pair, { y: true })
  expect(
    apexAt(clamped, block, frame, { ...params, valued: true }, 0),
  ).toBeUndefined()
  expect(apexAt(channels(pair), block, frame, params, 0)).toBeUndefined()
})

test.each([10, 0.1, 0.7])(
  'the highest of an autoscaled axis, %d, keeps its apex past three widths',
  top => {
    const c = channels([{ x: 100, x2: 5000 + 7100, region: 1, y: top }], {
      y: true,
    })
    const valued: LinkParams = { ...params, valued: true, domain: [0, top] }
    expect(apexAt(c, block, frame, valued, 0)!.rise).toBeCloseTo(
      100 * Math.sqrt(1 - (200 / 1600) ** 2),
    )
  },
)

test('a far arc degenerates to legs rising from each foot', () => {
  // the same pair as a true semicircle, whose apex is its half-width
  const params: LinkParams = { ...domeParams, linkShape: 'arc' }
  const c = channels([{ x: 100, x2: 5000 + 7100, region: 1 }])
  const ink = linkMark.ink!(c, block, frame, params, 0)!
  expect(ink.left).toBe(99)
  expect(ink.width).toBeCloseTo(8002)
  // the legs reach the band top plus half the stroke, so the butt cut lands
  // outside the band, not the circle's apex thousands of px up
  expect(ink.top).toBeCloseTo(-2)
  const { ctx, calls } = mockCtx()
  linkMark.paintBlock(ctx, c, block, frame, params)
  // two legs, one polyline each, and every recorded edge lies on the band
  expect(calls.length).toBeGreaterThan(2)
  expect(Math.min(...calls.map(r => r.y))).toBeGreaterThanOrEqual(-2.01)
  expect(Math.max(...calls.map(r => r.y + r.h))).toBeLessThan(102)
})

test('the two blocks holding a pair draw it as one curve, whatever their widths', () => {
  const split: LinkRegion[] = [
    { anchorPx: 0, anchorBp: 0, signedPxPerBp: 1 },
    { anchorPx: 1900, anchorBp: 5000, signedPxPerBp: 1 },
  ]
  const wide = { ...block, end: 1900, screenEndPx: 1900 }
  const narrow = {
    ...block,
    displayedRegionIndex: 1,
    start: 5000,
    end: 5100,
    screenStartPx: 1900,
    screenEndPx: 2000,
  }
  const p = { ...params, regions: split }
  const fromWide = linkMark.ink!(
    channels([{ x: 100, x2: 5050, region: 1 }]),
    wide,
    frame,
    p,
    0,
  )
  const fromNarrow = linkMark.ink!(
    channels([{ x: 5050, x2: 100, region: 0 }]),
    narrow,
    frame,
    p,
    0,
  )
  expect(fromNarrow).toEqual(fromWide)
})

test('a block in a late region places its own foot through its own entry', () => {
  const many: LinkRegion[] = Array.from({ length: 301 }, (_, i) => ({
    anchorPx: i * 10,
    anchorBp: i * 10_000 + 123,
    signedPxPerBp: 0.5,
  }))
  const scratch = new ArrayBuffer(iface.UNIFORMS_SIZE_BYTES)
  const own = { ...block, displayedRegionIndex: 300 }
  linkMark.writeUniforms(
    scratch,
    clipBlock(own, frame.canvasWidth, frame.canvasHeight, { x: 1, y: 1 })!,
    own,
    frame,
    { ...params, regions: many },
  )
  const at = iface.UNIFORM_OFFSET_F32.ownEntry
  expect([...new Float32Array(scratch).slice(at, at + 4)]).toEqual([
    3000,
    3_000_123 - (3_000_123 % 4096),
    3_000_123 % 4096,
    0.5,
  ])
})

test('the region table the shader indexes holds the regions linkedRegion answers', () => {
  const many: LinkRegion[] = Array.from({ length: 1000 }, (_, i) => ({
    anchorPx: i,
    anchorBp: 0,
    signedPxPerBp: 1,
    leftPx: i + 0.25,
    rightPx: i + 0.5,
  }))
  const scratch = new ArrayBuffer(iface.UNIFORMS_SIZE_BYTES)
  const f32 = new Float32Array(scratch)
  const u32 = new Uint32Array(scratch)
  for (const own of [0, 127, 128, 192, 193, 600, 999]) {
    const at = { ...block, displayedRegionIndex: own }
    linkMark.writeUniforms(
      scratch,
      clipBlock(at, frame.canvasWidth, frame.canvasHeight, { x: 1, y: 1 })!,
      at,
      frame,
      { ...params, regions: many },
    )
    const shift = u32[iface.UNIFORM_OFFSET_U32.regionShift]!
    const count = u32[iface.UNIFORM_OFFSET_U32.regionCount]!
    const { regionTable, regionSpan } = iface.UNIFORM_SLOT_ARRAYS
    expect(linkedRegion(many, own, own)).toBe(many[own])
    for (const region of many.keys()) {
      const slot = viewRegionSlot(region, shift)
      const far = linkedRegion(many, own, region)
      expect(slot < count).toBe(far !== undefined)
      if (far) {
        const span = regionSpan[slot >> 1]! + (slot % 2) * 2
        expect([f32[regionTable[slot]!], f32[span], f32[span + 1]]).toEqual([
          far.anchorPx,
          far.leftPx,
          far.rightPx,
        ])
      }
    }
  }
})

test('the packed lanes land at the generated offsets', () => {
  const c = channels(
    [
      { x: 10, x2: 20, region: 1, y: 3, size: 7, color: RED },
      { x: 30, x2: 40, region: LINK_NO_REGION, color: BLUE },
    ],
    { y: true, size: true },
  )
  const buf = linkMark.pass.pack(c) as ArrayBuffer
  const u32 = new Uint32Array(buf)
  const f32 = new Float32Array(buf)
  const s = iface.INSTANCE_STRIDE_WORDS
  const U = iface.INSTANCE_OFFSET_U32
  const F = iface.INSTANCE_OFFSET_F32
  expect(u32[U.x]).toBe(10)
  expect(u32[U.x2]).toBe(20)
  expect(u32[U.x2Region]).toBe(1)
  expect(f32[F.y]).toBe(3)
  expect(f32[F.size]).toBe(7)
  expect(u32[U.color]).toBe(RED)
  expect(u32[s + U.x2Region]).toBe(LINK_NO_REGION)
  expect(f32[s + F.size]).toBe(Math.fround(LINK_NO_SIZE))
  expect(u32[s + U.color]).toBe(BLUE)
})

test('the hit is the nearest point of the stroke, and on the ink it is the cursor', () => {
  const c = channels([{ x: 100, x2: 200 }])
  // the apex of a 100 px semicircle is at (150, 50); the stroke is 2 px
  expect(hitAt(c, 150, 50)).toMatchObject({ index: 0, distSq: 0 })
  const above = hitAt(c, 150, 40)!
  expect(above.y).toBeCloseTo(49)
  expect(above.distSq).toBeCloseTo(81)
  // below the baseline the nearest ink is the nearer foot
  const below = hitAt(c, 190, 110)!
  expect(below.x).toBeCloseTo(200 - Math.sqrt(2) / 2, 1)
  expect(below.distSq).toBeCloseTo((Math.hypot(10, 10) - 1) ** 2, 5)
  // inside the hollow of the dome is not on the ink
  expect(hitAt(c, 150, 90)!.distSq).toBeGreaterThan(30 ** 2)
})

test('later-painted wins on the ink, nearer wins off it', () => {
  const c = channels([
    { x: 100, x2: 200, color: RED },
    { x: 100, x2: 200, color: BLUE },
  ])
  expect(hit(c, block, frame, params, 150, 50, [1, 0], Infinity)).toMatchObject(
    { index: 1 },
  )
  const c2 = channels([
    { x: 100, x2: 200 },
    { x: 400, x2: 500 },
  ])
  expect(hitAt(c2, 452, 60)).toMatchObject({ index: 1 })
})

test('a line is a straight segment at the apex height, widened to its minimum under a pixel', () => {
  const c = channels(
    [
      { x: 100, x2: 300, y: 5 },
      { x: 400, x2: 400, y: 10 },
    ],
    { y: true },
  )
  const line: LinkParams = { ...params, linkShape: 'line', valued: true }
  expect(linkMark.ink!(c, block, frame, line, 0)).toMatchObject({
    left: 99,
    top: 49,
    width: 202,
    height: 2,
  })
  expect(linkMark.ink!(c, block, frame, line, 1)).toMatchObject({
    left: 400 - LINK_LINE_MIN_PX / 2 - 1,
    top: -1,
    width: LINK_LINE_MIN_PX + 2,
    height: 2,
  })
  expect(hitAt(c, 200, 50, line)).toMatchObject({ index: 0, distSq: 0 })
  expect(hitAt(c, 310, 50, line)!.distSq).toBeCloseTo((10 - 1) ** 2)
  // unvalued, the segment lies on the baseline
  expect(
    linkMark.ink!(c, block, frame, { ...params, linkShape: 'line' }, 0),
  ).toMatchObject({ top: 99, height: 2 })
})

test('a reversed scale hangs the curve from the top of a band placed by its offset', () => {
  const c = channels([{ x: 100, x2: 200 }])
  const down: LinkParams = {
    ...params,
    reverse: true,
    rowOffsetPx: 20,
    rowHeight: 60,
  }
  expect(linkMark.ink!(c, block, frame, down, 0)).toMatchObject({
    left: 99,
    top: 19,
    width: 102,
    height: 52,
  })
  expect(hitAt(c, 150, 70, down)).toMatchObject({ index: 0, distSq: 0 })
  const under = hitAt(c, 150, 80, down)!
  expect(under.y).toBeCloseTo(71)
  expect(under.distSq).toBeCloseTo(81)
  const { ctx, calls } = mockCtx()
  linkMark.paintBlock(ctx, c, block, frame, down)
  expect(Math.min(...calls.map(r => r.y))).toBeCloseTo(19)
  expect(Math.max(...calls.map(r => r.y + r.h))).toBeCloseTo(71)
})

test('the apex is where the painted curve peaks, on either side of its band, and a far arc has none', () => {
  const c = channels([
    { x: 100, x2: 200 },
    { x: 500, x2: 42, region: LINK_NO_REGION },
    { x: 100, x2: 900, region: 1 },
  ])
  const down: LinkParams = { ...params, reverse: true, rowOffsetPx: 20 }
  for (const p of [params, down]) {
    const ink = linkMark.ink!(c, block, frame, p, 0)!
    const apex = apexAt(c, block, frame, p, 0)!
    expect(apex).toMatchObject({ x: 150, rise: 50, halfWidth: 50 })
    expect(apex.inward).toBe(p.reverse ? -1 : 1)
    expect(apex.y - apex.inward * (apex.strokePx / 2)).toBeCloseTo(
      p.reverse ? ink.top + ink.height : ink.top,
    )
  }
  expect(apexAt(c, block, frame, params, 1)).toMatchObject({
    x: 500,
    y: 100 - LINK_STEM_PX,
    halfWidth: 0,
  })
  const narrow = { ...frame, canvasWidth: 300 }
  expect(apexAt(c, block, narrow, params, 2)).toBeUndefined()
  expect(apexAt(c, block, narrow, { ...params, linkShape: 'arc' }, 2)).toBe(
    undefined,
  )
})

describe('linksOnCanvas', () => {
  // a 300 px canvas over one region at 1 bp a px, bp 100,000 at its left edge
  const at: LinkRegion[] = [
    { anchorPx: 0, anchorBp: 100_000, signedPxPerBp: 1 },
  ]
  const small = { canvasWidth: 300, canvasHeight: 100 }
  const shown = (
    x: number,
    x2: number,
    over: Partial<LinkParams> = {},
    row: { region?: number; y?: number } = {},
  ) => {
    const c = channels([{ x: 100_000 + x, x2: 100_000 + x2, ...row }], {
      y: row.y !== undefined,
    })
    const p = { ...params, regions: at, ...over }
    const answered = linksOnCanvas(c, block, small, p)(0)
    let inked = false
    for (let px = 0; px <= 300 && !inked; px += 2) {
      for (let py = 0; py <= 100 && !inked; py += 2) {
        inked = !!hit(c, block, small, p, px, py, [0], 2)
      }
    }
    expect([x, x2, answered]).toEqual([x, x2, inked])
    return answered
  }

  test('a curve over the canvas is on it with both feet off, and one beside it is not', () => {
    expect(shown(-50, 350)).toBe(true)
    expect(shown(350, -50)).toBe(true)
    expect(shown(-200, -50)).toBe(false)
    expect(shown(350, 500)).toBe(false)
    for (const linkShape of ['nested', 'line'] as const) {
      expect(shown(-50, 350, { linkShape })).toBe(true)
    }
  })

  test('a far pair is on the canvas by a leg alone', () => {
    expect(shown(-1000, 1000)).toBe(false)
    expect(shown(150, 2000)).toBe(true)
    expect(shown(-2000, 150)).toBe(true)
  })

  test('a far pair whose scale holds its apex arches over the canvas', () => {
    const valued = { valued: true }
    expect(shown(-1000, 1000, valued, { y: 5 })).toBe(true)
    expect(shown(-1000, 1000, valued, { y: 50 })).toBe(false)
  })

  test('an arc is on the canvas where it has not risen off it', () => {
    const arc = { linkShape: 'arc' as const }
    expect(shown(-150, 450, arc)).toBe(false)
    expect(shown(-8, 440, arc)).toBe(true)
    expect(shown(-150, 450, { ...arc, reverse: true })).toBe(false)
  })

  test('a stem is on the canvas where its foot is, and a curve drawn elsewhere never is', () => {
    expect(shown(150, 0, {}, { region: LINK_NO_REGION })).toBe(true)
    expect(shown(-50, 350, {}, { region: LINK_NO_REGION })).toBe(false)
    expect(shown(50, 250, {}, { region: LINK_ELSEWHERE })).toBe(false)
  })

  test('a region the view no longer shows has no link on the canvas', () => {
    const c = channels([{ x: 10, x2: 20 }])
    const gone = { ...block, displayedRegionIndex: 4 }
    expect(linksOnCanvas(c, gone, small, params)(0)).toBe(false)
  })
})

test('the gate the painter walks behind answers for every link it draws', () => {
  // a 300 px canvas over one region at 1 bp a px, bp 100,000 at its left edge
  const at: LinkRegion[] = [
    { anchorPx: 0, anchorBp: 100_000, signedPxPerBp: 1 },
  ]
  const small = { canvasWidth: 300, canvasHeight: 100 }
  const p: LinkParams = { ...params, regions: at }
  const pairs = [
    [-50, 350],
    [-200, -50],
    [350, 500],
    [-2000, 150],
    [-2, -1],
    [-9, -6],
    [-1000, 1000],
  ]
  const c = channels(
    pairs.map(([x, x2]) => ({ x: 100_000 + x!, x2: 100_000 + x2! })),
  )
  const answered = (by: (i: number) => boolean) =>
    [...new Array(c.count).keys()].filter(by)
  // the pair a px off the left edge inks it with half its stroke, the one 6 px
  // off inks nothing, and a far pair standing off the canvas on both legs
  // draws none of itself
  expect(answered(linksOnCanvas(c, block, small, p))).toEqual([0, 3, 4])
  const reaches = linksReachingX(c, 0, p)
  // the gate admits each of those, and the far pair besides: how high that one
  // arches is the domain's own question, which the axis is resolving
  expect(answered(i => reaches(i, 0, 300))).toEqual([0, 3, 4, 6])
  // a region the view no longer shows reaches nowhere
  expect(linksReachingX(c, 4, p)(0, 0, 300)).toBe(false)
})

test('a stem rises as far as the mark says, and a dash strokes only straight ink', () => {
  const c = channels([
    { x: 500, x2: 42, region: LINK_NO_REGION },
    { x: 100, x2: 200 },
  ])
  const long: LinkParams = { ...params, stemPx: 80, strokeDash: [3, 3] }
  expect(linkMark.ink!(c, block, frame, long, 0)).toMatchObject({
    top: 19,
    height: 82,
  })
  const dashes: number[][] = []
  const { ctx } = mockCtx()
  ctx.setLineDash = (d: number[]) => {
    dashes.push(d)
  }
  linkMark.paintBlock(ctx, c, block, frame, long)
  expect(dashes).toEqual([[3, 3], [], []])
})

test.each([
  [false, 100 - LINK_STEM_PX, Math.PI],
  [true, LINK_STEM_PX, 0],
])(
  'a stem ends in a round tip filled on its far side, reverse %s',
  (reverse, tipY, start) => {
    const c = channels([{ x: 500, x2: 42, region: LINK_NO_REGION }])
    const calls: unknown[][] = []
    const { ctx } = mockCtx()
    const spy = Object.assign(ctx, {
      arc(...args: number[]) {
        calls.push(['arc', ...args])
      },
      fill() {
        calls.push(['fill', spy.fillStyle])
      },
    })
    linkMark.paintBlock(spy, c, block, frame, { ...params, reverse })
    expect(calls).toEqual([
      ['arc', 500, tipY, 1, start, start + Math.PI],
      ['fill', abgrToCssRgba(RED)],
    ])
  },
)

test('a foot ticks along its arm, mirrored on a reversed region and stopped at the region edge', () => {
  const bounded: LinkRegion[] = [
    { anchorPx: 0, anchorBp: 0, signedPxPerBp: 1, leftPx: 0, rightPx: 1000 },
    {
      anchorPx: 2000,
      anchorBp: 5000,
      signedPxPerBp: -1,
      leftPx: 1000,
      rightPx: 2000,
    },
  ]
  const p = { ...params, regions: bounded, footPx: 20 }
  // x at px 990 pointing forward runs 10 px to the seam; x2 at bp 5100 on the
  // reversed region is px 1900, and forward there points left
  const c: LinkChannels = {
    ...channels([{ x: 990, x2: 5100, region: 1 }]),
    feet: Uint8Array.of(linkFeet(1, 1)),
  }
  const feet: [number, number, number, number][] = []
  const { ctx, calls } = mockCtx()
  const stroke = ctx.stroke.bind(ctx)
  ctx.stroke = () => {
    stroke()
    feet.push(...calls.splice(0).map(r => [r.x, r.y, r.w, r.h] as never))
  }
  linkMark.paintBlock(ctx, c, block, frame, p)
  const ticks = feet.filter(([, , , h]) => h === 2)
  expect(ticks).toEqual(
    expect.arrayContaining([
      [989, 98, 12, 2],
      [1879, 98, 22, 2],
    ]),
  )
  expect(hitAt(c, 1885, 99, p)).toMatchObject({ distSq: 0 })
  expect(hitAt(c, 995, 99, p)).toMatchObject({ distSq: 0 })
  const ink = linkMark.ink!(c, block, frame, p, 0)!
  expect(ink.left).toBe(989)
  expect(ink.top + ink.height).toBe(101)
})

// A hover asks within a few px, so the scan rejects an instance off its feet
// before placing it; a foot pointing away from its pair is ink past them.
test('a foot pointing outward answers a hover at its tip', () => {
  const p = { ...params, footPx: 20 }
  const c: LinkChannels = {
    ...channels([{ x: 100, x2: 200 }]),
    feet: Uint8Array.of(linkFeet(-1, 1)),
  }
  const near = (x: number) =>
    hit(c, block, frame, p, x, 99, [0], 3 ** 2)?.distSq
  expect(near(82)).toBe(0)
  expect(near(218)).toBe(0)
  expect(near(70)).toBeUndefined()
})

test('a stem carries no far foot, and a link naming no feet draws none', () => {
  const stem: LinkChannels = {
    ...channels([{ x: 500, x2: 42, region: LINK_NO_REGION }]),
    feet: Uint8Array.of(linkFeet(-1, 1)),
  }
  const ink = linkMark.ink!(stem, block, frame, params, 0)!
  expect(ink.left).toBe(500 - LINK_FOOT_PX - 1)
  expect(ink.width).toBe(LINK_FOOT_PX + 2)
  const bare = channels([{ x: 100, x2: 200 }])
  expect(linkMark.ink!(bare, block, frame, params, 0)!.width).toBe(102)
  const buf = linkMark.pass.pack(stem) as ArrayBuffer
  expect(new Uint32Array(buf)[iface.INSTANCE_OFFSET_U32.feet]).toBe(
    LINK_FOOT_REVERSE | (LINK_FOOT_FORWARD << 2),
  )
})

test('the band placement, direction, stem and dash reach the uniforms', () => {
  const scratch = new ArrayBuffer(iface.UNIFORMS_SIZE_BYTES)
  linkMark.writeUniforms(
    scratch,
    clipBlock(block, frame.canvasWidth, frame.canvasHeight, { x: 1, y: 1 })!,
    block,
    frame,
    {
      ...params,
      linkShape: 'line',
      rowOffsetPx: 12,
      reverse: true,
      stemPx: 30,
      strokeDash: [4, 2],
    },
  )
  const f32 = new Float32Array(scratch)
  const i32 = new Int32Array(scratch)
  const F = iface.UNIFORM_OFFSET_F32
  const I = iface.UNIFORM_OFFSET_I32
  expect(f32[F.rowOffsetPx]).toBe(12)
  expect(i32[I.reverse]).toBe(1)
  expect(f32[F.stemPx]).toBe(30)
  expect([f32[F.dashPx], f32[F.gapPx]]).toEqual([4, 2])
  expect(i32[I.linkShape]).toBe(LINK_SHAPE_LINE)
})

describe('a row table between the instance key and the band it draws on', () => {
  const GREEN = 0xff00ff00
  const table = buildRowTable(
    Uint32Array.of(2, HIDDEN_ROW, 0, 1),
    Uint32Array.of(NO_ROW_COLOR, NO_ROW_COLOR, GREEN, NO_ROW_COLOR),
  )
  const tall = { canvasWidth: 2000, canvasHeight: 150 }
  const banded: LinkParams = { ...params, rowHeight: 50 }
  const withTable: LinkParams = { ...banded, rowTable: table }
  const X = [100, 300, 500, 700]
  const keyed = (keep: number[], row: number[], color: number[]) => ({
    ...channels(
      keep.map((k, j) => ({ x: X[k]!, x2: X[k]! + 100, color: color[j] })),
    ),
    row: Uint32Array.from(row),
  })
  const byKey = keyed([0, 1, 2, 3], [0, 1, 2, 3], [RED, RED, RED, BLUE])
  const slotted = keyed([0, 2, 3], [2, 0, 1], [RED, GREEN, BLUE])
  const paint = (c: LinkChannels, p: LinkParams) => {
    const { ctx, calls } = mockCtx()
    linkMark.paintBlock(ctx, c, block, tall, p)
    return calls
  }
  const ink = (c: LinkChannels, p: LinkParams, i: number) =>
    linkMark.ink!(c, block, tall, p, i)
  const hitNear = (p: LinkParams, x: number, y: number) =>
    hit(byKey, block, tall, p, x, y, [0, 1, 2, 3], 16)

  test('strokes each key on its slot in its override, and the hidden key nowhere', () => {
    const calls = paint(byKey, withTable)
    expect(calls).toEqual(paint(slotted, banded))
    expect(new Set(calls.map(r => r.fillStyle))).toEqual(
      new Set([RED, GREEN, BLUE].map(abgrToCssRgba)),
    )
    expect(calls.filter(r => r.x < 450 && r.x + r.w > 250)).toEqual([])
  })

  test('the ink follows the slot, and the hidden key has none', () => {
    expect([0, 2, 3].map(i => ink(byKey, withTable, i)?.top)).toEqual([
      100, 0, 50,
    ])
    expect(ink(byKey, withTable, 1)).toBeUndefined()
  })

  test('the hit test finds each key on its slot and never the hidden one', () => {
    expect(hitNear(withTable, 150, 100)).toMatchObject({ index: 0 })
    expect(hitNear(withTable, 550, 0)).toMatchObject({ index: 2 })
    expect(hitNear(withTable, 750, 50)).toMatchObject({ index: 3 })
    expect(hitNear(banded, 350, 50)).toMatchObject({ index: 1, distSq: 0 })
    expect(hitNear(withTable, 350, 50)).toBeUndefined()
  })

  test('an identity table strokes what no table strokes', () => {
    const identity = buildRowTable(Uint32Array.of(0, 1, 2, 3))
    const bare = paint(byKey, banded)
    expect(bare.length).toBeGreaterThan(0)
    expect(paint(byKey, { ...banded, rowTable: identity })).toEqual(bare)
  })

  test('the pass samples the table and the uniforms say how many keys', () => {
    expect(linkMark.textures!(withTable).rowTable).toBe(table.texture)
    expect(linkMark.textures!(banded).rowTable).toBeUndefined()
    const clip = clipBlock(block, tall.canvasWidth, tall.canvasHeight, {
      x: 1,
      y: 1,
    })!
    const scratch = new ArrayBuffer(iface.UNIFORMS_SIZE_BYTES)
    const i32 = new Int32Array(scratch)
    linkMark.writeUniforms(scratch, clip, block, tall, withTable)
    expect(i32[iface.UNIFORM_OFFSET_I32.rowTableKeys]).toBe(4)
    linkMark.writeUniforms(scratch, clip, block, tall, banded)
    expect(i32[iface.UNIFORM_OFFSET_I32.rowTableKeys]).toBe(-1)
  })
})

describe('nested', () => {
  const nested: LinkParams = { ...params, linkShape: 'nested' }

  // The drawn height of a pair's curve at canvas x, off its own ink box.
  function heightAt(x: number, x2: number, at: number, p = nested) {
    const c = channels([{ x, x2 }])
    const { rise } = apexAt(c, block, frame, p, 0)!
    const half = (x2 - x) / 2
    return rise * Math.sqrt(Math.max(1 - ((at - (x + x2) / 2) / half) ** 2, 0))
  }

  function crosses(
    outer: [number, number],
    inner: [number, number],
    p = nested,
  ) {
    const steps = 200
    return Array.from(
      { length: steps - 1 },
      (_, k) => inner[0] + ((k + 1) * (inner[1] - inner[0])) / steps,
    ).some(at => heightAt(...inner, at, p) > heightAt(...outer, at, p) + 1e-9)
  }

  const holds: [[number, number], [number, number]][] = [
    [
      [100, 400],
      [110, 300],
    ],
    [
      [110, 300],
      [120, 200],
    ],
    [
      [0, 1000],
      [1, 999],
    ],
    [
      [0, 1000],
      [0, 40],
    ],
    [
      [100, 110],
      [101, 104],
    ],
  ]

  test.each(holds)('a pair at %j stays over the one at %j', (outer, inner) => {
    expect(crosses(outer, inner)).toBe(false)
  })

  test('a dome crosses a pair it holds, which is what nested is for', () => {
    expect(crosses([100, 600], [110, 400], params)).toBe(true)
    expect(crosses([100, 600], [110, 400])).toBe(false)
  })

  test('pairs that cross still draw curves that cross', () => {
    const over = (at: number) => heightAt(100, 300, at) - heightAt(200, 500, at)
    expect(over(201)).toBeGreaterThan(0)
    expect(over(299)).toBeLessThan(0)
  })

  test('a far pair s legs stay outside a pair it holds, on a reversed region too', () => {
    const narrow = { canvasWidth: 200, canvasHeight: 100 }
    for (const region of [
      { anchorPx: 20, anchorBp: 0, signedPxPerBp: 1 },
      { anchorPx: 180, anchorBp: 0, signedPxPerBp: -1 },
    ]) {
      const p: LinkParams = { ...nested, regions: [region] }
      const pathOf = (x2: number, x = 0) =>
        linkMark.ink!(channels([{ x, x2 }]), block, narrow, p, 0)!
      expect(apexAt(channels([{ x: 0, x2: 700 }]), block, narrow, p, 0)).toBe(
        undefined,
      )
      const inner = apexAt(channels([{ x: 4, x2: 500 }]), block, narrow, p, 0)!
      // The far leg is a circle of radius 350 from the outer foot; the inner
      // ellipse's height at each px in from its own foot stays under it.
      for (let d = 1; d < 100; d++) {
        const leg = Math.sqrt((d + 4) * (700 - d - 4))
        const ellipse =
          inner.rise *
          Math.sqrt(1 - ((d - inner.halfWidth) / inner.halfWidth) ** 2)
        expect(Math.min(leg, 100)).toBeGreaterThan(ellipse)
      }
      expect(pathOf(700).stroke!.d).toContain('L')
    }
  })

  test('the widest pair short of a far circle stops inside its row, whatever its stroke', () => {
    // 3 view widths is a half-width of 150 on a 100 px canvas
    const narrow = { canvasWidth: 100, canvasHeight: 100 }
    for (const p of [
      { ...nested, sizePx: 10 },
      {
        ...nested,
        sizeScale: { domain: [0, 1], scale: 'linear', range: [1, 10] },
      } satisfies LinkParams,
    ]) {
      const apex = (x2: number) =>
        apexAt(channels([{ x: 0, x2 }]), block, narrow, p, 0)
      expect(apex(300)!.rise).toBeCloseTo(95)
      expect(apex(301)).toBeUndefined()
      expect(apex(20)!.rise).toBeCloseTo(10)
    }
    const ink = linkMark.ink!(
      channels([{ x: 0, x2: 300 }]),
      block,
      narrow,
      { ...nested, sizePx: 10 },
      0,
    )!
    expect(ink.top).toBeCloseTo(0)
  })
})
