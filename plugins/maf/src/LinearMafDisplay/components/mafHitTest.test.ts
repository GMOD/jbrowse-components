import { pxToBp as corePxToBp } from '@jbrowse/core/util/Base1DUtils'

import {
  mafPointerAt,
  pointerLocation,
  resolveMafPointerHit,
  resolveMafRowHover,
  rowSpanAtY,
} from './mafHitTest.ts'

import type { MafHover } from '../util.ts'
import type { MafHitTestModel } from './mafHitTest.ts'
import type { PxToBpResult } from '@jbrowse/core/util/Base1DUtils'

// One displayed region [1000, 2000) starting at screen x 0, at 1 bp/px. A
// reversed region counts bp down from `end`, which is the whole reason
// `gposFrac` can't just be `start + offset`.
function pxToBp(reversed: boolean) {
  return (px: number): PxToBpResult => ({
    start: 1000,
    end: 2000,
    refName: 'chr1',
    assemblyName: 'hg38',
    reversed,
    offset: px,
    index: 3,
    oob: px < 0 || px > 1000,
    coord: reversed ? 2000 - Math.floor(px) : 1000 + Math.floor(px) + 1,
    coord0: reversed ? 2000 - Math.floor(px) - 1 : 1000 + Math.floor(px),
  })
}

const CELL_HOVER: MafHover = {
  kind: 'cell',
  base: 'G',
  sampleLabel: 'mouse',
}

function makeModel(overrides?: Partial<MafHitTestModel>): MafHitTestModel {
  return {
    view: { pxToBp: pxToBp(false), bpPerPx: 1 },
    rowsTopOffset: 45,
    rowsHeight: 100,
    effectiveRowHeight: 10,
    rowProportion: 1,
    rowHoverInfo: () => CELL_HOVER,
    summaryHoverInfo: () => undefined,
    ...overrides,
  }
}

describe('mafPointerAt', () => {
  test('projects x to an orientation-aware absolute genomic coordinate', () => {
    expect(mafPointerAt(makeModel(), 25.5, 100).gposFrac).toBe(1025.5)
  })

  test('a reversed region counts down from the region end', () => {
    const model = makeModel({
      view: { pxToBp: pxToBp(true), bpPerPx: 1 },
    })
    expect(mafPointerAt(model, 25.5, 100).gposFrac).toBe(1974.5)
  })

  test('baseBp is the base painted at the pixel, which reversed is not a floor', () => {
    expect(mafPointerAt(makeModel(), 25.5, 100).baseBp).toBe(1025)
    const reversed = makeModel({
      view: { pxToBp: pxToBp(true), bpPerPx: 1 },
    })
    // mid-cell the two agree...
    expect(mafPointerAt(reversed, 25.5, 100).baseBp).toBe(1974)
    // ...and on a cell boundary they don't: bp runs leftward, so base b covers
    // offsets (b, b+1] and the floor names the base to its right. At offset 0
    // that is `end` itself, outside the region — which is what used to make the
    // leftmost pixel column of a flipped region resolve no hover at all.
    expect(mafPointerAt(reversed, 0, 100).gposFrac).toBe(2000)
    expect(mafPointerAt(reversed, 0, 100).baseBp).toBe(1999)
  })

  test('the caption names the painted base on a reversed region at an integer bpPerPx', () => {
    const view = {
      bpPerPx: 2,
      offsetPx: 0,
      width: 500,
      minimumBlockWidth: 3,
      displayedRegions: [
        {
          refName: 'chr1',
          assemblyName: 'hg38',
          start: 1000,
          end: 2000,
          reversed: true,
        },
      ],
    }
    const model = makeModel({
      view: { pxToBp: px => corePxToBp(view, px), bpPerPx: 2 },
    })
    const pointer = mafPointerAt(model, 10, 100)
    expect(pointer.baseBp).toBe(1979)
    expect(pointerLocation(pointer)).toEqual({ refName: 'chr1', coord: 1980 })
  })

  test('row index is measured from the bottom of the stacked bands', () => {
    // rowsTopOffset 45, rowHeight 10: y=45 is row 0, y=54 still row 0, y=55 is row 1
    const model = makeModel()
    expect(mafPointerAt(model, 0, 45).rowIndex).toBe(0)
    expect(mafPointerAt(model, 0, 54).rowIndex).toBe(0)
    expect(mafPointerAt(model, 0, 55).rowIndex).toBe(1)
  })

  // Sub-pixel rows are where the half-pixel matters twice over. The pixel shows
  // whichever row covers 45.5, and measuring from 45.0 named the row above it;
  // and below a pixel per row the painters floor every band to
  // MIN_DRAWN_ROW_PX, so ten rows paint pixel 45 and the reader sees the LAST
  // of them. Ten rows per pixel from 44.55 (row 0's band, floored to 1px and
  // centred, starts half a pixel above the rows area), so pixel 45 is row 9.
  test('a sub-pixel row height resolves the row the pixel was painted from', () => {
    const model = makeModel({ effectiveRowHeight: 0.1 })
    expect(mafPointerAt(model, 0, 45).rowIndex).toBe(9)
    expect(mafPointerAt(model, 0, 46).rowIndex).toBe(19)
  })

  // The regime the floor creates: at 0.6px rows every band is painted 1px tall
  // and so overlaps its neighbours, and the one on top is the higher index. The
  // slot the pixel centre falls in answers 0 and 5 for these two, both of them
  // rows the reader cannot see there.
  test('overlapping floored bands resolve to the row drawn last', () => {
    const model = makeModel({
      effectiveRowHeight: 0.6,
      rowsTopOffset: 0,
    })
    expect(mafPointerAt(model, 0, 0).rowIndex).toBe(1)
    expect(mafPointerAt(model, 0, 3).rowIndex).toBe(6)
  })

  // Above the floor the bands are inset within their slots and cannot overlap,
  // so a pixel in the gutter between two of them still belongs to the slot it
  // is in — 1.3px rows at the default 0.8 proportion draw a 1.04px band.
  test('a gutter pixel keeps the slot it is in', () => {
    const model = makeModel({
      effectiveRowHeight: 1.3,
      rowProportion: 0.8,
      rowsTopOffset: 0,
    })
    expect(mafPointerAt(model, 0, 19).rowIndex).toBe(15)
    expect(mafPointerAt(model, 0, 3).rowIndex).toBe(2)
  })

  test('inBands is set over the stacked bands and clear over the rows', () => {
    const model = makeModel()
    expect(mafPointerAt(model, 0, 44).inBands).toBe(true)
    expect(mafPointerAt(model, 0, 45).inBands).toBe(false)
  })
})

describe('resolveMafRowHover', () => {
  test('resolves a hover over the rows area', () => {
    expect(resolveMafRowHover(makeModel(), 25, 100)).toBe(CELL_HOVER)
  })

  // Guards the pointer-cursor feedback and the insertion click, which have
  // no band gate of their own
  test('reports nothing over the bands', () => {
    expect(resolveMafRowHover(makeModel(), 25, 10)).toBeUndefined()
  })

  test('reports nothing out of bounds', () => {
    expect(resolveMafRowHover(makeModel(), -5, 100)).toBeUndefined()
  })

  test('passes the region index and bp the tooltip would show', () => {
    const calls: unknown[][] = []
    const model = makeModel({
      rowHoverInfo: (...args) => {
        calls.push(args)
        return undefined
      },
    })
    resolveMafRowHover(model, 25.5, 65)
    expect(calls).toEqual([[3, { gposFrac: 1025.5, baseBp: 1025 }, 2, 1]])
  })
})

// The span runs between the rows the two ends are *over*, the same question
// mafPointerAt answers for the bp — sampleNavigationItems asks both, and they
// used to answer on different conventions.
describe('resolveMafPointerHit below a pixel per row', () => {
  const rowsAsked: number[] = []
  function hitWhereRowsDraw(drawn: ReadonlySet<number>) {
    rowsAsked.length = 0
    const model = makeModel({
      effectiveRowHeight: 0.25,
      rowHoverInfo: (_region, _bp, rowIndex) => {
        rowsAsked.push(rowIndex)
        return drawn.has(rowIndex) ? CELL_HOVER : undefined
      },
    })
    const { rowIndex, lowestRowIndex } = mafPointerAt(model, 10, 61)
    return {
      nearest: rowIndex,
      lowest: lowestRowIndex,
      hit: resolveMafPointerHit({
        model,
        mouseX: 10,
        mouseY: 61,
        resolveRowHover: true,
      }),
    }
  }

  test('several rows share the pixel', () => {
    const { nearest, lowest } = hitWhereRowsDraw(new Set())
    expect(nearest - lowest).toBe(3)
  })

  test('the top overlapping row answers when it draws there', () => {
    const probe = hitWhereRowsDraw(new Set())
    const { hit } = hitWhereRowsDraw(new Set([probe.nearest, probe.lowest]))
    expect(hit.rowIndex).toBe(probe.nearest)
    expect(rowsAsked).toEqual([probe.nearest])
  })

  test('a row with nothing at the cursor yields to the one painted under it', () => {
    const probe = hitWhereRowsDraw(new Set())
    const { hit } = hitWhereRowsDraw(new Set([probe.lowest, probe.lowest + 1]))
    expect(hit.rowIndex).toBe(probe.lowest + 1)
    expect(hit.hover).toBe(CELL_HOVER)
  })

  test('no overlapping row drawing keeps the nearest row and asks no row past the pixel', () => {
    const { hit, nearest, lowest } = hitWhereRowsDraw(new Set([0, 1000]))
    expect(hit.rowIndex).toBe(nearest)
    expect(hit.hover).toBeUndefined()
    expect(Math.min(...rowsAsked)).toBe(lowest)
  })
})

describe('rowSpanAtY', () => {
  test('covers the row under each end of the drag', () => {
    // rows are 10px from y=45, so y=74 is over row 2
    expect(rowSpanAtY(makeModel(), 45, 74)).toEqual({ startRow: 0, endRow: 3 })
  })

  test('is orientation-independent (drag upward)', () => {
    expect(rowSpanAtY(makeModel(), 74, 45)).toEqual({ startRow: 0, endRow: 3 })
  })

  test('a drag starting in the band area clamps to row 0', () => {
    expect(rowSpanAtY(makeModel(), 0, 58)).toEqual({ startRow: 0, endRow: 2 })
  })

  test('a drag inside the bands covers no row', () => {
    expect(rowSpanAtY(makeModel(), 5, 30)).toEqual({ startRow: 0, endRow: 0 })
  })

  test('a release below the display stops at the last visible row', () => {
    expect(rowSpanAtY(makeModel(), 130, 400)).toEqual({
      startRow: 8,
      endRow: 10,
    })
  })

  test('includes the row the cursor released on at an exact boundary', () => {
    // y=55 is the row 0 / row 1 seam: pixel 55 is drawn in row 1 and that is
    // what the reader is pointing at. Ceiling the same coordinate instead
    // collapsed a horizontal drag here to an empty span.
    expect(rowSpanAtY(makeModel(), 45, 55)).toEqual({ startRow: 0, endRow: 2 })
    expect(rowSpanAtY(makeModel(), 55, 55)).toEqual({ startRow: 1, endRow: 2 })
  })

  test('below a pixel per row each edge is the row the hover names there', () => {
    const model = makeModel({ effectiveRowHeight: 0.25 })
    for (const y of [50, 61, 77]) {
      const { rowIndex } = mafPointerAt(model, 0, y)
      expect(rowSpanAtY(model, y, y)).toEqual({
        startRow: rowIndex,
        endRow: rowIndex + 1,
      })
    }
  })

  // 300 rows over 20px put 15 on each pixel, and the hover names the last
  test.each([20, 48, 152.5])(
    'below a pixel per row a drag over all %ipx takes every row',
    rowsHeight => {
      const model = makeModel({
        rowsHeight,
        effectiveRowHeight: rowsHeight / 300,
      })
      const every = { startRow: 0, endRow: 300 }
      expect(rowSpanAtY(model, 45, 45 + rowsHeight)).toEqual(every)
      expect(rowSpanAtY(model, 400, 0)).toEqual(every)
    },
  )

  test('a zero-height drag still selects the row it lands on', () => {
    expect(rowSpanAtY(makeModel(), 52, 52)).toEqual({ startRow: 0, endRow: 1 })
  })
})
