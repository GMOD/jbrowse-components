import { backingScale } from '@jbrowse/render-core/canvas2dUtils'
import { makeAbgrFill } from '@jbrowse/render-core/marks/colorFill'
import {
  snappedRowBottomPx,
  snappedRowTopPx,
} from '@jbrowse/render-core/shaders/rowSnap'
import { slangPass } from '@jbrowse/render-core/slangPass'

import { f2 } from '../../shared/constants.ts'
import { fadeAbgr } from '../densityFade.ts'
import * as shader from './shaders/variantMatrix.generated.ts'
import {
  denseColumnInk,
  drawnCellHeightPx,
} from './shaders/variantMatrix.js.generated.ts'

import type { InkRect, MarkFrame, MarkShape } from '@jbrowse/render-core/marks'

/**
 * The `matrixCell` shape's channels: a rect on column `featureIndex` of
 * `numFeatures` equal columns across the canvas, on `row`, in `color`.
 */
export interface MatrixCellChannels {
  featureIndex: Uint32Array
  row: Uint32Array
  color: Uint32Array
  count: number
}

interface MatrixCellParams {
  /** How many columns the canvas width is divided into; the payload's. */
  numFeatures: number
  /** CSS px per row; the painted height floors at 1 (`drawnCellHeightPx`). */
  rowHeight: number
  /** Rows-area scroll offset in CSS px. */
  scrollTop: number
  /** The grid rows snap to; the canvas's `backingScale` when unset. */
  snapScale?: number
  /** Device px per CSS px across; the canvas's `backingScale` when unset. */
  columnScale?: number
}

/**
 * A matrix cell addressed by column index rather than bp: the x axis is
 * `numFeatures` equal columns over the canvas, so the block the backend hands
 * in carries only the clip. This display's own shape, beside the shader whose
 * generated `drawnCellHeightPx` its hit test reads.
 */
export const matrixCellMark: MarkShape<MatrixCellChannels, MatrixCellParams> = {
  id: 'matrixCell',
  pass: {
    ...slangPass({ id: 'matrixCell', mod: shader }),
    pack: c => shader.packInstances(c, c.count),
  },

  writeUniforms(scratch, clip, _block, frame, params) {
    shader.writeUniforms(scratch, {
      numFeatures: params.numFeatures,
      canvasHeight: frame.canvasHeight,
      rowHeight: params.rowHeight,
      scrollTop: params.scrollTop,
      viewportDeviceLeft: clip.pxX,
      viewportDeviceWidth: clip.pxW,
    })
  },

  paintBlock(ctx, channels, _block, frame, params) {
    const { featureIndex, color, count } = channels
    // The two axes take different rules. Columns a device px or wider paint at
    // float coordinates with a small overdraw (f2) that closes their seams, and
    // narrower ones paint each device px they touch at the shader's own ink, so
    // a row's pixel holding many columns shades by the share that are alt.
    //
    // Y is the opposite, because rows carry the genotype and columns do not:
    // each row paints a band snapped to the device grid, floor included, so a
    // sub-pixel variant keeps a whole pixel over the reference cells it shares
    // that pixel with, and rows tile without a seam. The GPU draws fractional
    // rows instead and lets its four samples blend them.
    const setFill = makeAbgrFill(ctx)
    const grid = cellGrid(frame, params)
    for (let i = 0; i < count; i++) {
      const r = cellRect(channels, frame, params, grid, i)
      if (r && grid.dense) {
        const x1 = featureIndex[i]! * grid.columnDevicePx
        const x2 = (featureIndex[i]! + 1) * grid.columnDevicePx
        for (let pixel = Math.floor(x1); pixel < x2; pixel++) {
          setFill(fadeAbgr(color[i]!, denseColumnInk(x1, x2, pixel)))
          ctx.fillRect(pixel / grid.dprX, r.top, 1 / grid.dprX, r.height)
        }
      } else if (r) {
        setFill(color[i]!)
        ctx.fillRect(r.left, r.top, r.width, r.height)
      }
    }
  },

  ink(channels, _block, frame, params, i) {
    return cellRect(channels, frame, params, cellGrid(frame, params), i)
  },
}

interface CellGrid {
  dprX: number
  dprY: number
  columnDevicePx: number
  /** Whether columns outnumber device px, the shader's own test. */
  dense: boolean
}

function cellGrid(
  { canvasWidth, canvasHeight }: MarkFrame,
  { numFeatures, snapScale, columnScale }: MatrixCellParams,
): CellGrid {
  const dprX = columnScale ?? backingScale(canvasWidth)
  const deviceWidth = Math.round(canvasWidth * dprX)
  return {
    dprX,
    dprY: snapScale ?? backingScale(canvasHeight),
    columnDevicePx: deviceWidth / numFeatures,
    dense: numFeatures > deviceWidth,
  }
}

function cellRect(
  channels: MatrixCellChannels,
  frame: MarkFrame,
  params: MatrixCellParams,
  { dprX, dprY, columnDevicePx, dense }: CellGrid,
  i: number,
): InkRect | undefined {
  const { featureIndex, row } = channels
  const { canvasWidth, canvasHeight } = frame
  const { numFeatures, rowHeight, scrollTop } = params
  if (numFeatures === 0) {
    return undefined
  }
  const top = snappedRowTopPx(row[i]!, rowHeight, scrollTop, dprY)
  const bottom = snappedRowBottomPx(
    row[i]!,
    rowHeight,
    drawnCellHeightPx(rowHeight),
    scrollTop,
    dprY,
  )
  if (bottom < 0 || top > canvasHeight) {
    return undefined
  }
  const column = featureIndex[i]!
  const height = bottom - top
  if (dense) {
    const left = Math.floor(column * columnDevicePx) / dprX
    const right = Math.ceil((column + 1) * columnDevicePx) / dprX
    return { left, top, width: right - left, height }
  }
  const cellWidth = canvasWidth / numFeatures
  return {
    left: column * cellWidth - f2,
    top,
    width: cellWidth + f2,
    height,
  }
}
