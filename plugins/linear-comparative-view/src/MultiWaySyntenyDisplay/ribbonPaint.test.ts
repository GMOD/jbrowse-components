import { SimpleFeature } from '@jbrowse/core/util'
import { cssColorToABGR, withAbgrAlpha } from '@jbrowse/core/util/colorBits'
import { UNIVERSAL_FIELD_PRESETS } from '@jbrowse/core/util/colorScale'
import {
  declaredAttributes,
  featureAttributeRanges,
} from '@jbrowse/synteny-core'

import { ribbonPaintOf } from './ribbonPaint.ts'

import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { SyntenyOpacitySnapshot } from '@jbrowse/synteny-core'

const record = new SimpleFeature({
  uniqueId: 'r1',
  refName: 'chr1',
  start: 0,
  end: 100,
})

// a record that joins pairs of either strand: an anchor run against a lane's
// forward and inverted runs
test('one record paints and filters each pair by its own strand', () => {
  const paintOf = (filter = [] as { field: string; equal: number }[]) =>
    ribbonPaintOf({
      records: [record],
      field: 'strand',
      ribbonColor: 'grey',
      attributeRanges: {},
      opacity: { value: 1 },
      filter,
    })
  const [forward, reverse] = UNIVERSAL_FIELD_PRESETS.strand.scale.range.map(c =>
    withAbgrAlpha(cssColorToABGR(c), 255),
  )
  const paint = paintOf()
  expect([paint(record, 1), paint(record, -1), paint(record, 1)]).toEqual([
    forward,
    reverse,
    forward,
  ])
  const forwardOnly = paintOf([{ field: 'strand', equal: 1 }])
  expect([forwardOnly(record, -1), forwardOnly(record, 1)]).toEqual([
    undefined,
    forward,
  ])
})

// a lane joins many sequences, so the two-way views' sequence-name fields
// name nothing a ribbon could be colored by
test.each(['query', 'target', 'reference'])(
  '%s paints the ribbon color',
  field => {
    const paint = ribbonPaintOf({
      records: [record],
      field,
      ribbonColor: 'grey',
      attributeRanges: {},
      opacity: { value: 1 },
      filter: [],
    })
    expect(paint(record, 1)).toBe(cssColorToABGR('grey'))
  },
)

test('a ribbon its fade clears offers no hover target, as in two-way synteny', () => {
  const at = (identity: number) =>
    new SimpleFeature({ ...record.toJSON(), uniqueId: `${identity}`, identity })
  const [low, high] = [at(0.4), at(0.6)]
  const paint = ribbonPaintOf({
    records: [low, high],
    field: undefined,
    ribbonColor: 'grey',
    attributeRanges: { identity: { min: 0.4, max: 0.6 } },
    opacity: {
      field: 'identity',
      scale: { type: 'threshold', domain: ['0.5'], range: ['0', '0.5'] },
    },
    filter: [],
  })
  expect(paint(low, 1)).toBeUndefined()
  expect(paint(high, 1)).toBe(withAbgrAlpha(cssColorToABGR('grey'), 128))
})

test("a text column's missing value paints in the color scale.invalid names", () => {
  const paintOf = (paint = {}) =>
    ribbonPaintOf({
      records: [record],
      field: 'group',
      ribbonColor: 'grey',
      attributeRanges: { group: { labels: ['B1'], colors: {}, missing: true } },
      opacity: { value: 1 },
      filter: [],
      paint,
    })
  expect(paintOf()(record, 1)).toBe(cssColorToABGR('grey'))
  expect(paintOf({ invalid: 'gold' })(record, 1)).toBe(cssColorToABGR('gold'))
})

test('a source attribute named length colors and fades a ribbon, and a length filter reads its bp', () => {
  const [short, long] = [0, 10].map(
    length =>
      new SimpleFeature({ ...record.toJSON(), uniqueId: `${length}`, length }),
  )
  const paintOf = (channels: {
    field?: string
    opacity?: SyntenyOpacitySnapshot
    filter?: FieldPredicate[]
  }) => {
    const paint = ribbonPaintOf({
      records: [short!, long!],
      field: undefined,
      ribbonColor: 'grey',
      attributeRanges: { length: { min: 0, max: 10 } },
      opacity: { value: 1 },
      filter: [],
      ...channels,
    })
    return [paint(short!, 1), paint(long!, 1)]
  }
  const [low, high] = paintOf({ field: 'length' })
  expect(low).not.toBe(high)
  expect(
    paintOf({
      opacity: { field: 'length', scale: { range: ['0.2', '0.8'] } },
    }),
  ).toEqual(
    [0.2, 0.8].map(a =>
      withAbgrAlpha(cssColorToABGR('grey'), Math.round(255 * a)),
    ),
  )
  expect(
    paintOf({ field: 'length', filter: [{ field: 'length', gte: 100 }] }),
  ).toEqual([low, high])
})

test('a length filter reads the whole record, not the piece a zoomed-in fetch cut from it', () => {
  const piece = new SimpleFeature({ ...record.toJSON(), recordBp: 2_000_000 })
  const paint = ribbonPaintOf({
    records: [piece],
    field: undefined,
    ribbonColor: 'grey',
    attributeRanges: {},
    opacity: { value: 1 },
    filter: [{ field: 'length', gte: 10_000 }],
  })
  expect(paint(piece, 1)).toBeDefined()
  expect(paint(record, 1)).toBeUndefined()
})

describe('an MCScan .anchors pair, as its adapter emits it', () => {
  const pair = (id: string, block: string, blockSpan: number) =>
    new SimpleFeature({
      uniqueId: id,
      refName: 'chr1',
      start: 0,
      end: 100,
      block,
      blockSpan,
    })
  const grey = cssColorToABGR('grey')
  const paintOf = (records: SimpleFeature[], filter: FieldPredicate[] = []) =>
    ribbonPaintOf({
      records,
      field: 'block',
      ribbonColor: 'grey',
      attributeRanges: featureAttributeRanges(
        records,
        declaredAttributes({ type: 'MCScanAnchorsAdapter' }),
      ),
      opacity: { value: 1 },
      filter,
    })

  test('paints a color per block and filters by blockSpan, no scale written', () => {
    const records = [
      pair('p1', 'block0', 45),
      pair('p2', 'block0', 45),
      pair('p3', 'block1', 12),
    ]
    const paint = paintOf(records)
    const [first, second, third] = records.map(r => paint(r, 1))
    expect(second).toBe(first)
    expect(third).not.toBe(first)
    expect([first, third]).not.toContain(grey)
    const wide = paintOf(records, [{ field: 'blockSpan', gte: 30 }])
    expect(records.map(r => wide(r, 1))).toEqual([first, first, undefined])
  })
})
