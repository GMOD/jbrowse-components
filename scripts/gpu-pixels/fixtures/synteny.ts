import * as fillCurve from '../../../plugins/linear-comparative-view/src/LinearSyntenyDisplay/shaders/syntenyFillCurve.generated.ts'
import * as fillStraight from '../../../plugins/linear-comparative-view/src/LinearSyntenyDisplay/shaders/syntenyFillStraight.generated.ts'
import {
  sBlend,
  sBlendDeriv,
  yCurveDeriv,
} from '../../../plugins/linear-comparative-view/src/LinearSyntenyDisplay/shaders/syntenyTypes.js.generated.ts'
import {
  KIND_BASE,
  KIND_BASE_TILE,
  KIND_CIGAR_D,
  KIND_CIGAR_I,
} from '../../../plugins/linear-comparative-view/src/LinearSyntenyRPC/syntenyKinds.ts'
import { abgr, defineFixture, paintOver, rgba } from '../fixture.ts'

import type { Budget, Shape } from '../fixture.ts'

const W = 240
const H = 96
const DISPLAY_ALPHA = 0.5
const TOMATO = [255, 99, 71] as const
const BLUE = [40, 90, 200] as const
const GREEN = [30, 150, 70] as const
const WHITE = [255, 255, 255] as const

type Span = readonly [number, number]

interface Ribbon {
  top: Span
  bottom: Span
  kind: number
  color: readonly [number, number, number]
  // the feature base it is culled on, where that is not itself
  cull?: { top: Span; bottom: Span }
}

const base: Ribbon = {
  top: [20, 150],
  bottom: [90, 220],
  kind: KIND_BASE,
  color: TOMATO,
}

const deletion = (left: number, widthPx: number, tip: number): Ribbon => ({
  top: [left, left + widthPx],
  bottom: [tip, tip],
  kind: KIND_CIGAR_D,
  color: BLUE,
})

const insertion = (tip: number, left: number, widthPx: number): Ribbon => ({
  top: [tip, tip],
  bottom: [left, left + widthPx],
  kind: KIND_CIGAR_I,
  color: GREEN,
})

const ribbons: Ribbon[] = [
  base,
  deletion(30, 1.5, 100),
  deletion(48, 4, 116),
  deletion(70, 8, 134),
  deletion(96, 16, 152),
  insertion(124, 180, 4),
  insertion(138, 196, 10),
]

// Two match tiles culled on corners that are not their own. The first has its
// own bottom edge past the band's overdraw but its feature's base inside, so
// it draws; the second sits wholly in the frame on a feature whose bottom edge
// is past the overdraw, so it does not. A pass reading the tile's own corners
// where it should read `cull` gets both wrong.
const cullTiles: Ribbon[] = [
  {
    top: [30, 60],
    bottom: [400, 430],
    kind: KIND_BASE_TILE,
    color: TOMATO,
    cull: { top: [30, 60], bottom: [100, 200] },
  },
  {
    top: [160, 200],
    bottom: [170, 210],
    kind: KIND_BASE_TILE,
    color: BLUE,
    cull: { top: [160, 200], bottom: [500, 600] },
  },
]

function curveParamAtY(yFrac: number) {
  const half = (yFrac - 0.5) / 2
  const root = Math.sqrt(half * half + 1 / 64)
  return 0.5 + Math.cbrt(half + root) + Math.cbrt(half - root)
}

const overGround = (c: readonly [number, number, number], shade: number) =>
  [0, 1, 2].map(i => c[i]! * shade + WHITE[i]! * (1 - shade)) as [
    number,
    number,
    number,
  ]

// Ribbons 6 px wide crossing most of the frame in a short band, each cut into
// three match tiles that meet edge to edge. In the middle of the band the first
// is a third of a pixel thick, and the second, inverted, crosses there.
const THIN_H = 24
const thinRibbons: Ribbon[] = [
  { top: [10, 16], bottom: [220, 226], kind: KIND_BASE, color: TOMATO },
  { top: [150, 156], bottom: [96, 90], kind: KIND_BASE, color: BLUE },
]
const thirds = (r: Ribbon): Ribbon[] =>
  [0, 1, 2].map(k => {
    const cut = ([a, b]: Span): Span => [
      a + ((b - a) * k) / 3,
      a + ((b - a) * (k + 1)) / 3,
    ]
    return {
      ...r,
      top: cut(r.top),
      bottom: cut(r.bottom),
      kind: KIND_BASE_TILE,
      cull: r,
    }
  })

// Match tiles 2 px wide with a 1.2 px deletion or insertion between each, across
// a ribbon slanted until a tile is a little over half a pixel thick.
const tileCuts = Array.from({ length: 22 }, (_, k) => ({
  top: 10 + 2 * k + 1.2 * Math.ceil(k / 2),
  bottom: 150 + 2 * k + 1.2 * Math.floor(k / 2),
}))
const tileBase = {
  top: [10, tileCuts.at(-1)!.top + 2],
  bottom: [150, tileCuts.at(-1)!.bottom + 2],
} as const
const slantedTiles: Ribbon[] = tileCuts.map(({ top, bottom }) => ({
  top: [top, top + 2],
  bottom: [bottom, bottom + 2],
  kind: KIND_BASE_TILE,
  color: TOMATO,
  cull: tileBase,
}))

// A curved ribbon at full strength, with the thin fade off: its own shape, and
// a 1 px band down its middle where it is thinner than that.
function floored(r: Ribbon): Shape {
  const run = (r.bottom[0] + r.bottom[1] - r.top[0] - r.top[1]) / 2
  return {
    color: rgba(r.color, DISPLAY_ALPHA),
    inside: (x, y) => {
      const t = curveParamAtY(y / THIN_H)
      const s = sBlend(t)
      const a = r.top[0] + (r.bottom[0] - r.top[0]) * s
      const b = r.top[1] + (r.bottom[1] - r.top[1]) * s
      const slope = (run * sBlendDeriv(t)) / (THIN_H * yCurveDeriv(t))
      const half = Math.max(Math.abs(b - a), Math.hypot(1, slope)) / 2
      return (
        y >= 0 &&
        y < THIN_H &&
        x >= (a + b) / 2 - half &&
        x < (a + b) / 2 + half
      )
    },
  }
}

function shapeOf(r: Ribbon, curve: boolean): Shape {
  return {
    color:
      r.kind === KIND_BASE || r.kind === KIND_BASE_TILE
        ? rgba(r.color, DISPLAY_ALPHA)
        : rgba(overGround(r.color, DISPLAY_ALPHA)),
    inside: (x, y) => {
      const yFrac = y / H
      const s = curve ? sBlend(curveParamAtY(yFrac)) : yFrac
      const a = r.top[0] + (r.bottom[0] - r.top[0]) * s
      const b = r.top[1] + (r.bottom[1] - r.top[1]) * s
      return (
        yFrac >= 0 && yFrac < 1 && x >= Math.min(a, b) && x < Math.max(a, b)
      )
    },
  }
}

function fixture(
  name: string,
  about: string,
  slang: string,
  mod: typeof fillCurve | typeof fillStraight,
  curve: boolean,
  {
    drawn = ribbons,
    instances = drawn,
    height = H,
    scene = drawn.map(r => shapeOf(r, curve)),
    budget = { max: 0.15, meanErr: 0.01 },
  }: {
    drawn?: Ribbon[]
    instances?: Ribbon[]
    height?: number
    scene?: Shape[]
    budget?: Budget
  } = {},
) {
  return defineFixture({
    name,
    slang: `plugins/linear-comparative-view/src/LinearSyntenyDisplay/shaders/${slang}`,
    about,
    mod,
    width: W,
    height,
    count: instances.length,
    instances: {
      bp1: instances.map(r => r.top[0]),
      bp2: instances.map(r => r.top[1]),
      bp3: instances.map(r => r.bottom[1]),
      bp4: instances.map(r => r.bottom[0]),
      color: instances.map(r => abgr(r.color)),
      featureId: instances.map(() => 1),
      kind: instances.map(r => r.kind),
      cullBp1: instances.map(r => (r.cull ?? r).top[0]),
      cullBp2: instances.map(r => (r.cull ?? r).top[1]),
      cullBp3: instances.map(r => (r.cull ?? r).bottom[1]),
      cullBp4: instances.map(r => (r.cull ?? r).bottom[0]),
    },
    uniforms: dpr => ({
      resolution: [W, height] as [number, number],
      height,
      panPx0: 0,
      bpPerPxInv0: 1,
      panPx1: 0,
      bpPerPxInv1: 1,
      overdrawPx: 100,
      alpha: DISPLAY_ALPHA,
      hoveredFeatureId: 0,
      yTop: 0,
      fadeThinAlignments: 0,
      devicePixelRatio: dpr,
      ground: [1, 1, 1] as [number, number, number],
      ink: [0, 0, 0] as [number, number, number],
      hoveredStretch: [0, 0, 0, 0] as [number, number, number, number],
    }),
    reference: paintOver(scene),
    budget,
  })
}

export default [
  fixture(
    'synteny-indels-curve',
    'a sheared bezier ribbon with deletion and insertion wedges 1.5 to 16 px wide, each narrowing to a point',
    'syntenyFillCurve.slang',
    fillCurve,
    true,
  ),
  fixture(
    'synteny-indels-straight',
    'the same ribbon and wedges with straight edges',
    'syntenyFillStraight.slang',
    fillStraight,
    false,
  ),
  fixture(
    'synteny-cull-feature-corners',
    'two match tiles culled on their feature base: one whose own bottom edge is past the overdraw draws, one wholly in frame on a feature off the band does not',
    'syntenyFillStraight.slang',
    fillStraight,
    false,
    { drawn: cullTiles.slice(0, 1), instances: cullTiles },
  ),
  fixture(
    'synteny-tiles-curve',
    'a slanted ribbon cut by 1.2 px indels into match tiles a little over half a pixel thick at the middle',
    'syntenyFillCurve.slang',
    fillCurve,
    true,
    { drawn: slantedTiles, budget: { max: 0.1, meanErr: 0.06 } },
  ),
  fixture(
    'synteny-thin-tiled-curve',
    'two 6 px ribbons cut into tiles, one slanted under a pixel thick and one inverted, with the thin fade off: each keeps a full-strength line through its middle',
    'syntenyFillCurve.slang',
    fillCurve,
    true,
    {
      instances: thinRibbons.flatMap(thirds),
      height: THIN_H,
      scene: thinRibbons.map(floored),
      budget: { max: 0.25, meanErr: 0.2 },
    },
  ),
]
