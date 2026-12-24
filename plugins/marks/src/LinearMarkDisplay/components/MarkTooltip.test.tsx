import { categoricalField } from '@jbrowse/core/util/categoricalField'
import { SHAPE_CODES } from '@jbrowse/core/util/shapeNames'
import { buildRowTable } from '@jbrowse/render-core/marks'
import { render, screen } from '@testing-library/react'

import { rowsLayout } from '../facet.ts'
import MarkTooltip from './MarkTooltip.tsx'

import type { FacetLayout } from '../facet.ts'
import type { MarkHitInfo } from '../findMarkHit.ts'
import type { MarkTooltipModel } from './MarkTooltip.tsx'

const at = { x: 10, y: 10, clientX: 10, clientY: 10 }

const NO_FACET: FacetLayout = {
  field: '',
  sections: [],
  rowCount: 0,
  bandOf: new Map(),
  rows: false,
}

const HIT: MarkHitInfo = {
  markIndex: 0,
  regionIndex: 0,
  instance: 0,
  featureIndex: 0,
  refName: 'ctgA',
  start: 100,
  end: 150,
  bp: 100,
  y: undefined,
  color: undefined,
  colorValue: undefined,
  glyph: undefined,
  row: undefined,
  screenX: 0,
  screenY: 0,
}

async function tooltip(model: Partial<MarkTooltipModel>) {
  render(
    <MarkTooltip
      model={{
        hoveredFeature: HIT,
        showTooltip: true,
        encodings: [{}],
        legendSections: [],
        facetLayout: NO_FACET,
        drawnRows: [],
        rowTable: undefined,
        ...model,
      }}
      mouseState={at}
    />,
  )
  return await screen.findByRole('tooltip')
}

test('a count prints whole, however many digits it has', async () => {
  const box = await tooltip({
    hoveredFeature: { ...HIT, y: 1_234_567 },
    encodings: [{ y: 'count' }],
  })
  expect(box.textContent).toContain('count: 1234567')
})

test('a point reads its shape scale, naming the category the plot drew', async () => {
  const box = await tooltip({
    hoveredFeature: { ...HIT, y: 7, glyph: SHAPE_CODES['triangle-down'] },
    encodings: [{ y: 'score', shape: { field: 'svtype', scale: 'ordinal' } }],
    legendSections: [
      {
        markIndexes: [0],
        channel: 'shape',
        key: {},
        scale: {
          kind: 'shape',
          field: 'svtype',
          domain: [],
          entries: [
            { value: 'DEL', shape: 'triangle-down' },
            { value: 'DUP', shape: 'diamond' },
          ],
        },
        title: 'svtype',
      },
    ],
  })
  expect(box.textContent).toContain('score: 7')
  expect(box.textContent).toContain('svtype: DEL')
  expect(box.textContent).not.toContain('point')
})

test('a span stacked by a transform names the band it stands in', async () => {
  const box = await tooltip({
    hoveredFeature: { ...HIT, color: 0xff123456, row: 2 },
    encodings: [{ row: 'row', color: 'red' }],
  })
  expect(box.textContent).toContain('row: 2')
})

// A mark standing in the facet's or the display's pileup names no row field,
// and its hover still says which section it is in; outside a facet a bare row
// number says nothing.
test('a mark in an implicit pileup names its section', async () => {
  const box = await tooltip({
    hoveredFeature: { ...HIT, color: 0xff123456, row: 3 },
    encodings: [{ color: 'red' }],
    facetLayout: {
      field: 'svtype',
      sections: [
        { key: 'DEL', label: 'svtype: DEL', firstRow: 0, rowCount: 2 },
        { key: 'DUP', label: 'svtype: DUP', firstRow: 2, rowCount: 3 },
      ],
      rowCount: 5,
      bandOf: new Map(),
      rows: false,
    },
  })
  expect(box.textContent).toContain('svtype: DUP')
})

test('a mark in an implicit pileup outside a facet shows no bare row number', async () => {
  const box = await tooltip({
    hoveredFeature: { ...HIT, color: 0xff123456, row: 3 },
    encodings: [{ color: 'red' }],
  })
  expect(box.textContent).not.toContain('row')
})

test('under a facet the band reads as the section chip rather than an index', async () => {
  const box = await tooltip({
    hoveredFeature: { ...HIT, color: 0xff123456, row: 3 },
    encodings: [{ row: 'row', color: 'red' }],
    facetLayout: {
      field: 'svtype',
      sections: [
        { key: 'DEL', label: 'svtype: DEL', firstRow: 0, rowCount: 2 },
        { key: 'DUP', label: 'svtype: DUP', firstRow: 2, rowCount: 3 },
      ],
      rowCount: 5,
      bandOf: new Map(),
      rows: false,
    },
  })
  expect(box.textContent).toContain('svtype: DUP')
  expect(box.textContent).not.toContain('row: 3')
})

test('a constant color is a swatch with no field beside it', async () => {
  const box = await tooltip({
    hoveredFeature: { ...HIT, y: 5, color: 0xff0000ff },
    encodings: [{ y: 'score', color: 'red' }],
  })
  expect(box.querySelector('rect')?.getAttribute('fill')).toBe(
    'rgba(255,0,0,1)',
  )
  expect(box.textContent).toContain('score: 5')
  expect(box.textContent).not.toContain('color')
})

test('a jexl channel prints its value under the label jexl', async () => {
  const box = await tooltip({
    hoveredFeature: { ...HIT, y: 14 },
    encodings: [{ y: "jexl:get(feature,'score') * 2" }],
  })
  expect(box.textContent).toContain('jexl: 14')
  expect(box.textContent).not.toContain('get(feature')
})

test("under rows the band reads as the row's label, the reader's where one is written", async () => {
  const drawnRows = [{ name: 'mom', label: 'Mother' }, { name: 'dad' }]
  const facetLayout = rowsLayout(drawnRows, categoricalField('source'))
  const relabelled = await tooltip({
    hoveredFeature: { ...HIT, row: 0 },
    facetLayout,
    drawnRows,
  })
  expect(relabelled.textContent).toContain('Mother')
  expect(relabelled.textContent).not.toContain('source: mom')
})

test('under rows a row no one labelled reads as its value', async () => {
  const drawnRows = [{ name: 'mom', label: 'Mother' }, { name: 'dad' }]
  const box = await tooltip({
    hoveredFeature: { ...HIT, row: 1 },
    facetLayout: rowsLayout(drawnRows, categoricalField('source')),
    drawnRows,
  })
  expect(box.textContent).toContain('source: dad')
})

test('under rows the hit names its row by its key, wherever the table has moved it', async () => {
  const drawnRows = [{ name: 'dad' }, { name: 'mom', label: 'Mother' }]
  const box = await tooltip({
    hoveredFeature: { ...HIT, row: 0 },
    facetLayout: rowsLayout(drawnRows, categoricalField('source')),
    drawnRows,
    rowTable: buildRowTable(Uint32Array.of(1, 0)),
  })
  expect(box.textContent).toContain('Mother')
})

test('the line naming the feature comes first, above the locus', async () => {
  const box = await tooltip({
    hoveredFeature: { ...HIT, tooltip: 'NM_007294.4(BRCA1):c.5266dup' },
  })
  expect(box.firstElementChild?.firstElementChild?.textContent).toBe(
    'NM_007294.4(BRCA1):c.5266dup',
  )
  expect(box.textContent).toContain('ctgA:101..150')
})

test('a feature line holding markup renders it, as a feature track does', async () => {
  const box = await tooltip({
    hoveredFeature: { ...HIT, tooltip: '<b>BRCA1</b> variant' },
  })
  expect(box.querySelector('b')?.textContent).toBe('BRCA1')
  expect(box.textContent).not.toContain('<b>')
})

test('with no string the locus is the first line', async () => {
  const box = await tooltip({})
  expect(box.firstElementChild?.firstElementChild?.textContent).toBe(
    'ctgA:101..150',
  )
})

test('tooltip.show off opens no box', async () => {
  render(
    <MarkTooltip
      model={{
        hoveredFeature: { ...HIT, tooltip: 'BRCA1' },
        showTooltip: false,
        encodings: [{}],
        legendSections: [],
        facetLayout: NO_FACET,
        drawnRows: [],
        rowTable: undefined,
      }}
      mouseState={at}
    />,
  )
  await expect(
    screen.findByRole('tooltip', {}, { timeout: 200 }),
  ).rejects.toThrow()
})

const STROKE_BY_COUNT = [{ size: { field: 'count', scale: 'log' as const } }]

test("a link's strokeWidth field prints its value", async () => {
  const box = await tooltip({
    hoveredFeature: { ...HIT, size: 12.5 },
    encodings: STROKE_BY_COUNT,
  })
  expect(box.textContent).toContain('count: 12.5')
})

test("a link's strokeWidth field holding no number prints no value", async () => {
  const box = await tooltip({
    hoveredFeature: { ...HIT, size: Number.NaN },
    encodings: STROKE_BY_COUNT,
  })
  expect(box.textContent).toContain('count: (no value)')
})

test('a constant strokeWidth prints no row', async () => {
  const box = await tooltip({ hoveredFeature: HIT, encodings: [{}] })
  expect(box.textContent).not.toContain('no value')
})
