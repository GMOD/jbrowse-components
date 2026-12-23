import { getConf } from '@jbrowse/core/configuration'
import { resolveSubMenu } from '@jbrowse/core/ui'
import { featureDefaultColor } from '@jbrowse/core/ui/palette'

import { IMPACT_FIELD } from '../shared/variantConsequence.ts'
import { getCachedABGR } from '../shared/variantWebglUtils.ts'
import {
  KIT,
  recordsCellData,
  recordsDisplayAt,
} from './recordsBand.fixture.ts'
import { createTestEnvironment } from './testEnv.ts'
import {
  BAND_CHIPS_HEIGHT,
  DEFAULT_ROWS_TRACK_HEIGHT,
  MIN_RECORDS_HEIGHT,
} from './variantTopBands.ts'

import type { LinearVariantDisplayModel } from './model.ts'
import type { BandRecord } from './recordsBand.fixture.ts'
import type { MenuItem } from '@jbrowse/core/ui'

// Records spread so the `full` stack is a few rows, well under 200px.
const FEW: BandRecord[] = [
  ['rs1', 1000, 1001, 'A -> G', ''],
  ['sv1', 2000, 9000, '<DEL> 7Kbp', 'DEL'],
  ['rs2', 3000, 3002, 'AT -> A', ''],
]

// One record per 2bp at 1bp/px overlapping in a pile 40 deep: a stack taller
// than the 200px slot.
const PILE: BandRecord[] = Array.from({ length: 40 }, (_, i) => [
  `p${i}`,
  100,
  1500 + i,
  '<DEL>',
  'DEL',
])

describe.each([
  ['a VCF with no samples', false, {}],
  ['genotypes.show off', true, { genotypes: { show: false } }],
])('%s', (_, rows, display) => {
  test('the rows take no height', () => {
    const { display: d } = recordsDisplayAt(FEW, 10, {}, rows, display)
    expect(d.drawsGenotypeRows).toBe(false)
    expect(d.availableHeight).toBe(0)
    expect(d.topBands.reserved.records).toBeGreaterThan(0)
  })

  test('the band draws every record, an SV in its class color and the rest in the feature track default, keying the SV classes alone', () => {
    const { display: d } = recordsDisplayAt(FEW, 10, {}, rows, display)
    const data = d.recordsRenderDataMap.get(0)!
    const colorOf = new Map(
      data.flatbushItems.map((item, i) => [item.featureId, data.rectColors[i]]),
    )
    expect([...colorOf.keys()].sort()).toEqual(['rs1', 'rs2', 'sv1'])
    expect(colorOf.get('rs1')).toBe(getCachedABGR(featureDefaultColor))
    expect(colorOf.get('rs2')).toBe(getCachedABGR(featureDefaultColor))
    expect(colorOf.get('sv1')).toBe(getCachedABGR('#e41a1c'))
    expect(d.colorScales).toMatchObject([
      { title: 'SV type', entries: [{ label: 'Deletion' }] },
    ])
  })

  test('with no SV among the records, nothing is keyed', () => {
    const { display: d } = recordsDisplayAt(
      FEW.filter(([id]) => id !== 'sv1'),
      10,
      {},
      rows,
      display,
    )
    expect(d.colorScales).toEqual([])
  })
})

test('with no samples the band is the display', () => {
  const { display } = recordsDisplayAt(FEW, 10, {}, false)
  expect(display.recordsOnly).toBe(true)
  expect(display.topBands.reserved.records).toBe(display.height)
})

// A circular view's ring samples one canvas of the strip, so there the band
// is the display whatever the samples, in its ring's height, at genomic
// positions, and the rows and their columns come back when the display leaves
// the ring: the slot keeps the columns throughout.
test('in a ring the band is the display, at the ring height', () => {
  const { display } = recordsDisplayAt(FEW, 10, {}, true, {
    variantLayout: 'columns',
  })
  const { configuredHeight } = display
  display.setHostHeight(60)
  expect(display.recordsOnly).toBe(true)
  expect(display.drawsGenotypeRows).toBe(false)
  expect(display.variantLayout).toBe('genomic')
  expect(display.atGenomicPositions).toBe(true)
  expect(display.rpcProps().layout).toBe('genomic')
  expect(labelsOf(display.trackMenuItems())).not.toContain('Layout')
  expect(getConf(display, 'variantLayout')).toBe('columns')
  expect(display.height).toBe(60)
  expect(display.topBands.reserved).toEqual({
    records: 60,
    chips: 0,
    connectors: 0,
  })
  expect(display.rpcProps().sampleFilter).toEqual([])
  // what the ring asks for, which must not follow the height it gave
  expect(display.configuredHeight).toBe(configuredHeight)
  display.setHostHeight(undefined)
  expect(display.drawsGenotypeRows).toBe(true)
  expect(display.variantLayout).toBe('columns')
  expect(display.rpcProps().sampleFilter).toEqual(['S0'])
})

// hidden rows leave the track the band, as it draws over them, and the strip
// holding the chip that brings them back; the slot keeps the track the rows
// come back in
test('with genotypes hidden the track is the band and its chip strip', () => {
  const { display } = recordsDisplayAt(FEW, 10, {}, true, {
    genotypes: { show: false },
  })
  const band = display.topBands.reserved.records
  expect(display.recordsOnly).toBe(false)
  expect(display.recordsCompactness).toBe('compact')
  expect(display.height).toBe(band + BAND_CHIPS_HEIGHT)
  expect(display.configuredHeight).toBe(DEFAULT_ROWS_TRACK_HEIGHT)
  display.setShowGenotypes(true)
  expect(display.height).toBe(DEFAULT_ROWS_TRACK_HEIGHT)
  expect(display.availableHeight).toBe(
    DEFAULT_ROWS_TRACK_HEIGHT - BAND_CHIPS_HEIGHT - band,
  )
})

// the default keys on the VCF having rows, so neither the layout, hiding the
// rows nor a ring moves an unset slot
describe('an unset height', () => {
  test('is the default track before the samples are listed', () => {
    const { display } = createTestEnvironment().createDisplay()
    expect(display.adapterSamples).toBeUndefined()
    expect(display.configuredHeight).toBe(DEFAULT_ROWS_TRACK_HEIGHT)
  })

  // a VCF whose file cannot be read, as a shared session's local file: the
  // error bar over a rows-sized grey block, with no row coming
  test('is the records default when the display fails before the samples are listed', () => {
    const { display } = createTestEnvironment().createDisplay()
    display.setError(new Error('file ("a.vcf") cannot load here'))
    expect(display.hasSampleRows).toBe(true)
    expect(display.configuredHeight).toBe(200)
    display.setError(undefined)
    expect(display.configuredHeight).toBe(DEFAULT_ROWS_TRACK_HEIGHT)
  })

  test('is the default track over rows, at genomic positions and in columns', () => {
    const genomic = recordsDisplayAt(FEW, 10).display
    expect(genomic.height).toBe(DEFAULT_ROWS_TRACK_HEIGHT)
    const columns = recordsDisplayAt(FEW, 10, {}, true, {
      variantLayout: 'columns',
    }).display
    expect(columns.height).toBe(DEFAULT_ROWS_TRACK_HEIGHT)
    expect(columns.availableHeight).toBe(
      DEFAULT_ROWS_TRACK_HEIGHT - columns.connectorsHeight,
    )
  })

  test('is the records default with no rows to draw', () => {
    const noSamples = recordsDisplayAt([], 10, {}, false).display
    expect(noSamples.configuredHeight).toBe(200)
    const oneSample = recordsDisplayAt([], 10, {}, true, {
      genotypes: {},
    }).display
    expect(oneSample.recordsOnly).toBe(true)
    expect(oneSample.configuredHeight).toBe(200)
  })
})

// v4's `color1` lands as a constant `encoding.color.value`: every record
// paints it, and with no genotype drawn there is nothing for a key to name.
test('with no rows a constant color keys no genotype', () => {
  const { display } = recordsDisplayAt(
    FEW.filter(([id]) => id !== 'sv1'),
    10,
    {},
    false,
    { encoding: { color: { value: '#2c7bb6' } } },
  )
  expect(display.cellColorKeyed).toBe(false)
  expect(display.colorScales).toEqual([])
})

test('genotype rows on keep the band over the rows, capped', () => {
  const { display } = recordsDisplayAt(KIT, 51)
  expect(display.recordsOnly).toBe(false)
  expect(display.topBands.reserved.records).toBeLessThan(display.height)
  expect(display.availableHeight).toBeGreaterThan(0)
})

describe('heightMode with no rows', () => {
  test('fit keeps the slot height and fits the stack into it', () => {
    const { display } = recordsDisplayAt(PILE, 1, {}, false)
    expect(display.heightMode).toBe('fit')
    expect(display.height).toBe(200)
    expect(display.topBands.reserved.records).toBe(200)
    expect(display.recordsFitStage.scale).toBeLessThan(1)
  })

  test('grow sizes the track to its records, up to growMaxHeight', () => {
    const few = recordsDisplayAt(FEW, 10, {}, false, {
      heightMode: 'grow',
    }).display
    expect(few.height).toBeGreaterThanOrEqual(50)
    expect(few.height).toBeLessThan(200)
    const pile = recordsDisplayAt(PILE, 1, {}, false, {
      heightMode: 'grow',
    }).display
    expect(pile.height).toBeGreaterThan(200)
    expect(pile.topBands.reserved.records).toBe(pile.height)
    const capped = recordsDisplayAt(PILE, 1, {}, false, {
      heightMode: 'grow',
      growMaxHeight: 120,
    }).display
    expect(capped.height).toBe(120)
  })

  test('fixed keeps the slot height and the stack at full size', () => {
    const { display } = recordsDisplayAt(PILE, 1, {}, false, {
      heightMode: 'fixed',
    })
    expect(display.height).toBe(200)
    expect(display.recordsFitStage).toMatchObject({ level: 'full', scale: 1 })
  })

  // What fixed or a capped grow cannot show scrolls, as on a feature track,
  // and the resize handle's double click grows the track to the stack.
  test('fixed scrolls the stack, and expands to it', () => {
    const { display } = recordsDisplayAt(PILE, 1, {}, false, {
      heightMode: 'fixed',
    })
    const stack = display.scrollContentHeight
    expect(stack).toBeGreaterThan(200)
    expect(display.scrollableHeight).toBe(stack - 200)
    display.setScrollTop(50)
    expect(display.recordsScrollTop).toBe(50)
    display.expandToContentHeight()
    expect(display.height).toBe(stack)
    expect(display.scrollableHeight).toBe(0)
  })

  test('fit squeezes the stack in and scrolls nothing', () => {
    const { display } = recordsDisplayAt(PILE, 1, {}, false)
    expect(display.scrollableHeight).toBe(0)
  })

  test('over genotype rows grow keeps the slot height', () => {
    const { display } = recordsDisplayAt(PILE, 1, {}, true, {
      heightMode: 'grow',
    })
    expect(display.height).toBe(DEFAULT_ROWS_TRACK_HEIGHT)
    expect(display.availableHeight).toBe(200)
  })
})

test('over genotype rows grow keeps a slot height past growMaxHeight', () => {
  const { display } = recordsDisplayAt(PILE, 1, {}, true, {
    heightMode: 'grow',
    growMaxHeight: 120,
  })
  expect(display.growMaxHeight).toBe(Number.POSITIVE_INFINITY)
  expect(display.height).toBe(DEFAULT_ROWS_TRACK_HEIGHT)
  expect(display.availableHeight).toBe(200)
})

test('genotypes.show off asks the worker for no sample', () => {
  const { display } = recordsDisplayAt(FEW, 10, {}, true, {
    genotypes: { show: false },
  })
  expect(display.rpcProps().sampleFilter).toEqual([])
  display.setShowGenotypes(true)
  expect(display.rpcProps().sampleFilter).toEqual(['S0'])
})

function labelsOf(items: MenuItem[]) {
  return items.flatMap(i =>
    'label' in i && typeof i.label === 'string' ? [i.label] : [],
  )
}

function subMenuLabels(items: MenuItem[], label: string) {
  const item = items.find(
    i =>
      'label' in i && typeof i.label === 'string' && i.label.startsWith(label),
  )
  return item && 'subMenu' in item ? labelsOf(resolveSubMenu(item)) : []
}

describe('the track menu', () => {
  const menu = (display: LinearVariantDisplayModel) => display.trackMenuItems()

  test('genotypes off drops the allele-count filters, which read no rows', () => {
    const rows = recordsDisplayAt(FEW, 10).display
    expect(subMenuLabels(menu(rows), 'Filter by')).toEqual(
      expect.arrayContaining(['Minor allele frequency', 'Missingness']),
    )
    const off = recordsDisplayAt(FEW, 10, {}, true, {
      genotypes: { show: false },
    }).display
    expect(labelsOf(menu(off))).not.toContain('Filter by')
    expect(subMenuLabels(menu(off), 'Filter by')).not.toContain('Missingness')
  })

  // the worker tests no site field without genotypes, so a MAF floor narrows
  // nothing there, and comes back with the rows
  test('genotypes off counts no allele-count filter', () => {
    const { display } = recordsDisplayAt(FEW, 10)
    display.setMinMinorAlleleFrequency(0.05)
    const filterLabel = () =>
      labelsOf(menu(display)).find(label => label.startsWith('Filter by'))
    expect(filterLabel()).toBe('Filter by (1)')
    display.setShowGenotypes(false)
    expect(filterLabel()).toBe('Filter by...')
    display.setShowGenotypes(true)
    expect(filterLabel()).toBe('Filter by (1)')
  })

  test('genomic positions offer Genotype rows, and with none Feature height', () => {
    const off = recordsDisplayAt(FEW, 10, {}, true, {
      genotypes: { show: false },
    }).display
    expect(subMenuLabels(menu(off), 'Show')).toContain('Show genotype rows')
    expect(labelsOf(menu(off))).not.toContain('Row height')
    // the band sizes a track whose rows are hidden, so no track sizing
    expect(subMenuLabels(menu(off), 'Feature height')).toEqual([
      'Normal',
      'Compact',
      'Super-compact',
      'Collapsed',
    ])
    const noSamples = recordsDisplayAt(FEW, 10, {}, false).display
    expect(subMenuLabels(menu(noSamples), 'Feature height')).toContain(
      'When features overflow',
    )
  })

  test('rows hidden drop the rows, clustering and arrangement items', () => {
    const rows = recordsDisplayAt(FEW, 10).display
    const off = recordsDisplayAt(FEW, 10, {}, true, {
      genotypes: { show: false },
    }).display
    for (const label of ['Rows', 'Clustering', 'Edit colors/arrangement...']) {
      expect(labelsOf(menu(rows))).toContain(label)
      expect(labelsOf(menu(off))).not.toContain(label)
    }
  })

  // a phase set, a dosage and a sample color a cell, never a record
  test('with no rows Color by offers what paints a record', () => {
    const rows = recordsDisplayAt(FEW, 10).display
    const off = recordsDisplayAt(FEW, 10, {}, true, {
      genotypes: { show: false },
    }).display
    const noSamples = recordsDisplayAt(FEW, 10, {}, false).display
    expect(subMenuLabels(menu(rows), 'Color by')).toEqual(
      expect.arrayContaining(['Genotype']),
    )
    expect(
      subMenuLabels(menu(rows), 'Color by').some(l =>
        l.startsWith('Phase set'),
      ),
    ).toBe(true)
    for (const display of [off, noSamples]) {
      const labels = subMenuLabels(menu(display), 'Color by')
      expect(labels).toEqual(
        expect.arrayContaining(['Records', 'Default', 'Solid color...']),
      )
      for (const gone of ['Cells', 'Genotype', 'Samples']) {
        expect(labels).not.toContain(gone)
      }
      expect(labels.some(l => l.startsWith('Phase set'))).toBe(false)
    }
  })

  // columns lay out rows, so with none the configured columns would draw
  // nothing, and leave no way back to the rows but the Layout toggle
  test('columns configured with no rows draw the band at genomic positions', () => {
    const off = recordsDisplayAt(FEW, 10, {}, true, {
      genotypes: { show: false },
      variantLayout: 'columns',
    }).display
    const noSamples = recordsDisplayAt(FEW, 10, {}, false, {
      variantLayout: 'columns',
    }).display
    for (const display of [off, noSamples]) {
      expect(display.variantLayout).toBe('genomic')
      expect(display.topBands.reserved.records).toBeGreaterThan(0)
      expect(display.rpcProps().layout).toBe('genomic')
      expect(labelsOf(menu(display))).not.toContain('Layout')
      expect(labelsOf(menu(display))).not.toContain('Row height')
    }
    expect(subMenuLabels(menu(off), 'Show')).toContain('Show genotype rows')
    off.setShowGenotypes(true)
    expect(off.variantLayout).toBe('columns')
    expect(labelsOf(menu(off))).toContain('Layout')
  })

  test('columns offer Genotype rows, whose hiding falls back to the band', () => {
    const { display } = recordsDisplayAt(FEW, 10, {}, true, {
      variantLayout: 'columns',
    })
    expect(subMenuLabels(menu(display), 'Show')).toContain('Show genotype rows')
    display.setShowGenotypes(false)
    expect(display.atGenomicPositions).toBe(true)
    expect(display.showRecords).toBe(true)
  })

  test('hiding genotypes clears the backend it swaps out of', () => {
    const { display } = recordsDisplayAt(FEW, 10, {}, true, {
      variantLayout: 'columns',
    })
    display.setRenderError(new Error('columns backend failed'))
    display.setShowGenotypes(false)
    expect(display.renderError).toBeUndefined()
  })
})

// The track's handle aims at the height at the press plus the pointer's
// travel, each frame resizing by that target less the height drawn
function dragTrackEdge(display: LinearVariantDisplayModel, travel: number[]) {
  const start = display.height
  for (const px of travel) {
    display.resizeHeight(start + px - display.height)
  }
}

describe('the track edge with genotypes hidden', () => {
  test('resizes the band, its edge under the pointer', () => {
    const { display } = recordsDisplayAt(FEW, 10, {}, true, {
      genotypes: { show: false },
    })
    const start = display.height
    dragTrackEdge(display, [10, 20, 30])
    expect(display.height).toBe(start + 30)
    expect(display.recordsHeight).toBe(display.topBands.reserved.records)
  })

  // the band's px come out of the track once the rows are back, so the slot
  // moves with the band and the rows return at the px they left
  test('moves the slot with the band, so the rows come back at their px', () => {
    const { display } = recordsDisplayAt(FEW, 10)
    const rows = display.availableHeight
    display.setShowGenotypes(false)
    dragTrackEdge(display, [10, 20, 30])
    expect(display.configuredHeight).toBe(DEFAULT_ROWS_TRACK_HEIGHT + 30)
    display.setShowGenotypes(true)
    expect(display.availableHeight).toBe(rows)
    display.setShowGenotypes(false)
    dragTrackEdge(display, [-25])
    display.setShowGenotypes(true)
    expect(display.availableHeight).toBe(rows)
    expect(display.height).toBe(DEFAULT_ROWS_TRACK_HEIGHT + 5)
  })

  test('pushed shut on an empty window writes nothing', () => {
    const { display } = recordsDisplayAt([], 10, {}, true, {
      genotypes: { show: false },
    })
    const start = display.height
    dragTrackEdge(display, [-1, 0])
    expect(display.height).toBe(start)
    expect(display.recordsHeightWritten).toBe(false)
  })

  test('pulled open on an empty window opens at the floor', () => {
    const { display } = recordsDisplayAt([], 10, {}, true, {
      genotypes: { show: false },
    })
    const start = display.height
    dragTrackEdge(display, [3])
    expect(display.recordsHeight).toBe(MIN_RECORDS_HEIGHT)
    expect(display.height).toBe(start + MIN_RECORDS_HEIGHT)
    expect(display.configuredHeight).toBe(
      DEFAULT_ROWS_TRACK_HEIGHT + MIN_RECORDS_HEIGHT,
    )
  })

  test('a double click never shrinks the band', () => {
    const { display } = recordsDisplayAt(PILE, 1, {}, true, {
      genotypes: { show: false },
    })
    const held = display.topBands.reserved.records
    display.setCellData(recordsCellData(FEW), [0])
    expect(display.recordsStackHeight).toBeLessThan(held)
    expect(display.expandToContentHeight()).toBe(0)
    expect(display.topBands.reserved.records).toBe(held)
  })

  test('a double click opens the band to every record, the slot with it', () => {
    const { display } = recordsDisplayAt(PILE, 1, { height: 20 }, true, {
      genotypes: { show: false },
    })
    expect(display.recordsHiddenCount).toBeGreaterThan(0)
    display.expandToContentHeight()
    expect(display.recordsHiddenCount).toBe(0)
    const stack = display.recordsStackHeight
    expect(display.configuredHeight).toBe(
      DEFAULT_ROWS_TRACK_HEIGHT + stack - 20,
    )
    display.setShowGenotypes(true)
    expect(display.topBands.reserved.records).toBe(stack)
    expect(display.availableHeight).toBe(
      DEFAULT_ROWS_TRACK_HEIGHT - BAND_CHIPS_HEIGHT - 20,
    )
  })

  test('over rows resizes the track, the rows taking the change', () => {
    const { display } = recordsDisplayAt(FEW, 10)
    const band = display.topBands.reserved.records
    const rows = display.availableHeight
    dragTrackEdge(display, [10, 20, 30])
    expect(display.configuredHeight).toBe(DEFAULT_ROWS_TRACK_HEIGHT + 30)
    expect(display.topBands.reserved.records).toBe(band)
    expect(display.availableHeight).toBe(rows + 30)
  })
})

describe('the track label', () => {
  test('genotype rows take it off the plot', () => {
    expect(recordsDisplayAt(FEW, 10).display.prefersOffset).toBe(true)
  })

  test('with no samples it overlaps the records, as on a feature track', () => {
    const { display } = recordsDisplayAt(FEW, 10, {}, false)
    expect(display.prefersOffset).toBe(false)
  })

  test('record sections take it off their chips', () => {
    const { display } = recordsDisplayAt(
      FEW,
      10,
      { facet: { field: 'svType' } },
      false,
    )
    expect(display.prefersOffset).toBe(true)
  })
})

// a focus outlives hidden rows in config; with no rows its "Showing N rows"
// chip would sit over the band's own chips
test('with genotypes hidden a row focus reserves no line', () => {
  const { display } = recordsDisplayAt(FEW, 10, {}, true, {
    rows: { kept: ['S0'] },
  })
  expect(display.rowFocus).toEqual(['S0'])
  display.setShowGenotypes(false)
  expect(display.rowFocus).toBeUndefined()
  expect(display.rowsTopOffset).toBe(display.topBands.bottom)
  display.setShowGenotypes(true)
  expect(display.rowFocus).toEqual(['S0'])
})

describe('a picked color field', () => {
  // what the worker reads for the impact tiers: rs1 and rs2 HIGH, sv1
  // MODIFIER, and no alt cell painted for either
  function impactDisplayAt(rows: boolean) {
    const { display } = recordsDisplayAt(FEW, 10, {}, rows)
    display.colorByField(IMPACT_FIELD)
    const data = recordsCellData(FEW)
    display.setCellData(
      {
        ...data,
        colorRead: display.cellHueRead,
        perRegionCellData: {
          0: {
            ...data.perRegionCellData[0]!,
            colorValues: ['HIGH', 'MODIFIER'],
            featureColorValues: Uint32Array.of(1, 2, 1),
          },
        },
      },
      [0],
    )
    return display
  }

  test('with no rows keys the values the records paint', () => {
    const display = impactDisplayAt(false)
    expect(display.paintedDomain).toEqual(['HIGH', 'MODIFIER'])
    expect(
      display.colorScales.flatMap(s =>
        s.kind === 'categorical' ? s.entries.map(e => e.label) : [],
      ),
    ).toEqual(['HIGH', 'MODIFIER'])
  })

  test('over rows keys a value the band paints and no cell carries', () => {
    expect(impactDisplayAt(true).paintedDomain).toEqual(['HIGH', 'MODIFIER'])
  })

  test('with the band off keys what the cells paint', () => {
    const display = impactDisplayAt(true)
    display.setShowRecords(false)
    expect(display.paintedDomain).toEqual([])
  })
})

test('the window fit sizes the track over its rows, not a hidden-rows band', () => {
  const { display } = recordsDisplayAt(FEW, 10, {})
  expect(display.unfittedHeight).toBe(display.configuredHeight)
  display.setFitHeight(90)
  expect(display.height).toBe(90)
  // grow keeps the slot over rows, so it is cut and asks as the others do
  display.setHeightMode('grow')
  display.setFitHeight(90)
  expect(display.height).toBe(90)
  expect(display.fitTargetHeight).toBe(90)
  expect(display.unfittedHeight).toBe(display.configuredHeight)

  const { display: hidden } = recordsDisplayAt(FEW, 10, {}, true, {
    genotypes: { show: false },
  })
  expect(hidden.rowsHidden).toBe(true)
  expect(hidden.unfittedHeight).toBeUndefined()
})
