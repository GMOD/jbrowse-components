import { connectorPlacement } from '@jbrowse/render-core/marks'
import {
  CONNECTOR_BOW,
  CONNECTOR_LEADING_2,
  CONNECTOR_MINUS_1,
  CONNECTOR_MINUS_2,
  CONNECTOR_RUN_FIRST,
  CONNECTOR_RUN_LAST,
  CONNECTOR_STRAIGHT,
} from '@jbrowse/render-core/shaders/connectorMarkConsts'

import { turnedConnector } from './connectorFeed.ts'

const regions = [
  { anchorPx: 0, anchorBp: 0, signedPxPerBp: 1 },
  { anchorPx: 2000, anchorBp: 0, signedPxPerBp: -1 },
]

function curve(c: Parameters<typeof turnedConnector>[0] & { bend: number }) {
  const p = connectorPlacement(
    {
      x: Uint32Array.of(c.x),
      x2: Uint32Array.of(c.x2),
      x2Region: Uint32Array.of(c.x2Region),
      row: Uint32Array.of(c.row),
      row2: Uint32Array.of(c.row2),
      bend: Float32Array.of(c.bend),
      width: Float32Array.of(1),
      color: Uint32Array.of(0),
      bits: Uint8Array.of(c.bits),
      count: 1,
    },
    { regions, rowOffsetPx: 5, rowPitchPx: 10, arrowPx: 0 },
    c.region,
    0,
    1,
  )!
  return [
    [p.x0, p.y0],
    [p.x1, p.y1],
    [p.x2, p.y2],
    [p.x3, p.y3],
  ]
}

const strands = [0, CONNECTOR_MINUS_1].flatMap(a =>
  [0, CONNECTOR_MINUS_2].map(b => a | b),
)
const shapes = [
  0,
  CONNECTOR_LEADING_2,
  CONNECTOR_STRAIGHT,
  CONNECTOR_RUN_FIRST,
  CONNECTOR_RUN_LAST,
]

test.each(strands.flatMap(s => shapes.map(shape => s | shape)))(
  'a connector drawn from its other end is the same curve, bits %i',
  bits => {
    for (const bend of [CONNECTOR_BOW, 20]) {
      const placed = {
        region: 0,
        x: 100,
        x2Region: 1,
        x2: 300,
        row: 1,
        row2: 4,
        bend,
        bits,
      }
      expect(curve(turnedConnector(placed))).toEqual(curve(placed).reverse())
    }
  },
)
