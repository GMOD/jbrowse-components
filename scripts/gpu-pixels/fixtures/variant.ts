import * as variant from '../../../plugins/variants/src/LinearVariantDisplay/components/shaders/variant.generated.ts'
import {
  drawnCellHeightPx,
  snappedCellLeftPx,
  snappedCellWidthPx,
} from '../../../plugins/variants/src/LinearVariantDisplay/components/shaders/variant.js.generated.ts'
import * as variantMatrix from '../../../plugins/variants/src/LinearVariantDisplay/matrix/shaders/variantMatrix.generated.ts'
import { abgr, defineFixture, paintOver, rgba } from '../fixture.ts'

import type { Rgba, Shape } from '../fixture.ts'

const W = 160
const H = 40
const START = 5000
const BP_PER_PX = 2.3
const bp = (px: number) => Math.round(START + px * BP_PER_PX)
const px = (b: number) => (b - START) / BP_PER_PX

const COLORS = [
  [64, 96, 200],
  [220, 120, 40],
  [180, 180, 180],
] as const

function cells(rowHeight: number, inversions: boolean) {
  const rows = Math.floor(H / rowHeight)
  const startEnd: number[] = []
  const row: number[] = []
  const shapeType: number[] = []
  const color: number[] = []
  for (let r = 0; r < rows; r++) {
    for (let v = 0; v < 9; v++) {
      const left = 4.4 + v * 17.3 + ((r * 3.7) % 5)
      const width = v % 3 === 0 ? 0.6 : 3.2 + (v % 4) * 2.9
      startEnd.push(bp(left), bp(left + width))
      row.push(r)
      shapeType.push(
        inversions && v % 2 === 1 ? variant.SHAPE_TRI_LEFT : variant.SHAPE_RECT,
      )
      color.push(abgr(COLORS[(r + v) % 3]!))
    }
  }
  return { startEnd, row, shapeType, color, count: row.length }
}

function referenceOf(c: ReturnType<typeof cells>, rowHeight: number) {
  const byDpr = new Map<number, ReturnType<typeof paintOver>>()
  return (x: number, y: number, dpr: number) => {
    let paint = byDpr.get(dpr)
    if (!paint) {
      const shapes: Shape[] = []
      for (let i = 0; i < c.count; i++) {
        const rx1 = px(c.startEnd[i * 2]!)
        const rx2 = px(c.startEnd[i * 2 + 1]!)
        const w = snappedCellWidthPx(rx1, rx2, dpr)
        const left = snappedCellLeftPx(rx1, rx2, w, dpr)
        const top = c.row[i]! * rowHeight
        const h = drawnCellHeightPx(rowHeight)
        const inversion = c.shapeType[i] !== variant.SHAPE_RECT
        shapes.push({
          color: rgba(COLORS[(c.row[i]! + Math.floor(i % 9)) % 3]!),
          inside: (sx, sy) => {
            const lx = sx - left
            const ly = sy - top
            if (lx < 0 || lx >= w || ly < 0 || ly >= h) {
              return false
            }
            return !inversion || Math.abs(ly - h / 2) <= (h / 2) * (lx / w)
          },
        })
      }
      paint = paintOver(shapes)
      byDpr.set(dpr, paint)
    }
    return paint(x, y)
  }
}

function fixture(
  name: string,
  about: string,
  rowHeight: number,
  inversions: boolean,
) {
  const c = cells(rowHeight, inversions)
  return defineFixture({
    name,
    slang:
      'plugins/variants/src/LinearVariantDisplay/components/shaders/variant.slang',
    about,
    mod: variant,
    width: W,
    height: H,
    count: c.count,
    instances: c,
    uniforms: dpr => ({
      bpRangeX: [START, 0, W * BP_PER_PX] as [number, number, number],
      canvasHeight: H,
      viewportLeft: 0,
      viewportWidth: W,
      viewportDeviceLeft: 0,
      viewportDeviceWidth: W * dpr,
      scaleX: dpr,
      rowHeight,
      scrollTop: 0,
      zero: 0,
      devicePixelRatio: dpr,
    }),
    reference: referenceOf(c, rowHeight),
  })
}

// --- matrix columns ---

const MATRIX_ROW_PX = 8
const MATRIX_ROWS = [
  () => false,
  () => true,
  (at: number) => at > 0.3 && at < 0.6,
  (_: number, column: number) => column % 13 === 0,
]
const REF = [204, 204, 204] as const
const ALT = [64, 96, 200] as const

// Ink of a `share` of a pixel's columns. Reference cells upload before alt ones,
// so a pixel holding both is the one's ink under the other's.
const shareInk = (share: number) =>
  1 - (1 - variantMatrix.DENSE_OPACITY) ** share

function matrixPixel(row: number, pixel: number, n: number, dpr: number): Rgba {
  const isAlt = (column: number) => MATRIX_ROWS[row]!(column / n, column)
  const columnPx = (W * dpr) / n
  if (columnPx >= 1) {
    return rgba(isAlt(Math.floor((pixel + 0.5) / columnPx)) ? ALT : REF)
  }
  let alt = 0
  for (let c = Math.floor(pixel / columnPx); c * columnPx < pixel + 1; c++) {
    if (isAlt(c)) {
      alt +=
        Math.min((c + 1) * columnPx, pixel + 1) - Math.max(c * columnPx, pixel)
    }
  }
  const [r, g, b, a] = rgba(ALT, shareInk(alt))
  const under = rgba(REF, shareInk(1 - alt))
  return [
    r + under[0] * (1 - a),
    g + under[1] * (1 - a),
    b + under[2] * (1 - a),
    a + under[3] * (1 - a),
  ]
}

function matrixFixture(name: string, about: string, columnsPerPx: number) {
  const n = Math.round(W * columnsPerPx)
  const cells = MATRIX_ROWS.flatMap((isAlt, row) =>
    Array.from({ length: n }, (_, column) => ({
      row,
      column,
      alt: isAlt(column / n, column),
    })),
  ).sort((a, b) => Number(a.alt) - Number(b.alt))
  const height = MATRIX_ROW_PX * MATRIX_ROWS.length
  return defineFixture({
    name,
    slang:
      'plugins/variants/src/LinearVariantDisplay/matrix/shaders/variantMatrix.slang',
    about,
    mod: variantMatrix,
    width: W,
    height,
    count: cells.length,
    instances: {
      featureIndex: cells.map(c => c.column),
      row: cells.map(c => c.row),
      color: cells.map(c => abgr(c.alt ? ALT : REF)),
    },
    uniforms: dpr => ({
      numFeatures: n,
      canvasHeight: height,
      rowHeight: MATRIX_ROW_PX,
      scrollTop: 0,
      viewportDeviceLeft: 0,
      viewportDeviceWidth: W * dpr,
    }),
    reference: (x, y, dpr) =>
      matrixPixel(Math.floor(y / MATRIX_ROW_PX), Math.floor(x * dpr), n, dpr),
    budget: { max: 0.03 },
  })
}

export default [
  fixture(
    'variant-cells',
    'a dense genotype matrix, rows 2.6 px tall at fractional y, x snapped to the device grid',
    2.6,
    false,
  ),
  fixture(
    'variant-inversions',
    'cells with the inversion glyph, whose two slants ramp, rows 7.3 px tall',
    7.3,
    true,
  ),
  matrixFixture(
    'variant-matrix-wide',
    'matrix columns wider than a px, each pixel one cell color',
    0.37,
  ),
  matrixFixture(
    'variant-matrix-crowded',
    'matrix columns from 1.2 to 2.4 a device px, shaded by the share that are alt',
    2.4,
  ),
  matrixFixture(
    'variant-matrix-packed',
    'matrix columns from 10 to 20 a device px, shaded by the share that are alt',
    20,
  ),
]
