import { recordingContext } from '@jbrowse/render-core/marks/drawAgainstHit'

import { drawMafEmptyLines } from './emptyLines.ts'

import type { EmptyLineSegment } from '../../LinearMafDisplay/components/computeVisibleEmptyLines.ts'
import type { MafColorPalette } from '../util.ts'

const palette = {
  bridgeLineColor: '#bridge',
  missingDataColor: '#pale',
} as MafColorPalette

const seg = (status: EmptyLineSegment['status']): EmptyLineSegment => ({
  x: 5,
  width: 20,
  rowTop: 10,
  h: 12,
  status,
})

test('C status draws a single center line', () => {
  const { ctx, calls } = recordingContext()
  drawMafEmptyLines(ctx, [seg('C')], palette)
  expect(calls).toEqual([{ fillStyle: '#bridge', x: 5, y: 16, w: 20, h: 1 }])
})

test('I/n status draws a double line', () => {
  const { ctx, calls } = recordingContext()
  drawMafEmptyLines(ctx, [seg('I')], palette)
  expect(calls).toHaveLength(2)
  expect(calls.every(c => c.fillStyle === '#bridge' && c.h === 1)).toBe(true)
  expect(calls[0]!.y).toBeLessThan(calls[1]!.y)
})

test.each([1, 2, 3])(
  'I status draws one line inside a %ipx row that cannot hold two',
  h => {
    const { ctx, calls } = recordingContext()
    drawMafEmptyLines(ctx, [{ ...seg('I'), h }], palette)
    expect(calls).toHaveLength(1)
    expect(calls[0]!.y).toBeGreaterThanOrEqual(10)
    expect(calls[0]!.y + calls[0]!.h).toBeLessThanOrEqual(10 + h)
  },
)

test('I status keeps both lines inside a 4px row', () => {
  const { ctx, calls } = recordingContext()
  drawMafEmptyLines(ctx, [{ ...seg('I'), h: 4 }], palette)
  expect(calls.map(c => c.y)).toEqual([11, 13])
})

test('M status fills a pale bar over the whole band', () => {
  const { ctx, calls } = recordingContext()
  drawMafEmptyLines(ctx, [seg('M')], palette)
  expect(calls).toEqual([{ fillStyle: '#pale', x: 5, y: 10, w: 20, h: 12 }])
})
