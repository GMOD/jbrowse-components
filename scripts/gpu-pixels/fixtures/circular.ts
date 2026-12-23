import { ribbonAnglesAt } from '../../../plugins/circular-view/src/chords/chordStage.ts'
import { traceRibbon } from '../../../plugins/circular-view/src/chords/ribbonGeometry.ts'
import { polarPoint } from '../../../plugins/circular-view/src/chords/shaders/chordStage.js.generated.ts'
import * as ribbon from '../../../plugins/circular-view/src/chords/shaders/ribbon.generated.ts'
import * as ring from '../../../plugins/circular-view/src/rings/shaders/ringWarp.generated.ts'
import { CLEAR, abgr, defineFixture, paintOver, rgba } from '../fixture.ts'

import type { PathSink } from '../../../plugins/circular-view/src/chords/pathSink.ts'
import type { Budget, Shape } from '../fixture.ts'

const BLUE = [40, 90, 200] as const

type Point = readonly [number, number]

const STEPS = 400

/** What the Canvas2D painter would fill, as closed polygons about `center`. */
function polygonSink([cx, cy]: Point) {
  const subpaths: Point[][] = []
  const to = (x: number, y: number) => {
    subpaths.at(-1)!.push([x + cx, y + cy])
  }
  const sink: PathSink = {
    moveTo(radius, radians) {
      subpaths.push([])
      to(...polarPoint(radius, radians))
    },
    arcTo(from, end, radius) {
      for (let k = 1; k <= STEPS; k++) {
        to(...polarPoint(radius, from + ((end - from) * k) / STEPS))
      }
    },
    quadTo(controlX, controlY, radius, radians) {
      const [startX, startY] = subpaths.at(-1)!.at(-1)!
      const [endX, endY] = polarPoint(radius, radians)
      for (let k = 1; k <= STEPS; k++) {
        const t = k / STEPS
        const at = (p0: number, c: number, p1: number) =>
          (1 - t) ** 2 * p0 + 2 * (1 - t) * t * c + t * t * p1
        to(at(startX - cx, controlX, endX), at(startY - cy, controlY, endY))
      }
    },
    close() {},
  }
  return { sink, subpaths }
}

/** Polygons filled as one under the nonzero rule, edges bucketed by half px. */
function fillOf(subpaths: readonly (readonly Point[])[]): Shape['inside'] {
  const rows = new Map<number, [Point, Point][]>()
  for (const points of subpaths) {
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]!
      const last = Math.floor(Math.max(a[1], b[1]) * 2)
      for (let r = Math.floor(Math.min(a[1], b[1]) * 2); r <= last; r++) {
        const row = rows.get(r)
        if (row) {
          row.push([a, b])
        } else {
          rows.set(r, [[a, b]])
        }
      }
    })
  }
  return (x, y) => {
    let winding = 0
    for (const [a, b] of rows.get(Math.floor(y * 2)) ?? []) {
      if (
        a[1] <= y !== b[1] <= y &&
        a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) > x
      ) {
        winding += b[1] > a[1] ? 1 : -1
      }
    }
    return winding !== 0
  }
}

interface Ribbon {
  /** radians, the span and its mate's */
  x: Point
  y: Point
  strand: number
}

interface Frame {
  radius: number
  alpha: number
  width: number
  height: number
  /** the circle's centre, which a crop onto one end puts off the canvas */
  center: Point
}

const wholeCircle = (radius: number): Omit<Frame, 'alpha'> => ({
  radius,
  width: 2 * radius + 20,
  height: 2 * radius + 20,
  center: [radius + 10, radius + 10],
})

function ribbonLanes(ribbons: readonly Ribbon[]) {
  return {
    x1: Float32Array.from(ribbons, r => r.x[0]),
    x2: Float32Array.from(ribbons, r => r.x[1]),
    y1: Float32Array.from(ribbons, r => r.y[0]),
    y2: Float32Array.from(ribbons, r => r.y[1]),
    xGaps: new Uint32Array(ribbons.length),
    yGaps: new Uint32Array(ribbons.length),
    strand: Float32Array.from(ribbons, r => r.strand),
    color: Uint32Array.from(ribbons, () => abgr(BLUE)),
    count: ribbons.length,
    features: [],
  }
}

function ribbonFixture(
  name: string,
  about: string,
  ribbons: readonly Ribbon[],
  { radius, alpha, width, height, center }: Frame,
  budget: Budget,
  dprs?: number[],
) {
  const lanes = ribbonLanes(ribbons)
  const stage = {
    radiansPerBp: 1,
    gapRadians: 0,
    offsetRadians: 0,
    radiusPx: radius,
    bezierRadiusPx: radius * 0.1,
  }
  const color = rgba(BLUE, alpha)
  const shapes = ribbons.map((_, i): Shape => {
    const { sink, subpaths } = polygonSink(center)
    traceRibbon(
      sink,
      ribbonAnglesAt(lanes, i, stage),
      radius,
      stage.bezierRadiusPx,
    )
    return { inside: fillOf(subpaths), color }
  })
  return defineFixture({
    name,
    slang: 'plugins/circular-view/src/chords/shaders/ribbon.slang',
    about,
    mod: ribbon,
    width,
    height,
    dprs,
    count: ribbons.length,
    instances: lanes,
    uniforms: dpr => ({
      ...stage,
      centerX: center[0],
      centerY: center[1],
      canvasWidth: width,
      canvasHeight: height,
      alpha,
      strokeWidthPx: 1,
      devicePixelRatio: dpr,
      thinFadeFloor: 1,
      focusGaps: -1,
    }),
    reference: paintOver(shapes),
    translucent: alpha,
    budget,
  })
}

// four ribbons clear of each other, each twisted, from under the 2 px floor to
// a few px wide at both ends
const NECKS = [0.5, 1.9, 2.4, 5].map((endPx, i): Ribbon => {
  const span = endPx / 110
  const from = 0.4 + 0.3 * i
  return { x: [from, from + span], y: [-from - span, -from], strand: 1 }
})

// 6 and 2 px ends all but opposite each other: the curves turn a hair under half
// the circle, and the way between the ends' middles a hair over
const ANTIPODAL_NECK: Ribbon = {
  x: [1.6, 1.6 + 6 / 110],
  y: [1.6 + Math.PI + 3 / 110, 1.6 + Math.PI + 5 / 110],
  strand: 1,
}

// one self-alignment row to a picture, its two ends sharing some of the rim
const OVERLAPS: [name: string, about: string, ribbon: Ribbon][] = [
  [
    'identity',
    'a stretch on itself, which fills nothing',
    { x: [0.5, 2.5], y: [0.5, 2.5], strand: 1 },
  ],
  [
    'tandem',
    'a stretch on itself a little further along, a lens at each end',
    { x: [0.5, 2.5], y: [0.8, 2.8], strand: 1 },
  ],
  [
    'tandem-reversed',
    'the same two stretches inverted, two crossed lenses filled once',
    { x: [0.5, 2.5], y: [0.8, 2.8], strand: -1 },
  ],
  [
    'nested',
    'a short stretch inside a long one',
    { x: [0.5, 1.9], y: [0.9, 1.4], strand: 1 },
  ],
  [
    'nested-reversed',
    'a short stretch inverted inside a long one, one lens inside the other',
    { x: [0.5, 1.9], y: [0.9, 1.4], strand: -1 },
  ],
  [
    'touching',
    'two stretches end to end',
    { x: [0.5, 1], y: [1, 1.5], strand: 1 },
  ],
  [
    'one-end-shared',
    'a stretch and its first half, inverted',
    { x: [0.5, 1.5], y: [0.5, 1], strand: -1 },
  ],
  [
    'near',
    'two stretches 2 px apart, whose curves bow into each other',
    { x: [0.49, 1.1], y: [1.13, 2.98], strand: 1 },
  ],
  [
    'thin-tandem',
    'a tandem 3 px wide, a neck down its middle',
    { x: [0.5, 0.55], y: [0.53, 0.58], strand: 1 },
  ],
  [
    'palindrome',
    'a stretch on itself inverted, one lens',
    { x: [0.5, 2.74], y: [0.5, 2.74], strand: -1 },
  ],
  [
    'mirrored',
    'a stretch and its inverted copy on a reversed slice',
    { x: [0.5, 1.3], y: [1.6, 0.8], strand: -1 },
  ],
  [
    'across-start',
    'a stretch either side of where the axis starts',
    { x: [6.1, 6.9], y: [-0.4, 0.4], strand: 1 },
  ],
  [
    'past-half',
    'two inverted stretches, each over half the circle and meeting at both ends',
    { x: [0, 3.6], y: [3.2, 6.5], strand: -1 },
  ],
  [
    'back-to-back',
    'two inverted stretches of two thirds of the circle, their curves back to back',
    { x: [1.35, 5.65], y: [1.7, 5.95], strand: -1 },
  ],
]

// two ends under a px apart that make half the circle between them: one curve
// runs to the middle and back beside itself, and the rim past the middle is whole
const FOLDED: Ribbon = { x: [3.21, 4.77], y: [1.63, 3.22], strand: -1 }

const RING = { radius: 90, inner: 45, outer: 60, size: 140 }

function ringFixture() {
  const { radius, inner, outer, size } = RING
  const strip = { width: Math.round(2 * Math.PI * radius), height: 16 }
  const [r, g, b] = BLUE
  const data = new Uint8Array(strip.width * strip.height * 4)
  for (let k = 0; k < data.length; k += 4) {
    data.set([r, g, b, 255], k)
  }
  const ink = rgba(BLUE)
  return defineFixture({
    name: 'circular-ring-solid',
    slang: 'plugins/circular-view/src/rings/shaders/ringWarp.slang',
    about: 'a solid strip bent round the circle: two rims, no seam',
    mod: ring,
    width: size,
    height: size,
    count: 1,
    instances: { innerPx: [inner], outerPx: [outer] },
    textures: { strip: { data, ...strip } },
    uniforms: dpr => ({
      centerX: size / 2,
      centerY: size / 2,
      canvasWidth: size,
      canvasHeight: size,
      offsetRadians: 0.3,
      devicePixelRatio: dpr,
    }),
    reference: (x, y) => {
      const d = Math.hypot(x - size / 2, y - size / 2)
      return d >= inner && d <= outer ? ink : CLEAR
    },
    budget: { max: 0.12, meanErr: 0.01 },
  })
}

export default [
  ribbonFixture(
    'circular-ribbon-large',
    'one end of an even band on a 330 px circle, its cap and band sharing an edge',
    [{ x: [1.49226, 1.89226], y: [3.69226, 4.09226], strand: -1 }],
    { radius: 330, alpha: 0.45, width: 150, height: 80, center: [114, -260] },
    { twice: 0, holes: 0, meanErr: 0.01 },
    [2],
  ),
  ribbonFixture(
    'circular-ribbon-twisted',
    'a forward alignment on a circle, its two curves crossing',
    [{ x: [0.2, 0.6], y: [2.4, 2.8], strand: 1 }],
    { ...wholeCircle(110), alpha: 0.45 },
    { twice: 0, holes: 0, meanErr: 0.01 },
    [1, 2],
  ),
  ribbonFixture(
    'circular-ribbon-necks',
    'twisted ribbons a few px wide at most, unbroken where their curves cross',
    NECKS,
    { ...wholeCircle(110), alpha: 0.45 },
    { twice: 0, holes: 4, meanErr: 0.06 },
    [1, 2],
  ),
  ribbonFixture(
    'circular-ribbon-necks-antipodal',
    'a twisted ribbon through the centre, its neck on the same side of it',
    [ANTIPODAL_NECK],
    { ...wholeCircle(110), alpha: 0.45 },
    { twice: 0, meanErr: 0.03 },
    [1, 2],
  ),
  ribbonFixture(
    'circular-ribbon-past-half',
    'an end over more than half the circle',
    [{ x: [0.1, 4], y: [4.3, 6], strand: -1 }],
    { ...wholeCircle(110), alpha: 0.45 },
    { twice: 0, holes: 0, meanErr: 0.01 },
    [1, 2],
  ),
  ...OVERLAPS.map(([name, about, ribbon]) =>
    ribbonFixture(
      `circular-overlap-${name}`,
      about,
      [ribbon],
      { ...wholeCircle(60), alpha: 0.45 },
      { max: 0.12, twice: 0, holes: 0 },
      [1, 2],
    ),
  ),
  ribbonFixture(
    'circular-overlap-folded',
    'a curve that comes back beside itself, with no line on past its turn',
    [FOLDED],
    { ...wholeCircle(60), alpha: 0.45 },
    { max: 0.15, twice: 0, holes: 0 },
    [1, 2],
  ),
  ringFixture(),
]
