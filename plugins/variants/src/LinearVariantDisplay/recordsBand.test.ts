import { featureDefaultColor, resolvePalette } from '@jbrowse/core/ui/palette'
import { measureText } from '@jbrowse/core/util'
import { paintFeatureBand } from '@jbrowse/plugin-features/band'

import { getCachedABGR } from '../shared/variantWebglUtils.ts'
import { recordsBandSurface } from './components/RecordsBandOverlay.tsx'
import { getTooltipRows } from './components/getTooltipRows.ts'
import {
  KIT,
  TAS2R46,
  recordsCellData,
  recordsDisplayAt,
} from './recordsBand.fixture.ts'
import { createTestEnvironment } from './testEnv.ts'

import type { LinearVariantDisplayModel } from './model.ts'
import type { BandRecord } from './recordsBand.fixture.ts'
import type { Ctx2D } from '@jbrowse/core/util/paintLayer'

interface TextBox {
  text: string
  left: number
  right: number
  top: number
  bottom: number
}

// What the band hands `fillText`, as boxes: the painter's own output, so this
// sees a collision whichever stage let it through.
function paintedText(display: LinearVariantDisplayModel) {
  const boxes: TextBox[] = []
  const fontSize = display.recordsFontSize
  let textAlign = 'start'
  const ctx = new Proxy(
    {},
    {
      get: (_, key) =>
        key === 'textAlign'
          ? textAlign
          : key === 'fillText'
            ? (text: string, x: number, y: number) => {
                const width = measureText(text, fontSize)
                const left = textAlign === 'end' ? x - width : x
                boxes.push({
                  text,
                  left,
                  right: left + width,
                  top: y - fontSize + 0.5,
                  bottom: y,
                })
              }
            : () => {},
      set: (_, key, value) => {
        if (key === 'textAlign') {
          textAlign = value
        }
        return true
      },
    },
  ) as Ctx2D
  paintFeatureBand(
    ctx,
    display.recordsLaidOutDataMap,
    display.renderBlocks,
    display.host.visibleBlocks,
    {
      canvasWidth: display.canvasWidthPx,
      bandHeight: display.topBands.reserved.records,
      scrollY: display.recordsScrollTop,
      ...display.recordsRenderedLabels,
      fontSize,
      palette: resolvePalette(),
    },
  )
  return boxes
}

function collisions(boxes: TextBox[]) {
  const out: [string, string][] = []
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!
      const b = boxes[j]!
      if (
        a.left < b.right &&
        b.left < a.right &&
        a.top < b.bottom &&
        b.top < a.bottom
      ) {
        out.push([a.text, b.text])
      }
    }
  }
  return out
}

// A one-row lane named only what cleared the record before it; a stacked band
// names every record, nested ones included, and still overprints nothing.
test.each([
  ['KIT', KIT, 51],
  ['TAS2R46', TAS2R46, 20],
])(
  'the band letters every record at %s on one line: ID, description, carriers',
  (_, records, bpPerPx) => {
    const { display } = recordsDisplayAt(records, bpPerPx)
    const boxes = paintedText(display)
    expect(collisions(boxes)).toEqual([])
    expect(
      boxes
        .map(b => b.text)
        .filter(t => t.startsWith('>'))
        .sort(),
    ).toEqual(
      records
        .map(([id, , , description]) => `${id} ${description} 100%`)
        .sort(),
    )
  },
)

// The band lays out no region without a record, though the view draws it.
test('letters clear of the next contig past a region holding no record', () => {
  const { display } = createTestEnvironment({
    displayConfig: { genotypes: { show: true } },
  }).createDisplay()
  const { view } = display
  view.setDisplayedRegions(
    [
      ['ctgA', 0, 10_000],
      ['ctgA', 20_000, 30_000],
      ['ctgA', 40_000, 50_000],
      ['ctgB', 0, 10_000],
    ].map(([refName, start, end]) => ({
      assemblyName: 'volvox',
      refName: refName as string,
      start: start as number,
      end: end as number,
    })),
  )
  view.setWidth(1000)
  view.setNewView(40, 0)
  expect(view.bpPerPx).toBe(40)
  display.setSources([{ name: 'S0' }])
  const held: BandRecord[][] = [
    [['first', 1000, 1200, 'A -> T']],
    [],
    [['>7494>7499', 49_000, 49_400, '20.6Kbp -> 1bp']],
    [['next', 200, 500, 'C -> G']],
  ]
  const perRegionCellData = Object.fromEntries(
    held.map((records, n) => [
      n,
      recordsCellData(records).perRegionCellData[0]!,
    ]),
  )
  display.setCellData(
    { ...recordsCellData(held.flat()), perRegionCellData },
    [0, 1, 2, 3],
  )
  view.settleCoarseBlocks()
  const boxes = paintedText(display)
  expect(boxes).toHaveLength(3)
  expect(collisions(boxes)).toEqual([])
})

test('a description costs no label row', () => {
  const one: BandRecord[] = [['sv1', 2000, 9000, '<DEL> 7Kbp']]
  const both = recordsDisplayAt(one, 10).display
  const names = recordsDisplayAt(one, 10, {
    labels: { description: { show: false } },
  }).display
  expect(both.topBands.reserved.records).toBe(names.topBands.reserved.records)
})

// The band is the records, over rows as without: an SNV or small indel draws
// beside the SVs, as on a feature track.
test('over rows the band lays out every record, SNVs included', () => {
  const { display } = recordsDisplayAt(
    [
      ['rs1', 1000, 1001, 'A -> G', ''],
      ['sv1', 2000, 9000, '<DEL> 7Kbp', 'DEL'],
      ['rs2', 3000, 3002, 'AT -> A', ''],
      ['sv2', 4000, 4001, '<INS> 300bp', 'INS'],
    ],
    10,
  )
  expect(
    display.recordsLaidOutDataMap
      .get(0)!
      .flatbushItems.map(i => i.featureId)
      .sort(),
  ).toEqual(['rs1', 'rs2', 'sv1', 'sv2'])
})

// The last record sits 5px short of the 1960px view's right edge, so its
// line, ID, description and carriers, ends at the edge instead of past it.
test('a record label the right edge would cut ends at the edge', () => {
  const { display } = recordsDisplayAt(
    [
      ['rs1', 1000, 1001, 'A -> G', ''],
      ['rs9', 19550, 19551, 'A -> G', ''],
    ],
    10,
  )
  const boxes = paintedText(display)
  const edge = boxes.find(b => b.text.startsWith('rs9'))
  expect(edge?.right).toBeCloseTo(display.canvasWidthPx)
})

// A label the right edge moved off its record still belongs to it: a hover
// over the text names the record, and the record's highlight box covers the
// text where it was drawn.
describe('a record label the right edge moved', () => {
  function edgeRecord() {
    const { display } = recordsDisplayAt(
      [
        ['rs1', 1000, 1001, 'A -> G', ''],
        ['rs9', 19550, 19551, 'A -> G', ''],
      ],
      10,
    )
    const label = paintedText(display).find(b => b.text.startsWith('rs9'))!
    return { display, label }
  }

  test('a hover over its text names the record', () => {
    const { display, label } = edgeRecord()
    const hit = recordsBandSurface(display).getHit(
      label.left + 5,
      (label.top + label.bottom) / 2,
    )
    expect(hit?.fields.featureId).toBe('rs9')
  })

  test("the record's highlight box covers the text where it was drawn", () => {
    const { display, label } = edgeRecord()
    const [box] = display.recordsInk(['rs9'])
    expect(box!.left).toBeLessThanOrEqual(label.left + 1)
    expect(box!.left + box!.width).toBeGreaterThanOrEqual(label.right - 1)
  })
})

// With no genotype rows the band is the only drawing of the records, so it
// draws every one the filter admitted, and names no carriers.
test('a sites-only display lays out every record, SNVs included', () => {
  const { display } = recordsDisplayAt(
    [
      ['rs1', 1000, 1001, 'A -> G', ''],
      ['sv1', 2000, 9000, '<DEL> 7Kbp', 'DEL'],
    ],
    10,
    {},
    false,
  )
  const data = display.recordsLaidOutDataMap.get(0)!
  expect(data.flatbushItems.map(i => i.featureId).sort()).toEqual([
    'rs1',
    'sv1',
  ])
  // with no rows, labelled as a feature track letters them: the name, and
  // the description under it
  const labels = data.floatingLabelsData.get('sv1')
  expect(labels?.nameLabel?.text).toBe('sv1')
  expect(labels?.descriptionLabel?.text).toBe('<DEL> 7Kbp')
})

// A label field other than the name or description reads what the worker
// read off the whole record: the band's own records hold neither INFO nor
// REF.
describe('a records.labels field off the whole record', () => {
  const GENES: BandRecord[] = [
    ['sv1', 2000, 9000, '<DEL> 7Kbp', 'DEL', { labelName: 'BRCA1' }],
  ]
  const labels = { labels: { name: { field: 'INFO.GENE' } } }

  test('asks the worker for the field, and none for a default', () => {
    const custom = recordsDisplayAt(GENES, 10, labels, false).display
    expect(custom.recordFieldReads).toMatchObject({
      labelName: 'INFO.GENE',
      labelDescription: '',
    })
    const defaults = recordsDisplayAt(GENES, 10, {}, false).display
    expect(defaults.recordFieldReads).toMatchObject({
      labelName: '',
      labelDescription: '',
    })
  })

  test('letters the sites-only band with the text the worker read', () => {
    const { display } = recordsDisplayAt(GENES, 10, labels, false)
    const label = display.recordsLaidOutDataMap
      .get(0)!
      .floatingLabelsData.get('sv1')
    expect(label?.nameLabel?.text).toBe('BRCA1')
  })

  test('reads the field hidden too, so its checkbox only redraws', () => {
    const { display } = recordsDisplayAt(GENES, 10, {
      labels: { name: { field: 'INFO.GENE', show: false } },
    })
    expect(display.recordFieldReads.labelName).toBe('INFO.GENE')
  })

  test('letters a description off the whole record too', () => {
    const { display } = recordsDisplayAt(
      [['sv1', 2000, 9000, '<DEL> 7Kbp', 'DEL', { labelDescription: 'ACGT' }]],
      10,
      { labels: { description: { field: `jexl:get(feature,'REF')` } } },
      false,
    )
    const label = display.recordsLaidOutDataMap
      .get(0)!
      .floatingLabelsData.get('sv1')
    expect(label?.descriptionLabel?.text).toBe('ACGT')
  })

  test('letters the line over genotype rows with it', () => {
    const { display } = recordsDisplayAt(GENES, 10, labels)
    const label = display.recordsLaidOutDataMap
      .get(0)!
      .floatingLabelsData.get('sv1')
    expect(label?.nameLabel?.text).toMatch(/^BRCA1/)
  })
})

const SNVS: BandRecord[] = [
  ['rs1', 1000, 1001, 'A -> G', ''],
  ['rs2', 3000, 3002, 'AT -> A', ''],
]

test('an SNV-only region draws its records above the rows', () => {
  const { display } = recordsDisplayAt(SNVS, 10)
  expect(display.topBands.reserved.records).toBeGreaterThan(0)
  expect(display.rowsTopOffset).toBe(
    display.topBands.reserved.records + display.topBands.reserved.chips,
  )
})

// The band comes out of the track: the rows under it give up its height.
test('the band on takes its height from the rows the band off has', () => {
  const on = recordsDisplayAt(SNVS, 10).display
  const off = recordsDisplayAt(SNVS, 10, { show: false }).display
  expect(off.showRecords).toBe(false)
  expect(on.height).toBe(off.height)
  expect(on.availableHeight).toBe(
    off.availableHeight - on.topBands.reserved.records,
  )
})

// The cells paint the genotype colors, which name no record, so the records
// take their SV class's, and the key names the classes the band holds.
test('under the genotype colors each record takes its SV class color, keyed', () => {
  const { display } = recordsDisplayAt(
    [
      ['sv1', 2000, 9000, '<DEL> 7Kbp', 'DEL'],
      ['sv2', 4000, 4001, '<INV> 300bp', 'INV'],
      ['rs1', 5000, 5001, 'A -> G', ''],
    ],
    10,
  )
  const colors = [...display.recordsRenderDataMap.get(0)!.rectColors]
  // the SNV paints first, under the SVs
  expect(colors).toEqual([
    getCachedABGR(featureDefaultColor),
    getCachedABGR('#e41a1c'),
    getCachedABGR('#ff7f00'),
  ])
  const [key] = display.colorScales
  expect(key).toMatchObject({
    title: 'SV type',
    entries: [
      { label: 'Deletion', color: '#e41a1c' },
      { label: 'Inversion', color: '#ff7f00' },
    ],
  })
})

// minigraph's `<X:1>` alleles name no class, so `svClassOf` files every record
// of such a callset under OTHER.
test('records holding no named SV class key no SV type', () => {
  const { display } = recordsDisplayAt(
    [
      ['sv1', 2000, 9000, '<X:1>', 'OTHER'],
      ['sv2', 4000, 4001, '<X:1>,<X:2>', 'OTHER'],
    ],
    10,
  )
  expect(display.recordsColorScales).toEqual([])
  expect(display.colorScales.map(scale => scale.title)).not.toContain('SV type')
})

test('an unnamed SV class beside a named one keeps its row', () => {
  const { display } = recordsDisplayAt(
    [
      ['sv1', 2000, 9000, '<DEL> 7Kbp', 'DEL'],
      ['sv2', 4000, 4001, '<X:1>', 'OTHER'],
    ],
    10,
  )
  expect(display.recordsColorScales).toMatchObject([
    {
      title: 'SV type',
      entries: [{ label: 'Deletion' }, { label: 'Other / mixed' }],
    },
  ])
})

test('labels off letters nothing and reserves no label rows', () => {
  const labelled = recordsDisplayAt(KIT, 51).display
  const { display } = recordsDisplayAt(KIT, 51, {
    labels: { name: { show: false }, description: { show: false } },
  })
  expect(paintedText(display)).toEqual([])
  expect(display.topBands.reserved.records).toBeLessThan(
    labelled.topBands.reserved.records,
  )
})

// LinearBasicDisplay's label density rule: names go past 0.2 records per
// on-screen pixel and descriptions past 0.1, so a dense window packs boxes
// alone instead of fitting a label for each record.
test.each([
  [1000, 2, 'nothing', false, false, [undefined, undefined]],
  [300, 6, 'names', true, false, ['r0', undefined]],
  [100, 12, 'names and descriptions', true, true, ['r0', 'A -> G']],
])(
  '%i records %ibp apart over 1960px letter %s',
  (count, spacing, _, names, descriptions, firstLabels) => {
    const records: BandRecord[] = Array.from({ length: count }, (_, i) => [
      `r${i}`,
      i * spacing,
      i * spacing + 1,
      'A -> G',
      '',
    ])
    const { display } = recordsDisplayAt(records, 1, {}, false)
    const { name, description } = display.recordsLabels
    expect(display.recordsVisibleLabels).toEqual({
      name: names ? name : '',
      description: descriptions ? description : '',
    })
    const labels = display.recordsLaidOutDataMap
      .get(0)!
      .floatingLabelsData.get('r0')
    expect([labels?.nameLabel?.text, labels?.descriptionLabel?.text]).toEqual(
      firstLabels,
    )
  },
)

// Past the label density the records are unlabelled, so LinearBasicDisplay's
// density collapse piles sub-pixel ones stacked past its depth (25) into one
// faded row, as it draws a dense variant track: 1000 SNVs a base apart at
// 20bp/px pile 40 deep.
test('dense sub-pixel records with no labels collapse into one faded row', () => {
  const records: BandRecord[] = Array.from({ length: 1000 }, (_, i) => [
    `r${i}`,
    i,
    i + 1,
    'A -> G',
    '',
  ])
  const { display } = recordsDisplayAt(records, 20, {}, false)
  expect(display.recordsVisibleLabels).toEqual({ name: '', description: '' })
  const data = display.recordsLaidOutDataMap.get(0)!
  expect(new Set(data.flatbushItems.map(i => i.topPx)).size).toBe(1)
  expect(new Set(data.rectDensityFade)).toEqual(new Set([1]))
})

// With no rows the fit and height measure the records on screen, as
// LinearBasicDisplay's do; over rows every fetched record, so the rows under
// the band hold still as a pan brings records on and off screen.
describe('records buffered off screen', () => {
  const sparse: BandRecord[] = [['sv1', 100, 900, '<DEL>', 'DEL']]
  const offScreenPile: BandRecord[] = Array.from({ length: 200 }, (_, i) => [
    `far${i}`,
    5000,
    5000 + 10 * (i + 1),
    '<DEL>',
    'DEL',
  ])
  const both = [...sparse, ...offScreenPile]

  test('with no rows, size nothing', () => {
    const grow = { heightMode: 'grow' }
    const alone = recordsDisplayAt(sparse, 1, {}, false, grow).display
    const { display } = recordsDisplayAt(both, 1, {}, false, grow)
    expect([...display.recordsOnScreenIds]).toEqual(['sv1'])
    expect(display.height).toBe(alone.height)
  })

  test('over rows, size the band', () => {
    const alone = recordsDisplayAt(sparse, 1).display
    const { display } = recordsDisplayAt(both, 1)
    expect(display.recordsMeasureIds).toBeUndefined()
    expect(display.topBands.reserved.records).toBeGreaterThan(
      alone.topBands.reserved.records,
    )
  })
})

describe('the pointer over the band', () => {
  function recordAt(display: LinearVariantDisplayModel, id: string) {
    const item = display.recordsLaidOutDataMap
      .get(0)!
      .flatbushItems.find(i => i.featureId === id)!
    const bpPerPx = display.view.bpPerPx
    return {
      x:
        ((item.startBp + item.endBp) / 2 - display.view.offsetPx * bpPerPx) /
        bpPerPx,
      y: (item.topPx + item.bottomPx) / 2,
    }
  }

  test('a hover over a nested record names it, with no sample rows', () => {
    const { display } = recordsDisplayAt(KIT, 51)
    const { x, y } = recordAt(display, '>7495>7496')
    const hit = recordsBandSurface(display).getHit(x, y)!
    expect(hit.fields.featureName).toBe('>7495>7496')
    expect(getTooltipRows(hit.fields).map(r => r.key)).not.toContain('genotype')
  })

  test('a click opens the record with no sample card', () => {
    const { display } = recordsDisplayAt(KIT, 51)
    const { x, y } = recordAt(display, '>7494>7499')
    const surface = recordsBandSurface(display)
    const feature = surface.enrich(surface.getHit(x, y)!)!
    expect(feature.id()).toBe('>7494>7499')
    expect(feature.get('clickedSample')).toBeUndefined()
  })

  // the record is a 1px breakpoint; its label runs ~200px past it
  test('a hovered record lights its glyph and its label, shaded as a feature is', () => {
    const { display } = recordsDisplayAt(KIT, 51)
    const { x, y } = recordAt(display, '>7495>7496')
    const surface = recordsBandSurface(display)
    surface.onHover?.(surface.getHit(x, y))
    const item = display.recordsLaidOutDataMap
      .get(0)!
      .flatbushItems.find(i => i.featureId === '>7495>7496')!
    expect(display.hoverInk).toEqual([
      expect.objectContaining({
        left: expect.closeTo(x, 0),
        top: item.topPx,
        height: item.bottomPx - item.topPx,
      }),
    ])
    expect(display.hoverInk[0]!.width).toBeGreaterThan(100)
    expect(display.highlightStyle).toBe('shade')
  })
})
