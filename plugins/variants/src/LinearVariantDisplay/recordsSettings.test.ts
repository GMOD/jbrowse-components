import { getConf } from '@jbrowse/core/configuration'
import { resolveSubMenu } from '@jbrowse/core/ui'
import {
  CHIPLESS_SECTION_GAP_PX,
  GROUP_LABEL_HEIGHT,
} from '@jbrowse/display-kit/groupLabelStyle'
import { menuSubItems } from '@jbrowse/display-test-utils'
import { getRoot, unprotect } from '@jbrowse/mobx-state-tree'
import { maxBottom } from '@jbrowse/plugin-features/band'

import { NO_RECORD_FIELD_READS } from '../shared/recordFields.ts'
import { getCachedABGR } from '../shared/variantWebglUtils.ts'
import { recordsBandSurface } from './components/RecordsBandOverlay.tsx'
import {
  KIT,
  recordsCellData,
  recordsDisplayAt,
} from './recordsBand.fixture.ts'
import { svClassColors } from './recordsSvColors.ts'

import type { LinearVariantDisplayModel } from './model.ts'
import type { BandRecord } from './recordsBand.fixture.ts'
import type { MenuItem } from '@jbrowse/core/ui'

const SECTIONED: BandRecord[] = [
  ['a', 1000, 5000, 'DEL', 'DEL', { groupKey: 'Benign' }],
  ['b', 2000, 6000, 'DEL', 'DEL', { groupKey: 'Pathogenic' }],
  ['c', 3000, 7000, 'DEL', 'DEL', { groupKey: 'Benign' }],
]

function items(display: LinearVariantDisplayModel) {
  return display.recordsLaidOutDataMap.get(0)!.flatbushItems
}

function boxHeight(display: LinearVariantDisplayModel) {
  const [item] = items(display)
  return item!.bottomPx - item!.topPx
}

function labelsOf(menu: MenuItem[]) {
  return menu.flatMap(i =>
    'label' in i && typeof i.label === 'string' ? [i.label] : [],
  )
}

function subMenuLabels(menu: MenuItem[], label: string) {
  const item = menu.find(
    i =>
      'label' in i && typeof i.label === 'string' && i.label.startsWith(label),
  )
  return item && 'subMenu' in item ? labelsOf(resolveSubMenu(item)) : []
}

describe('records.compactness and records.collapsed', () => {
  test('unset, compact over rows and normal with none', () => {
    expect(recordsDisplayAt(KIT, 51).display.recordsCompactness).toBe('compact')
    expect(
      recordsDisplayAt(KIT, 51, {}, false).display.recordsCompactness,
    ).toBe('normal')
  })

  test('collapsed packs every record onto one row with no label', () => {
    const stacked = recordsDisplayAt(KIT, 51).display
    expect(new Set(items(stacked).map(i => i.topPx)).size).toBeGreaterThan(1)
    const { display } = recordsDisplayAt(KIT, 51, { collapsed: true })
    expect(new Set(items(display).map(i => i.topPx))).toEqual(new Set([0]))
    expect(display.recordsRenderedLabels.showLabels).toBe(false)
    expect(display.topBands.reserved.records).toBeLessThan(
      stacked.topBands.reserved.records,
    )
  })

  test('a written compactness holds with no rows too', () => {
    const { display } = recordsDisplayAt(
      KIT,
      51,
      { compactness: 'superCompact' },
      false,
    )
    expect(display.recordsCompactness).toBe('superCompact')
    expect(display.recordsLayoutInputs.compactness).toBe('superCompact')
  })

  test('a top-level displayMode lifts into the records band', () => {
    const topLevel = recordsDisplayAt(KIT, 51, {}, true, {
      displayMode: 'collapsed',
    })
    expect(topLevel.display.recordsCollapsed).toBe(true)
  })
})

test('records.mark.height sizes each record body', () => {
  const bodies = (display: LinearVariantDisplayModel) =>
    items(display).map(i => i.featureHeightPx)
  const base = recordsDisplayAt(KIT, 51).display
  const tall = recordsDisplayAt(KIT, 51, { mark: { height: 20 } }).display
  // compact over rows draws the body at 0.6 of it
  expect(bodies(base)[0]).toBe(6)
  expect(bodies(tall)).toEqual(bodies(base).map(h => h * 2))
  expect(tall.topBands.reserved.records).toBeGreaterThan(
    base.topBands.reserved.records,
  )
})

describe('records.facet', () => {
  test('stacks the records in one section per value', () => {
    const { display } = recordsDisplayAt(
      SECTIONED,
      10,
      { facet: 'INFO.CLNSIG' },
      false,
    )
    expect(display.recordFieldReads.facet).toBe('INFO.CLNSIG')
    expect(display.rpcProps().recordFields.facet).toBe('INFO.CLNSIG')
    expect(display.recordsGroupSections.map(s => s.key)).toEqual([
      'Benign',
      'Pathogenic',
    ])
    const [benign, pathogenic] = display.recordsGroupSections
    const top = (id: string) => items(display).find(i => i.featureId === id)!
    expect(top('b').topPx).toBeGreaterThanOrEqual(pathogenic!.top)
    expect(top('a').topPx).toBeLessThan(pathogenic!.top)
    expect(benign!.top).toBe(0)
  })

  // a ring draws the band's canvas and none of its chips
  test('on a host drawing no chips, sections part by a gap in place of the chip row', () => {
    const { display } = recordsDisplayAt(
      SECTIONED,
      10,
      { facet: 'INFO.CLNSIG' },
      false,
    )
    const chipTops = display.recordsGroupSections.map(s => s.top)

    unprotect(getRoot(display))
    Object.defineProperty(display.host, 'showsCanvasOnly', { value: true })
    const gapTops = display.recordsGroupSections.map(s => s.top)
    expect(gapTops[0]).toBe(0)
    expect(gapTops[1]).toBe(
      chipTops[1]! - (GROUP_LABEL_HEIGHT - CHIPLESS_SECTION_GAP_PX),
    )
  })

  test('a hidden section leaves the stack, and comes back', () => {
    const { display } = recordsDisplayAt(
      SECTIONED,
      10,
      { facet: 'INFO.CLNSIG' },
      false,
    )
    display.hideRecordsGroup('Pathogenic')
    expect(display.recordsGroupSections.map(s => s.key)).toEqual(['Benign'])
    display.showAllRecordsGroups()
    expect(display.recordsGroupSections).toHaveLength(2)
  })

  // a record of a section the user hid sits unplaced by choice: the chip
  // counted it as "+N hidden", and its click raised the height to no effect
  test("a hidden section's records are not on screen or counted hidden", () => {
    const { display } = recordsDisplayAt(
      SECTIONED,
      10,
      { facet: 'INFO.CLNSIG' },
      false,
    )
    display.hideRecordsGroup('Pathogenic')
    expect([...display.recordsOnScreenIds].sort()).toEqual(['a', 'c'])
    expect(display.recordsHiddenCount).toBe(0)
  })

  test("the SV type key leaves out a hidden section's classes", () => {
    const { display } = recordsDisplayAt(
      [
        ['ins', 1000, 1001, '', 'INS', { groupKey: 'Benign' }],
        ['del', 2000, 6000, '', 'DEL', { groupKey: 'Pathogenic' }],
      ],
      10,
      { facet: 'INFO.CLNSIG' },
      false,
    )
    const keyLabels = () =>
      display.colorScales.flatMap(s =>
        s.id === 'records' && s.kind === 'categorical'
          ? s.entries.map(e => e.label)
          : [],
      )
    expect(keyLabels()).toContain('Deletion')
    display.hideRecordsGroup('Pathogenic')
    expect(keyLabels()).not.toContain('Deletion')
    expect(keyLabels()).toContain('Insertion')
  })

  test('Sections... lists every record section bare, a hidden one included', () => {
    const ungrouped = recordsDisplayAt(SECTIONED, 10, {}, false).display
    expect(labelsOf(ungrouped.trackMenuItems())).not.toContain('Sections...')
    const { display } = recordsDisplayAt(
      SECTIONED,
      10,
      { facet: 'INFO.CLNSIG' },
      false,
    )
    display.hideRecordsGroup('Pathogenic')
    expect(display.recordsKnownSections).toEqual([
      { key: 'Benign', label: 'Benign' },
      { key: 'Pathogenic', label: 'Pathogenic' },
    ])
    expect(labelsOf(display.trackMenuItems())).toContain('Sections...')
    display.setRecordsHiddenGroups(['Benign'])
    expect(display.recordsGroupSections.map(s => s.key)).toEqual(['Pathogenic'])
  })

  test('a hidden list or order written with no field holds nothing back', () => {
    const { display } = recordsDisplayAt(
      SECTIONED,
      10,
      { facet: { hidden: ['Benign'] } },
      false,
    )
    expect(display.recordsHiddenGroups.size).toBe(0)
    expect(subMenuLabels(display.trackMenuItems(), 'Show')).not.toContain(
      'Show 1 hidden group',
    )
    display.setRecordsFacetSort(['Pathogenic', 'Benign'])
    expect(getConf(display, ['records', 'facet', 'sort'])).toEqual([])
  })

  test('is not the sample facet', () => {
    const { display } = recordsDisplayAt(SECTIONED, 10, {}, false)
    display.recordsFacetByField('INFO.CLNSIG')
    expect(display.recordsFacet?.field).toBe('INFO.CLNSIG')
    expect(display.facet).toBeUndefined()
    display.recordsFacetByField('')
    expect(display.recordsFacet).toBeUndefined()
    expect(display.recordsGroupSections).toEqual([])
  })

  test('a pinned section order resets from beside Group by, as on a feature track', () => {
    const { display } = recordsDisplayAt(SECTIONED, 10, {}, false)
    display.recordsFacetByField('INFO.CLNSIG')
    display.setRecordsFacetSort(['Pathogenic', 'Benign'])
    const menu = display.trackMenuItems()
    expect(labelsOf(menu)).toContain('Reset section order')
    expect(subMenuLabels(menu, 'Show')).not.toContain('Reset section order')
  })
})

describe('records.tooltip.field', () => {
  function hoverLine(display: LinearVariantDisplayModel) {
    const item = items(display).find(i => i.featureId === 'a')!
    const { bpPerPx, offsetPx } = display.view
    const x = ((item.startBp + item.endBp) / 2 - offsetPx * bpPerPx) / bpPerPx
    const y = (item.topPx + item.bottomPx) / 2
    return recordsBandSurface(display).getHit(x, y)!.fields.featureName
  }

  test('left at the default, the worker reads nothing and the line is the name', () => {
    const { display } = recordsDisplayAt(SECTIONED, 10, {}, false)
    expect(display.rpcProps().recordFields).toEqual(NO_RECORD_FIELD_READS)
    expect(hoverLine(display)).toBe('a')
  })

  test('a field is the worker read the line shows', () => {
    const records: BandRecord[] = [
      ['a', 1000, 5000, 'DEL', 'DEL', { tooltip: 'Pathogenic' }],
    ]
    const { display } = recordsDisplayAt(
      records,
      10,
      { tooltip: 'INFO.CLNSIG' },
      false,
    )
    expect(display.rpcProps().recordFields.tooltip).toBe('INFO.CLNSIG')
    expect(hoverLine(display)).toBe('Pathogenic')
  })
})

describe('the record menus', () => {
  test('with no rows, the label parts, Feature height and Group by', () => {
    const { display } = recordsDisplayAt(KIT, 51, {}, false)
    const menu = display.trackMenuItems()
    expect(subMenuLabels(menu, 'Show')).toEqual(
      expect.arrayContaining(['Show names', 'Show descriptions']),
    )
    expect(subMenuLabels(menu, 'Group by')).toEqual(['None', 'Field...'])
    display.setRecordsLabelShow('description', false)
    expect(display.recordsLabels.description).toBe('')
    display.setRecordsCollapsed(true)
    expect(display.recordsCollapsed).toBe(true)
  })

  test('over rows, Row height is the one height menu, drawn band or not', () => {
    for (const records of [{ show: false }, {}]) {
      const menu = recordsDisplayAt(KIT, 51, records).display.trackMenuItems()
      expect(labelsOf(menu)).toContain('Row height')
      expect(labelsOf(menu)).not.toContain('Feature height')
      expect(subMenuLabels(menu, 'Show')).not.toContain('Show names')
    }
  })

  describe('a ticked label the band is not drawing says why', () => {
    const showItems = (display: LinearVariantDisplayModel) =>
      subMenuLabels(display.trackMenuItems(), 'Show').filter(
        label =>
          label.startsWith('Show names') ||
          label.startsWith('Show descriptions'),
      )

    test('over hidden rows the one label line carries the description', () => {
      const { display } = recordsDisplayAt(KIT, 51, {}, true, {
        genotypes: { show: false },
      })
      expect(display.recordsOnly).toBe(false)
      expect(display.drawsGenotypeRows).toBe(false)
      expect(display.recordsRenderedLabels.showLabels).toBe(true)
      expect(showItems(display)).toEqual(['Show names', 'Show descriptions'])
    })

    test('past the description density, hidden at this zoom', () => {
      const dense: BandRecord[] = Array.from({ length: 300 }, (_, i) => [
        `d${i}`,
        100 + i * 10,
        101 + i * 10,
        'A -> G',
        '',
      ])
      const { display } = recordsDisplayAt(dense, 10, {}, false, {
        heightMode: 'fixed',
      })
      expect(showItems(display)).toEqual([
        'Show names',
        'Show descriptions — hidden at this zoom',
      ])
    })

    test('where the fit ladder dropped them, hidden to fit', () => {
      const pile: BandRecord[] = Array.from({ length: 40 }, (_, i) => [
        `p${i}`,
        100,
        1500 + i,
        '<DEL>',
        'DEL',
      ])
      const { display } = recordsDisplayAt(pile, 1, {}, false)
      expect(display.recordsFitStage.showDescriptions).toBe(false)
      expect(showItems(display)).toEqual([
        'Show names — hidden to fit',
        'Show descriptions — hidden to fit',
      ])
    })

    test('over hidden rows the dropped label line hides both', () => {
      const pile: BandRecord[] = Array.from({ length: 40 }, (_, i) => [
        `p${i}`,
        100,
        1500 + i,
        '<DEL>',
        'DEL',
      ])
      const { display } = recordsDisplayAt(pile, 1, {}, true, {
        genotypes: { show: false },
      })
      expect(display.recordsOnly).toBe(false)
      expect(showItems(display)).toEqual([
        'Show names — hidden to fit',
        'Show descriptions — hidden to fit',
      ])
    })
  })

  test('records.facet hides from the sample Group by over rows', () => {
    const { display } = recordsDisplayAt(KIT, 51, { facet: 'INFO.CLNSIG' })
    expect(subMenuLabels(display.trackMenuItems(), 'Group by')).not.toContain(
      'Field...',
    )
  })
})

test('maxBottom of a collapsed band is one row', () => {
  const { display } = recordsDisplayAt(KIT, 51, { collapsed: true })
  expect(maxBottom(display.recordsLaidOutDataMap)).toBe(boxHeight(display))
})

describe('encoding.color phaseSet', () => {
  const svTypes: BandRecord[] = [
    ['del', 100, 5000, '', 'DEL'],
    ['ins', 9000, 9001, '', 'INS'],
  ]

  test('a record holds no phase set, so it keeps its SV type color and key', () => {
    const { display } = recordsDisplayAt(svTypes, 51, {}, true, {
      rows: { field: 'haplotype' },
      encoding: { color: 'phaseSet' },
    })
    const featureInfo = display.cellData!.perRegionCellData[0]!.featureInfo
    expect([...display.regionRecordColors.get(0)!]).toEqual([
      ...svClassColors(featureInfo),
    ])
    const key = display.colorScales.find(s => s.id === 'records')
    expect(key?.kind === 'categorical' && key.entries.length).toBe(2)
  })

  test('with no rows drawn the key names the records alone, not a genotype or phase set', () => {
    const { display } = recordsDisplayAt(svTypes, 51, {}, false, {
      encoding: { color: 'phaseSet' },
    })
    expect(display.cellColorKeyed).toBe(false)
    expect(display.colorScales.map(s => s.id)).toEqual(['records'])
  })

  test('with no rows drawn a record field still keys the values the records paint', () => {
    const { display } = recordsDisplayAt(svTypes, 51, {}, false, {
      encoding: { color: 'INFO.CLNSIG' },
    })
    expect(display.cellColorKeyed).toBe(true)
  })

  test('a record field paints the records as it paints the cells', () => {
    const { display } = recordsDisplayAt(svTypes, 51, {}, true, {
      encoding: { color: 'INFO.CLNSIG' },
    })
    expect(display.recordsColorBySvClass).toBe(false)
    expect(display.colorScales.find(s => s.id === 'records')).toBeUndefined()
  })
})

describe('encoding.color identity', () => {
  const identity = {
    value: "jexl:get(feature,'INFO').COLOR",
    scale: {
      type: 'identity',
      domain: ['#d73027', '#4575b4'],
      names: ['Pathogenic', 'Benign'],
    },
  }

  test('paints the callback and keys the colors the domain names', () => {
    const { display } = recordsDisplayAt(KIT, 51, {}, true, {
      encoding: { color: identity },
    })
    expect(display.cellHueRead).toBe(identity.value)
    const key = display.colorScales.find(s => s.id === 'identity')
    expect(
      key?.kind === 'categorical' && key.entries.map(e => [e.label, e.color]),
    ).toEqual(
      expect.arrayContaining([
        ['Pathogenic', '#d73027'],
        ['Benign', '#4575b4'],
      ]),
    )
  })

  test("paints a field's CSS colors and keys the colors the domain names", () => {
    const { display } = recordsDisplayAt(KIT, 51, {}, true, {
      encoding: {
        color: { ...identity, value: undefined, field: 'INFO.COLOR' },
      },
    })
    expect(display.cellHueRead).toEqual({ field: 'INFO.COLOR' })
    expect(display.cellHue.hueOf?.('#d73027')).toBe('#d73027')
    expect(display.cellHue.hueOf?.('')).toBeUndefined()
    const key = display.colorScales.find(s => s.id === 'identity')
    expect(
      key?.kind === 'categorical' && key.entries.map(e => [e.label, e.color]),
    ).toEqual(expect.arrayContaining([['Pathogenic', '#d73027']]))
  })

  test('a field paints over a callback or constant beside it', () => {
    for (const value of [identity.value, 'green']) {
      const { display } = recordsDisplayAt(KIT, 51, {}, true, {
        encoding: { color: { ...identity, value, field: 'INFO.COLOR' } },
      })
      expect(display.cellHueRead).toEqual({ field: 'INFO.COLOR' })
      expect(display.colorEncoding).toBeUndefined()
      expect(display.colorScales.some(s => s.id === 'identity')).toBe(true)
    }
  })

  test('a callback with no identity scale keys nothing', () => {
    const { display } = recordsDisplayAt(KIT, 51, {}, true, {
      encoding: { color: { value: identity.value } },
    })
    expect(display.colorScales.find(s => s.id === 'identity')).toBeUndefined()
  })

  describe('a field read off the records', () => {
    const svTypes: BandRecord[] = [
      ['del', 100, 5000, '', 'DEL'],
      ['ins', 9000, 9001, '', 'INS'],
    ]
    const fieldIdentity = { ...identity, value: undefined, field: 'INFO.COLOR' }

    // what the worker reads off INFO.COLOR: del red, ins blue
    function identityDisplayAt(rows: boolean) {
      const { display } = recordsDisplayAt(svTypes, 51, {}, rows, {
        encoding: { color: fieldIdentity },
      })
      const data = recordsCellData(svTypes)
      display.setCellData(
        {
          ...data,
          colorRead: display.cellHueRead,
          perRegionCellData: {
            0: {
              ...data.perRegionCellData[0]!,
              colorValues: ['#d73027', '#4575b4'],
              featureColorValues: Uint32Array.of(1, 2),
            },
          },
        },
        [0],
      )
      return display
    }

    function colorByTicks(display: LinearVariantDisplayModel) {
      const items = menuSubItems(display.trackMenuItems(), 'Color by')
      return items.flatMap(i =>
        'checked' in i && i.checked && 'label' in i ? [i.label] : [],
      )
    }

    test('over rows the records paint the colors the field holds, with no SV type key', () => {
      const display = identityDisplayAt(true)
      expect([...display.regionRecordColors.get(0)!]).toEqual([
        getCachedABGR('#d73027'),
        getCachedABGR('#4575b4'),
      ])
      expect(display.colorScales.find(s => s.id === 'records')).toBeUndefined()
    })

    test('with no rows drawn the records paint the colors and the key names them', () => {
      const display = identityDisplayAt(false)
      expect([...display.regionRecordColors.get(0)!]).toEqual([
        getCachedABGR('#d73027'),
        getCachedABGR('#4575b4'),
      ])
      expect(display.colorScales.map(s => s.id)).toEqual(['identity'])
    })

    test('the Color by menu ticks Field..., not the default', () => {
      for (const rows of [true, false]) {
        expect(colorByTicks(identityDisplayAt(rows))).toContain('Field...')
        expect(colorByTicks(identityDisplayAt(rows))).not.toContain(
          rows ? 'Genotype' : 'Default',
        )
      }
    })
  })
})

// over rows a record's description rides its name's one line, so hiding the
// names alone still letters the band; with no rows each kind is its own line
describe('the description over rows rides the one label line', () => {
  const FEW: BandRecord[] = [['sv1', 2000, 9000, '<DEL> 7Kbp', 'DEL']]
  const namesOff = { labels: { name: { show: false } } }

  test('over rows, the line still draws', () => {
    const display = recordsDisplayAt(FEW, 10, namesOff).display
    expect(display.recordsRenderedLabels).toMatchObject({
      showLabels: true,
      showDescriptions: false,
    })
  })

  test('with no rows, the description line alone draws', () => {
    const display = recordsDisplayAt(FEW, 10, namesOff, false).display
    expect(display.recordsRenderedLabels).toMatchObject({
      showLabels: false,
      showDescriptions: true,
    })
  })
})
