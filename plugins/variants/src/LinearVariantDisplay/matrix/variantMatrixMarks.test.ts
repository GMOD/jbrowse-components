import { clipBlock } from '@jbrowse/render-core/blockClipUtils'
import { MockHal } from '@jbrowse/render-core/hal'
import { defineMark, paintMarkBlocks } from '@jbrowse/render-core/marks'
import {
  fillRectOps,
  recordingContext,
  sweepMarkAgainstHit,
} from '@jbrowse/render-core/marks/drawAgainstHit'

import { featureInfoOf } from '../../shared/cellData.fixture.ts'
import { matrixCellMark } from './matrixCellMark.ts'
import { DENSE_OPACITY } from './shaders/variantMatrix.consts.generated.ts'
import * as shader from './shaders/variantMatrix.iface.generated.ts'
import { denseInk } from './shaders/variantMatrix.js.generated.ts'
import { VARIANT_MATRIX_MARKS } from './variantMatrixMarks.ts'

import type { VariantRenderState } from '../components/variantRenderingBackendTypes.ts'
import type { MatrixCellChannels } from './matrixCellMark.ts'
import type {
  VariantMatrixRenderBlock,
  VariantMatrixUploadData,
} from './variantMatrixRenderingBackendTypes.ts'

Object.defineProperty(globalThis, 'devicePixelRatio', {
  value: 1,
  writable: true,
  configurable: true,
})

const MARK = VARIANT_MATRIX_MARKS[0]!

const STATE: VariantRenderState = {
  canvasWidth: 400,
  canvasHeight: 300,
  rowHeight: 10,
  scrollTop: 0,
}

function columns(n: number) {
  return Array.from({ length: n }, (_, i) => featureInfoOf(`v${i}`))
}

function makeData(
  overrides?: Partial<VariantMatrixUploadData>,
): VariantMatrixUploadData {
  return {
    cellFeatureIndices: new Uint32Array([0]),
    cellRowIndices: new Uint32Array([0]),
    cellColors: new Uint32Array([0xff0000ff]),
    numCells: 1,
    featureInfo: columns(4),
    ...overrides,
  }
}

// The whole canvas, as the display's `matrixBlocks` builds it: the block
// carries the clip, and the payload's column count carries the pitch.
function block(
  data: VariantMatrixUploadData,
  state: VariantRenderState,
): VariantMatrixRenderBlock {
  return {
    displayedRegionIndex: 0,
    start: 0,
    end: data.featureInfo.length,
    screenStartPx: 0,
    screenEndPx: state.canvasWidth,
    reversed: false,
  }
}

function paint(data: VariantMatrixUploadData, state = STATE) {
  const { ctx, ops } = recordingContext()
  paintMarkBlocks(
    ctx,
    VARIANT_MATRIX_MARKS,
    new Map([[0, data]]),
    [block(data, state)],
    state,
  )
  const fills = ops.filter(o => o.op === 'fillRect')
  return {
    fillRectCalls: fills.map(o => o.args),
    fillStyle: fills[0]?.fillStyle,
  }
}

test('the declaration feeds indices/rows/colors to featureIndex/row/color', () => {
  const buf = MARK.pass.pack(
    makeData({
      cellFeatureIndices: new Uint32Array([2, 3]),
      cellRowIndices: new Uint32Array([0, 7]),
      cellColors: new Uint32Array([0xff0000ff, 0x8000ff00]),
      numCells: 2,
    }),
  )
  const u32 = new Uint32Array(buf as ArrayBuffer)
  const stride = shader.INSTANCE_STRIDE_WORDS
  expect(buf.byteLength).toBe(2 * shader.INSTANCE_STRIDE_BYTES)

  expect(u32[shader.INSTANCE_OFFSET_U32.featureIndex]).toBe(2)
  expect(u32[shader.INSTANCE_OFFSET_U32.row]).toBe(0)
  expect(u32[shader.INSTANCE_OFFSET_U32.color]).toBe(0xff0000ff)
  expect(u32[stride + shader.INSTANCE_OFFSET_U32.featureIndex]).toBe(3)
  expect(u32[stride + shader.INSTANCE_OFFSET_U32.row]).toBe(7)
  expect(u32[stride + shader.INSTANCE_OFFSET_U32.color]).toBe(0x8000ff00)
})

// `numFeatures` is the payload's, not the frame's: the one uniform `params`
// reads off the region rather than the render state.
test('the uniforms carry the payload column count beside the frame', () => {
  const data = makeData({ featureInfo: columns(4) })
  const state = { ...STATE, scrollTop: 50 }
  const hal = new MockHal([MARK.pass])
  const scratch = new ArrayBuffer(MARK.pass.uniformByteSize)
  const b = block(data, state)
  const clip = clipBlock(b, state.canvasWidth, state.canvasHeight, {
    x: 1,
    y: 1,
  })!
  MARK.drawRegion(hal, scratch, b, clip, data, state, b.displayedRegionIndex)
  const f32 = hal.getLastUniformsF32()!
  expect(f32[shader.UNIFORM_OFFSET_F32.numFeatures]).toBe(4)
  expect(f32[shader.UNIFORM_OFFSET_F32.viewportDeviceWidth]).toBe(400)
  expect(f32[shader.UNIFORM_OFFSET_F32.canvasHeight]).toBe(300)
  expect(f32[shader.UNIFORM_OFFSET_F32.rowHeight]).toBe(10)
  expect(f32[shader.UNIFORM_OFFSET_F32.scrollTop]).toBe(50)
})

describe('painter', () => {
  test('paints a rect per cell', () => {
    const { fillRectCalls } = paint(
      makeData({
        cellFeatureIndices: new Uint32Array([0, 1]),
        cellRowIndices: new Uint32Array([0, 1]),
        cellColors: new Uint32Array([0xff0000ff, 0xff00ff00]),
        numCells: 2,
      }),
    )
    expect(fillRectCalls).toHaveLength(2)
  })

  // featureIndex 2 of 4 across width 400 => cellWidth 100, x = 200; the 0.3px
  // overdraw (f2) shifts each x edge so sub-pixel columns antialias and blend.
  // The row needs none: it sits on whole pixels.
  test('places a cell at its column, x with the seam overdraw', () => {
    const { fillRectCalls } = paint(
      makeData({
        cellFeatureIndices: new Uint32Array([2]),
        cellRowIndices: new Uint32Array([3]),
        cellColors: new Uint32Array([0xff204080]),
      }),
      { ...STATE, canvasHeight: 600, rowHeight: 20 },
    )
    const [x, y, w, h] = fillRectCalls[0]!
    expect(x).toBeCloseTo(199.7)
    expect(y).toBe(60)
    expect(w).toBeCloseTo(100.3)
    expect(h).toBe(20)
  })

  // A sub-pixel row takes the shader's 1px floor, so a variant row survives
  // among reference rows.
  test('a sub-pixel row paints the floored band', () => {
    const { fillRectCalls } = paint(makeData(), { ...STATE, rowHeight: 0.1 })
    const [, y, , h] = fillRectCalls[0]!
    expect(y).toBe(0)
    expect(h).toBe(1)
  })

  test('culls rows scrolled above the canvas', () => {
    const { fillRectCalls } = paint(makeData(), { ...STATE, scrollTop: 100 })
    expect(fillRectCalls).toHaveLength(0)
  })

  test('culls rows below the canvas', () => {
    const { fillRectCalls } = paint(
      makeData({ cellRowIndices: new Uint32Array([50]) }),
    )
    expect(fillRectCalls).toHaveLength(0)
  })

  test('paints nothing when numFeatures is 0', () => {
    const { fillRectCalls } = paint(makeData({ featureInfo: [] }))
    expect(fillRectCalls).toHaveLength(0)
  })

  test('sets the fill from the packed color', () => {
    const { fillStyle } = paint(
      makeData({ cellColors: new Uint32Array([0x7f204080]) }),
    )
    expect(fillStyle).toBe(`rgba(128,64,32,${127 / 255})`)
  })
})

// One row of `n` columns, those `isAlt` picks painted alone, composited as a
// canvas `cssWidth` px across does: each rect's alpha by its cover of the
// pixel, source over.
describe('more columns than pixels', () => {
  const width = 200
  afterEach(() => {
    window.devicePixelRatio = 1
  })
  function inkByPixel(
    n: number,
    isAlt: (column: number) => boolean,
    cssWidth = width,
  ) {
    const alts = Array.from({ length: n }, (_, i) => i).filter(isAlt)
    const { ctx, ops } = recordingContext()
    const data = makeData({
      cellFeatureIndices: Uint32Array.from(alts),
      cellRowIndices: new Uint32Array(alts.length),
      cellColors: new Uint32Array(alts.length).fill(0xffc86040),
      numCells: alts.length,
      featureInfo: columns(n),
    })
    const state = { ...STATE, canvasWidth: cssWidth }
    paintMarkBlocks(
      ctx,
      VARIANT_MATRIX_MARKS,
      new Map([[0, data]]),
      [block(data, state)],
      state,
    )
    const ink = new Float64Array(Math.round(cssWidth * devicePixelRatio))
    for (const { x, w, fillStyle } of fillRectOps(ops)) {
      const alpha = Number(/,([\d.]+)\)$/.exec(String(fillStyle))![1])
      const x1 = x * devicePixelRatio
      const x2 = (x + w) * devicePixelRatio
      const from = Math.max(0, Math.floor(x1))
      for (let p = from; p < Math.min(ink.length, x2); p++) {
        const cover = Math.min(x2, p + 1) - Math.max(x1, p)
        ink[p] = 1 - (1 - ink[p]!) * (1 - alpha * cover)
      }
    }
    return [...ink]
  }

  test.each([201, 272, 345, 500, 1000, 4000])(
    '%i columns all alt shade every pixel alike',
    n => {
      const ink = inkByPixel(n, () => true)
      expect(Math.min(...ink)).toBeGreaterThan(DENSE_OPACITY - 0.02)
      expect(Math.max(...ink)).toBeLessThan(DENSE_OPACITY + 0.02)
    },
  )

  test('a pixel shades by the share of its columns that are alt', () => {
    const ink = inkByPixel(4000, i => i % 10 === 0)
    for (const v of ink) {
      expect(v).toBeCloseTo(denseInk(0.1), 1)
    }
  })

  // 1002 CSS px at 125% is 1252.5 device px, which the store rounds to 1253
  test('the last pixel of a store rounded up shades like the rest', () => {
    window.devicePixelRatio = 1.25
    const ink = inkByPixel(2506, () => true, 1002)
    expect(ink).toHaveLength(1253)
    expect(ink.at(-1)).toBeCloseTo(DENSE_OPACITY, 1)
  })

  test('as many columns as pixels each fill one whole', () => {
    expect(Math.min(...inkByPixel(width, () => true))).toBe(1)
  })
})

// Four cells over three columns, two of them stacked on one column, walked at
// a 10px row and again at the 1px floor, where the sub-pixel rows share a
// drawn pixel and the last-painted one has to answer. The matrix has no hit
// test of its own — the tooltip walks rows by genotype — so the hit here is
// the one `defineMark` derives from the ink, and the sweep holds that ink to
// what the painter recorded, seam overdraw included.
describe('draw against hit', () => {
  const cells: MatrixCellChannels = {
    featureIndex: Uint32Array.of(0, 2, 2, 1),
    row: Uint32Array.of(0, 0, 1, 3),
    color: Uint32Array.of(0xff0000ff, 0xff00ff00, 0xffff0000, 0xff0000ff),
    count: 4,
  }
  const frame = { canvasWidth: 300, canvasHeight: 200 }
  const wholeCanvas = (): VariantMatrixRenderBlock => ({
    displayedRegionIndex: 0,
    start: 0,
    end: 3,
    screenStartPx: 0,
    screenEndPx: frame.canvasWidth,
    reversed: false,
  })
  const mark = (rowHeight: number, scrollTop = 0) =>
    defineMark({
      shape: matrixCellMark,
      channels: (c: MatrixCellChannels) => c,
      params: () => ({ numFeatures: 3, rowHeight, scrollTop }),
    })

  for (const rowHeight of [10, 0.1]) {
    for (const maxDistSq of [Number.MIN_VALUE, Infinity]) {
      test(`rowHeight ${rowHeight}, bound ${maxDistSq}`, () => {
        expect(
          sweepMarkAgainstHit(mark(rowHeight), cells, wholeCanvas(), frame, {
            maxDistSq,
          }),
        ).toEqual([])
      })
    }
  }

  test('a column narrower than a px answers the px it inks', () => {
    const crowded: MatrixCellChannels = {
      featureIndex: Uint32Array.of(0, 3, 7, 8),
      row: Uint32Array.of(0, 0, 1, 1),
      color: Uint32Array.of(0xff0000ff, 0xff00ff00, 0xffff0000, 0xff0000ff),
      count: 4,
    }
    const narrow = { canvasWidth: 7, canvasHeight: 30 }
    expect(
      sweepMarkAgainstHit(
        defineMark({
          shape: matrixCellMark,
          channels: (c: MatrixCellChannels) => c,
          params: () => ({ numFeatures: 10, rowHeight: 10, scrollTop: 0 }),
        }),
        crowded,
        { ...wholeCanvas(), end: 10, screenEndPx: 7 },
        narrow,
        { sliceOne: sliceCell },
      ),
    ).toEqual([])
  })

  // Scrolled so row 0 is above the canvas: `paintBlock` skips its two cells,
  // which positional attribution would read as the survivors, so the sweep
  // paints one instance at a time.
  const sliceCell = (c: MatrixCellChannels, i: number) => ({
    featureIndex: c.featureIndex.subarray(i, i + 1),
    row: c.row.subarray(i, i + 1),
    color: c.color.subarray(i, i + 1),
    count: 1,
  })

  test('a row scrolled off the canvas is painted by nobody and answers nobody', () => {
    expect(
      sweepMarkAgainstHit(
        mark(10, 15),
        cells,
        wholeCanvas(),
        { canvasWidth: 300, canvasHeight: 12 },
        { sliceOne: sliceCell },
      ),
    ).toEqual([])
  })
})

// The fragment shader tests framebuffer pixel centres against column edges, so
// the backing width has to be the store the HAL actually got. A canvas clamped
// at MAX_CANVAS_DIM_PX, or a WebGL drawing buffer the browser shrank, departs
// from `canvasWidth * devicePixelRatio`, and columns then miss their pixels.
test('the backing width is the scale the HAL reported, not the dpr', () => {
  const data = makeData()
  const hal = new MockHal([MARK.pass])
  const scratch = new ArrayBuffer(MARK.pass.uniformByteSize)
  const b = block(data, STATE)
  const clip = clipBlock(b, STATE.canvasWidth, STATE.canvasHeight, {
    x: 1.5,
    y: 2,
  })!
  MARK.drawRegion(hal, scratch, b, clip, data, STATE, b.displayedRegionIndex)
  expect(
    hal.getLastUniformsF32()![shader.UNIFORM_OFFSET_F32.viewportDeviceWidth],
  ).toBe(600)
})

// At a fractional dpr the store rounds (1266 x 1.25 = 1582.5 → 1583), and a
// width rebuilt from the dpr misses the last column's pixel centre.
test('the backing width is the store the viewport spans at a fractional dpr', () => {
  const data = makeData()
  const hal = new MockHal([MARK.pass])
  const scratch = new ArrayBuffer(MARK.pass.uniformByteSize)
  const state = { ...STATE, canvasWidth: 1266 }
  const b = block(data, state)
  const clip = clipBlock(b, state.canvasWidth, state.canvasHeight, {
    x: 1.25,
    y: 1.25,
  })!
  MARK.drawRegion(hal, scratch, b, clip, data, state, b.displayedRegionIndex)
  expect(
    hal.getLastUniformsF32()![shader.UNIFORM_OFFSET_F32.viewportDeviceWidth],
  ).toBe(1583)
})

// The fragment reads its pixel off the framebuffer and the columns off the
// viewport, so a viewport not at the canvas's left edge has to say where it
// starts.
test('the uniforms carry where the viewport starts in device px', () => {
  const data = makeData()
  const hal = new MockHal([MARK.pass])
  const scratch = new ArrayBuffer(MARK.pass.uniformByteSize)
  const b = { ...block(data, STATE), screenStartPx: 100 }
  const clip = clipBlock(b, STATE.canvasWidth, STATE.canvasHeight, {
    x: 1.5,
    y: 1.5,
  })!
  MARK.drawRegion(hal, scratch, b, clip, data, STATE, b.displayedRegionIndex)
  const f32 = hal.getLastUniformsF32()!
  expect(f32[shader.UNIFORM_OFFSET_F32.viewportDeviceLeft]).toBe(150)
  expect(f32[shader.UNIFORM_OFFSET_F32.viewportDeviceWidth]).toBe(450)
})
