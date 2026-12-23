// An indel is a wedge that narrows to nothing at one end. This integrates what
// each backend lays down for one, the fill fragment's coverage and the
// Canvas2D painter's pixels, and compares it with the wedge's true area.
import { aaRamp } from '@jbrowse/render-core/shaders/antialias'
import { createCanvas } from '@napi-rs/canvas'

import { KIND_CIGAR_D } from '../../LinearSyntenyRPC/syntenyKinds.ts'
import { drawSyntenyTrack } from '../drawSyntenyTrack.ts'
import { sBlend, thinWidthFade } from './syntenyTypes.js.generated.ts'

const HEIGHT = 100
const STEP = 0.02

const sBlendDeriv = (t: number) => 6 * t * (1 - t)
const yCurveDeriv = (t: number) => 1.5 - 3 * t + 3 * t * t

function curveParamAtY(yFrac: number) {
  const half = (yFrac - 0.5) / 2
  const root = Math.sqrt(half * half + 1 / 64)
  return 0.5 + Math.cbrt(half + root) + Math.cbrt(half - root)
}

interface Wedge {
  widthPx: number
  shearPx: number
  curve: boolean
}

function wedgeInk({ widthPx, shearPx, curve }: Wedge, taper: boolean) {
  const x1 = 100
  const x2 = 100 + widthPx
  const tip = 100 + shearPx
  let drawn = 0
  let area = 0
  for (let row = 0; row < HEIGHT; row++) {
    const yFrac = (row + 0.5) / HEIGHT
    const t = curve ? curveParamAtY(yFrac) : yFrac
    const s = curve ? sBlend(t) : t
    const slopeScale = curve
      ? sBlendDeriv(t) / (HEIGHT * yCurveDeriv(t))
      : 1 / HEIGHT
    const xL = x1 + (tip - x1) * s
    const xR = x2 + (tip - x2) * s
    const pfL = Math.hypot(1, (tip - x1) * slopeScale)
    const pfR = Math.hypot(1, (tip - x2) * slopeScale)
    const perpW = (xR - xL) / (0.5 * (pfL + pfR))
    const expand = Math.max(0.5 - 0.5 * perpW, 0)
    const fade = taper ? thinWidthFade(perpW, KIND_CIGAR_D, 0, false) : 1
    for (let x = xL - 3 * pfL; x < xR + 3 * pfR; x += STEP) {
      drawn +=
        aaRamp((x - xL) / pfL + expand, 1) *
        aaRamp((xR - x) / pfR + expand, 1) *
        fade *
        STEP
    }
    area += xR - xL
  }
  return drawn / area
}

const wedges: Wedge[] = [false, true].flatMap(curve =>
  [0.4, 1.5, 4, 16].flatMap(widthPx =>
    [0, 200].map(shearPx => ({ widthPx, shearPx, curve })),
  ),
)

test.each(wedges)('an indel wedge inks its own area: %o', wedge => {
  expect(wedgeInk(wedge, true)).toBeCloseTo(1, 1)
})

test('held at full strength, the 1px minimum band over-inks the tip', () => {
  expect(
    wedgeInk({ widthPx: 4, shearPx: 200, curve: true }, false),
  ).toBeGreaterThan(1.4)
  expect(
    wedgeInk({ widthPx: 4, shearPx: 200, curve: false }, false),
  ).toBeGreaterThan(1.25)
})

const CANVAS_WIDTH = 1000

function wedgeArgs({ widthPx, shearPx, curve }: Wedge) {
  return [
    {
      bp1: Float32Array.from([100]),
      bp2: Float32Array.from([100 + widthPx]),
      bp3: Float32Array.from([100 + shearPx]),
      bp4: Float32Array.from([100 + shearPx]),
      base0: 0,
      base1: 0,
      colors: new Uint32Array([0xff0000ff]),
      kinds: new Uint8Array([KIND_CIGAR_D]),
      instanceFeatureIdx: new Uint32Array([0]),
      instanceCount: 1,
    },
    {
      yTop: 0,
      height: HEIGHT,
      alpha: 1,
      hoveredFeatureId: 0,
      clickedFeatureId: 0,
      offsetPx0: 0,
      offsetPx1: 0,
      bpPerPx0: 1,
      bpPerPx1: 1,
      drawCurves: curve,
      fadeThinAlignments: false,
    },
    CANVAS_WIDTH,
    1000,
    '#fff',
  ] as const
}

function canvasWedgeInk(wedge: Wedge) {
  const width = CANVAS_WIDTH
  const canvas = createCanvas(width, HEIGHT)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, width, HEIGHT)
  drawSyntenyTrack(ctx, ...wedgeArgs(wedge))
  // Red over white, so green's shortfall from 255 is the painted alpha.
  const px = ctx.getImageData(0, 0, width, HEIGHT).data
  let drawn = 0
  for (let i = 1; i < px.length; i += 4) {
    drawn += (255 - px[i]!) / 255
  }
  return drawn / ((wedge.widthPx * HEIGHT) / 2)
}

// Sheared 600px over a 100px band, a 5px deletion is under a pixel thick from
// end to end and draws as a 1px line down its middle, at its mean width.
const canvasWedges: Wedge[] = [false, true].flatMap(curve =>
  [1.5, 3, 5].flatMap(widthPx =>
    [0, 300, 600].map(shearPx => ({ widthPx, shearPx, curve })),
  ),
)

test.each(canvasWedges)(
  'Canvas2D and SVG ink an indel wedge its own area: %o',
  wedge => {
    const ink = canvasWedgeInk(wedge)
    expect(ink).toBeGreaterThan(0.9)
    expect(ink).toBeLessThan(1.05)
  },
)

// Chrome's GPU raster fills a sliver under a pixel thick as a row of dots, which
// the software raster under this test does not show.
test('an indel under a pixel thick is stroked and a thicker one filled', () => {
  const painted: string[] = []
  const drawn = (widthPx: number) => {
    drawSyntenyTrack(
      {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        bezierCurveTo() {},
        fill: () => painted.push('fill'),
        stroke: () => painted.push('stroke'),
      },
      ...wedgeArgs({ widthPx, shearPx: 600, curve: false }),
    )
    return painted.pop()
  }
  expect(drawn(5)).toBe('stroke')
  expect(drawn(7)).toBe('fill')
})
