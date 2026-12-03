import * as fillCurve from '../../../plugins/linear-comparative-view/src/LinearSyntenyDisplay/shaders/syntenyFillCurve.generated.ts'
import * as fillStraight from '../../../plugins/linear-comparative-view/src/LinearSyntenyDisplay/shaders/syntenyFillStraight.generated.ts'
import { sBlend } from '../../../plugins/linear-comparative-view/src/LinearSyntenyDisplay/shaders/syntenyTypes.js.generated.ts'
import {
  KIND_BASE,
  KIND_BASE_TILE,
  KIND_CIGAR_D,
  KIND_CIGAR_I,
} from '../../../plugins/linear-comparative-view/src/LinearSyntenyRPC/syntenyKinds.ts'
import { abgr, defineFixture, paintOver, rgba } from '../fixture.ts'

import type { Shape } from '../fixture.ts'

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
  drawn: Ribbon[] = ribbons,
  instances: Ribbon[] = drawn,
) {
  return defineFixture({
    name,
    slang: `plugins/linear-comparative-view/src/LinearSyntenyDisplay/shaders/${slang}`,
    about,
    mod,
    width: W,
    height: H,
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
      resolution: [W, H] as [number, number],
      height: H,
      panPx0: 0,
      bpPerPxInv0: 1,
      panPx1: 0,
      bpPerPxInv1: 1,
      overdrawPx: 100,
      alpha: DISPLAY_ALPHA,
      hoveredFeatureId: 0,
      clickedFeatureId: 0,
      yTop: 0,
      fadeThinAlignments: 0,
      devicePixelRatio: dpr,
      ground: [1, 1, 1] as [number, number, number],
      ink: [0, 0, 0] as [number, number, number],
      hoveredStretch: [0, 0, 0, 0] as [number, number, number, number],
    }),
    reference: paintOver(drawn.map(r => shapeOf(r, curve))),
    budget: { max: 0.4, meanErr: 0.012 },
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
    cullTiles.slice(0, 1),
    cullTiles,
  ),
]
