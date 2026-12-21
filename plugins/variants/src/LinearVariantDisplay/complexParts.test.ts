import { SimpleFeature } from '@jbrowse/core/util'
import { findMenuItem } from '@jbrowse/display-test-utils'
import {
  snapBoxHeightPx,
  snapBoxTopPx,
} from '@jbrowse/render-core/shaders/hpmath'

import { getSOTermAndDescription } from '../VcfFeature/util.ts'
import { complexPartsOf, complexPartsText } from '../shared/complexParts.ts'
import { recordsDisplayAt } from './recordsBand.fixture.ts'

import type { BandRecord } from './recordsBand.fixture.ts'
import type VCF from '@gmod/vcf'

function record(CPX_INTERVALS: unknown) {
  return new SimpleFeature({
    uniqueId: 'c1',
    refName: 'chr19',
    start: 999,
    end: 5000,
    INFO: { CPX_INTERVALS },
  })
}

// Shaped as 1000 Genomes' HGSV_69812, a delINVdup whose duplication lies
// inside its inversion
const DEL_INV_DUP = [
  'DEL_chr19:1000-2000',
  'INV_chr19:2000-5000',
  'DUP_chr19:4000-5000',
]
const INV_AND_ELSEWHERE = ['INV_chr19:1000-5000', 'DUP_chrY:4980390-4980840']

test('each interval reads as its class and span, one elsewhere marked so', () => {
  expect(complexPartsOf(record(INV_AND_ELSEWHERE))).toEqual([
    { svType: 'INV', refName: 'chr19', start: 999, end: 5000, within: true },
    {
      svType: 'DUP',
      refName: 'chrY',
      start: 4980389,
      end: 4980840,
      within: false,
    },
  ])
})

test('a contig name holding _ or : keeps it', () => {
  const [part] = complexPartsOf(record(['DUP_HLA-A*01:01_x:7-9']))
  expect(part).toMatchObject({ refName: 'HLA-A*01:01_x', start: 6, end: 9 })
})

test('a missing or malformed list is no parts', () => {
  expect(complexPartsOf(record(undefined))).toEqual([])
  expect(complexPartsOf(record(['.', 'DUP', 'WAT_chr1:1-2']))).toEqual([])
  expect(complexPartsOf(record(['DEL_chr19:4000-2000']))).toEqual([])
})

test('the hover says where a part outside the record is', () => {
  expect(
    complexPartsText(
      complexPartsOf(
        record(['INV_chrY:4980390-4980840', ...INV_AND_ELSEWHERE]),
      ),
    ),
  ).toMatch(/^INV 4Kbp; INV, DUP 451bp at chrY:4,980,390\S*$/)
})

test('the description names the kind of complex event', () => {
  const parser = { getMetadata: () => ({}) } as unknown as VCF
  const describeCpx = (info: Record<string, unknown>) =>
    getSOTermAndDescription('N', ['<CPX>'], parser, info)[1]
  expect(describeCpx({ CPX_TYPE: ['dupINV'], SVLEN: [994] })).toBe(
    '<CPX> dupINV 994bp',
  )
  expect(describeCpx({ SVLEN: [994] })).toBe('<CPX> 994bp')
  // `CPX_TYPE=.` and a bare `CPX_TYPE`, as the parser gives them
  expect(describeCpx({ CPX_TYPE: [undefined], SVLEN: [994] })).toBe(
    '<CPX> 994bp',
  )
  expect(describeCpx({ CPX_TYPE: true, SVLEN: [994] })).toBe('<CPX> 994bp')
})

function complexAt(bpPerPx: number, display: Record<string, unknown> = {}) {
  const parts = complexPartsOf(record(DEL_INV_DUP))
  const records: BandRecord[] = [
    ['c1', 999, 5000, '<CPX> delINVdup 4Kbp', 'CPX', { parts }],
    ['d1', 6000, 7000, '<DEL> 1Kbp', 'DEL'],
  ]
  return recordsDisplayAt(records, bpPerPx, {}, true, display).display
}

const hundredths = (n: number) => Math.round(n * 100) / 100

function rectsOf(display: ReturnType<typeof complexAt>, id: string) {
  const data = display.recordsLaidOutDataMap.get(0)!
  const box = data.rectHeights[0]!
  const top = data.flatbushItems.find(item => item.featureId === id)!.topPx
  return [...data.rectFeatureIndices].flatMap((f, i) =>
    data.flatbushItems[f]!.featureId === id
      ? [
          {
            start: data.rectPositions[i * 2],
            end: data.rectPositions[i * 2 + 1],
            y: hundredths((data.rectYs[i]! - top) / box),
            height: hundredths(data.rectHeights[i]! / box),
            color: data.rectColors[i],
          },
        ]
      : [],
  )
}

test('the parts draw over the upper half, one over another in the lower', () => {
  const rects = rectsOf(complexAt(10), 'c1')
  expect(rects).toMatchObject([
    { start: 999, end: 5000, y: 0, height: 1 },
    { start: 1999, end: 5000, y: 0, height: 0.5 },
    { start: 999, end: 2000, y: 0, height: 0.5 },
    { start: 3999, end: 5000, y: 0.5, height: 0.5 },
  ])
  expect(new Set(rects.map(r => r.color)).size).toBe(4)
})

// The fit stops squeezing at the thinnest rect, so a part it saw would restack
// the band
test('the parts change no box’s place or height', () => {
  const placed = (display: ReturnType<typeof complexAt>) => {
    const data = display.recordsLaidOutDataMap.get(0)!
    return data.flatbushItems.map(({ topPx, bottomPx }) => [topPx, bottomPx])
  }
  const plain = complexAt(10, { encoding: { color: 'INFO.AF' } })
  expect(rectsOf(plain, 'c1')).toHaveLength(1)
  expect(placed(complexAt(10))).toEqual(placed(plain))
  expect(complexAt(10).recordsRenderDataMap.get(0)!.rectYs).toHaveLength(2)
})

test('a simple record keeps its one box', () => {
  expect(rectsOf(complexAt(10), 'd1')).toHaveLength(1)
})

test("the parts fill every lane the layout moves their record's box by", () => {
  const laid = complexAt(10).recordsLaidOutDataMap.get(0)!
  const n = laid.rectFeatureIndices.length
  expect(n).toBe(5)
  expect(laid.rectPositions).toHaveLength(2 * n)
  expect(laid.rectYs).toHaveLength(n)
  expect(laid.rectHeights).toHaveLength(n)
  expect(laid.rectColors).toHaveLength(n)
  expect(laid.rectStrands).toHaveLength(n)
  expect(laid.rectDensityFade).toHaveLength(n)
})

test('a narrow box, and one a picked field paints, keeps one color', () => {
  expect(rectsOf(complexAt(1000), 'c1')).toHaveLength(1)
  expect(
    rectsOf(complexAt(10, { encoding: { color: 'INFO.AF' } }), 'c1'),
  ).toHaveLength(1)
})

function keyValues(display: ReturnType<typeof complexAt>) {
  return display.recordsColorScales
    .flatMap(scale =>
      scale.kind === 'categorical' ? scale.entries.map(e => e.value) : [],
    )
    .sort()
}

test('the key lists the classes the parts paint', () => {
  expect(keyValues(complexAt(10))).toEqual(['CPX', 'DEL', 'DUP', 'INV'])
  expect(keyValues(complexAt(1000))).toEqual(['CPX', 'DEL'])
})

test('the key leaves out a part off screen', () => {
  const display = complexAt(0.1)
  display.view.setNewView(0.1, 25000)
  expect(keyValues(display)).toEqual(['CPX', 'INV'])
})

// On one row a part would cover the records drawn over its own
test('a collapsed band draws and keys no parts', () => {
  const display = complexAt(10, { records: { collapsed: true } })
  expect(rectsOf(display, 'c1')).toHaveLength(1)
  expect(keyValues(display)).toEqual(['CPX', 'DEL'])
})

test.each([4, 6, 7, 8, 9, 10, 20])(
  'the parts paint inside a %d px box',
  height => {
    const display = complexAt(10, {
      records: { compactness: 'normal', mark: { height } },
    })
    const data = display.recordsLaidOutDataMap.get(0)!
    const painted = [...data.rectFeatureIndices].flatMap((f, i) =>
      data.flatbushItems[f]!.featureId === 'c1'
        ? [
            [
              snapBoxTopPx(data.rectYs[i]!, data.rectHeights[i]!, 0),
              snapBoxHeightPx(data.rectHeights[i]!),
            ] as const,
          ]
        : [],
    )
    const [box, ...parts] = painted
    expect(data.rectHeights[0]).toBeCloseTo(height)
    expect(parts).toHaveLength(3)
    for (const [top, px] of parts) {
      expect(top).toBeGreaterThanOrEqual(box![0])
      expect(top + px).toBeLessThanOrEqual(box![0] + box![1])
    }
  },
)

test('the menu goes to a part elsewhere, and offers none for one in the box', () => {
  const parts = complexPartsOf(
    record([...INV_AND_ELSEWHERE, 'INV_chrY:4980390-4980840']),
  )
  const { display } = recordsDisplayAt(
    [['c1', 999, 5000, '<CPX>', 'CPX', { parts }]],
    10,
  )
  display.openContextMenu({
    feature: display.featureById('c1')!,
    clientX: 0,
    clientY: 0,
  })
  const labels = display
    .contextMenuItems()
    .flatMap(i => ('label' in i ? [String(i.label)] : []))
    .filter(label => label.startsWith('Go to'))
  expect(labels).toHaveLength(1)
  expect(labels[0]).toContain('Go to DUP, INV at chrY:4,980,390')
  expect(findMenuItem(display.contextMenuItems(), labels[0]!)).toBeDefined()
})
