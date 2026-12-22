import { getConf } from '@jbrowse/core/configuration'
import {
  CHIPLESS_SECTION_GAP_PX,
  GROUP_LABEL_HEIGHT,
} from '@jbrowse/display-kit/groupLabelStyle'
import { clickMenuItem, menuSubItems } from '@jbrowse/display-test-utils'
import { getRoot, unprotect } from '@jbrowse/mobx-state-tree'

import {
  makeFeatureData,
  makeFlatbushItem,
} from '../RenderFeatureDataRPC/testUtils.ts'
import { createLoadedDisplay, createTestEnvironment } from './testEnv.ts'

import type { MenuItem } from '@jbrowse/core/ui'

const ctgA = { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 10_000 }

function strandedRegionData() {
  const features = [
    { featureId: 'fwd', strand: 1, groupKey: 'protein_coding' },
    { featureId: 'rev', strand: -1, groupKey: 'lncRNA' },
  ]
  return makeFeatureData({
    flatbushItems: features.map(f =>
      makeFlatbushItem({
        ...f,
        startBp: 100,
        endBp: 500,
        bottomPx: 20,
        featureHeightPx: 20,
      }),
    ),
    rectPositions: new Uint32Array(features.flatMap(() => [100, 500])),
    rectYs: new Float32Array(features.length),
    rectHeights: new Float32Array(features.map(() => 20)),
    rectColors: new Uint32Array(features.length),
    rectStrands: new Float32Array(features.map(f => f.strand)),
    rectDensityFade: new Uint32Array(features.length),
    rectFeatureIndices: new Uint32Array(features.map((_, i) => i)),
    featureCount: features.length,
  })
}

test('grouping by strand stacks two labelled sections', () => {
  const { display } = createLoadedDisplay({
    regions: [{ data: strandedRegionData() }],
  })
  expect(display.groupSections).toEqual([])
  expect(display.showsGroupLabels).toBe(false)

  display.facetByField('strand')
  expect(display.facet).toEqual({ field: 'strand', sort: [] })
  expect(display.knownSections.map(s => s.label)).toEqual([
    'Forward strand',
    'Reverse strand',
  ])
  expect(display.groupSections.map(s => [s.key, s.label, s.top])).toEqual([
    ['1', 'Forward strand', 0],
    ['-1', 'Reverse strand', expect.any(Number)],
  ])
  expect(display.groupSections[1]!.top).toBeGreaterThan(GROUP_LABEL_HEIGHT)
  expect(display.showsGroupLabels).toBe(true)

  display.facetByField('')
  expect(display.groupSections).toEqual([])
})

test('on a host drawing no chips, sections part by a gap in place of the chip row', () => {
  const { display } = createLoadedDisplay({
    regions: [{ data: strandedRegionData() }],
  })
  display.facetByField('strand')
  const chipTops = display.groupSections.map(s => s.top)

  unprotect(getRoot(display))
  Object.defineProperty(display.host, 'showsCanvasOnly', { value: true })
  const gapTops = display.groupSections.map(s => s.top)
  expect(gapTops[0]).toBe(0)
  expect(gapTops[1]).toBe(
    chipTops[1]! - (GROUP_LABEL_HEIGHT - CHIPLESS_SECTION_GAP_PX),
  )
})

test('a strand domain reorders the strands', () => {
  const { display } = createLoadedDisplay({
    regions: [{ data: strandedRegionData() }],
  })
  display.applyPlot({ facet: { field: 'strand', sort: ['-1'] } })
  expect(display.groupSections.map(s => s.key)).toEqual(['-1', '1'])
})

test('re-picking the field already grouping keeps its section order', () => {
  const { display } = createLoadedDisplay({
    regions: [{ data: strandedRegionData() }],
  })
  display.applyPlot({ facet: { field: 'strand', sort: ['-1'] } })
  display.facetByField('strand')
  expect(display.groupSections.map(s => s.key)).toEqual(['-1', '1'])
  display.facetByField('biotype')
  display.facetByField('strand')
  expect(display.groupSections.map(s => s.key)).toEqual(['1', '-1'])
})

test('an attribute grouping names its sections by value', () => {
  const { display } = createLoadedDisplay({
    regions: [{ data: strandedRegionData() }],
  })
  display.facetByField('biotype')
  expect(display.groupSections.map(s => s.label)).toEqual([
    'biotype: lncRNA',
    'biotype: protein_coding',
  ])
  expect(display.rpcProps().displayConfig.facetField).toBe('biotype')
})

test('a jexl: facet field reaches the worker as written', () => {
  const { display } = createLoadedDisplay({
    regions: [{ data: strandedRegionData() }],
  })
  const field = "jexl:get(feature,'type')"
  display.facetByField(field)
  expect(display.facet).toEqual({ field, sort: [] })
  expect(display.groupKeySpace).toBe(field)
  expect(display.rpcProps().displayConfig.facetField).toBe(field)
})

test('hiding a section is per key and drops with the grouping', () => {
  const { display } = createLoadedDisplay({
    regions: [{ data: strandedRegionData() }],
  })
  display.facetByField('strand')

  display.hideGroup('1')
  expect(display.groupSections.map(s => s.key)).toEqual(['-1'])
  expect(display.truncatedFeatureCount).toBe(0)
  // the breakpoint split view draws a connection to what this returns, so a
  // feature sitting unplaced off the display answers nothing
  expect(display.searchFeatureByID('fwd')).toBeUndefined()
  expect(display.searchFeatureByID('rev')).toBeDefined()
  expect(labelsOf(menuSubItems(display.trackMenuItems(), 'Show'))).toContain(
    'Show 1 hidden group',
  )

  display.facetByField('biotype')
  expect(display.hiddenGroups.size).toBe(0)
  expect(display.groupSections).toHaveLength(2)
})

test('a grouped track offsets its track label before any data lands', () => {
  const { createDisplay } = createTestEnvironment()
  const { display } = createDisplay()
  expect(display.prefersOffset).toBe(false)
  display.facetByField('strand')
  expect(display.groupSections).toEqual([])
  expect(display.prefersOffset).toBe(true)
})

test('grouping with its color writes the grouping color, and unticking takes it back', () => {
  const { createDisplay } = createTestEnvironment()
  const { display } = createDisplay()
  display.applyGroupBy('strand', true)
  expect(display.colorByMode).toBe('strand')

  display.applyGroupBy('biotype', true)
  expect(display.colorByAttribute).toBe('biotype')

  display.applyGroupBy('biotype', false)
  expect(display.colorByMode).toBe('default')

  display.applyPlot({
    encoding: { color: { field: 'biotype', scale: { domain: ['b', 'a'] } } },
  })
  display.applyGroupBy('biotype', false)
  expect(display.colorByMode).toBe('default')

  display.applyGroupBy('strand', true)
  display.applyGroupBy(undefined, false)
  expect(display.colorByMode).toBe('default')
})

// The alignments display's rule too (model.coupling.test.ts)
test('regrouping without the color keeps a color by the field left', () => {
  const { createDisplay } = createTestEnvironment()
  const { display } = createDisplay()
  display.applyGroupBy('strand', true)
  display.applyGroupBy('biotype', false)
  expect(display.facet?.field).toBe('biotype')
  expect(display.colorByMode).toBe('strand')
})

test('a color picked by hand survives regrouping without the color', () => {
  const { createDisplay } = createTestEnvironment()
  const { display } = createDisplay()
  display.setColorValue('purple')
  display.applyGroupBy('strand', false)
  display.applyGroupBy(undefined, false)
  expect(display.featureColor).toBe('purple')
})

test('unticking the grouping color returns to the color picked by hand', () => {
  const { createDisplay } = createTestEnvironment()
  const { display } = createDisplay()
  display.setColorValue('purple')
  display.applyGroupBy('strand', true)
  expect(display.colorByMode).toBe('strand')
  display.applyGroupBy('strand', false)
  expect(display.colorByMode).toBe('solid')
  expect(display.colorEncoding).toBe('purple')
})

test('reordering the sections keeps the hidden ones hidden', () => {
  const { display } = createLoadedDisplay({
    regions: [{ data: strandedRegionData() }],
  })
  display.facetByField('biotype')
  display.hideGroup('lncRNA')
  display.setFacetSort(['protein_coding'])
  expect(display.hiddenGroups.size).toBe(1)
  expect(display.groupSections.map(s => s.key)).toEqual(['protein_coding'])
})

function labelsOf(items: MenuItem[]) {
  return items.map(i => ('label' in i ? i.label : undefined))
}

test('Group by is a radio submenu: strand picks directly, attribute names its field', () => {
  const { createDisplay } = createTestEnvironment()
  const { display } = createDisplay()
  const rows = () => menuSubItems(display.trackMenuItems(), 'Group by')
  expect(labelsOf(rows())).toEqual(['None', 'Strand', 'Attribute...'])
  clickMenuItem(rows(), 'Strand')
  expect(display.facet?.field).toBe('strand')
  expect(display.colorByMode).toBe('strand')
  display.facetByField('biotype')
  expect(rows().map(i => ('checked' in i ? i.checked : undefined))).toEqual([
    false,
    false,
    true,
  ])
  expect(labelsOf(rows())[2]).toBe('Attribute...')
  clickMenuItem(rows(), 'None')
  expect(display.facet).toBeUndefined()
})

test('no Sections row; the reset sits beside Group by once the order is pinned, not in Show', () => {
  const { display } = createLoadedDisplay({
    regions: [{ data: strandedRegionData() }],
  })
  display.facetByField('biotype')
  expect(labelsOf(display.trackMenuItems())).not.toContain('Sections')
  expect(labelsOf(display.trackMenuItems())).not.toContain(
    'Reset section order',
  )
  display.applyPlot({
    facet: { field: 'biotype', sort: ['protein_coding', 'lncRNA'] },
  })
  expect(display.groupSections.map(s => s.key)).toEqual([
    'protein_coding',
    'lncRNA',
  ])
  expect(
    labelsOf(menuSubItems(display.trackMenuItems(), 'Show')),
  ).not.toContain('Reset section order')
  expect(labelsOf(display.trackMenuItems())).toContain('Reset section order')
  clickMenuItem(display.trackMenuItems(), 'Reset section order')
  expect(getConf(display, ['facet', 'sort'])).toEqual([])
  expect(display.plot.facet).toEqual({ field: 'biotype' })
})

test('re-picking the same field from the dialog keeps a curated domain', () => {
  const { createDisplay } = createTestEnvironment()
  const { display } = createDisplay()
  display.applyDisplaySettings({
    facet: { field: 'biotype', sort: ['lncRNA'] },
  })
  display.applyGroupBy('biotype', true)
  expect(display.facet?.sort).toEqual(['lncRNA'])
  display.applyGroupBy('gene_type', true)
  expect(display.facet).toEqual({ field: 'gene_type', sort: [] })
})

// The hidden sections are config, so a session and a share link carry them,
// and hiding one refetches nothing.
test('a hidden section is written to the facet and costs no fetch', () => {
  const { display } = createLoadedDisplay({
    regions: [{ data: strandedRegionData() }],
  })
  display.facetByField('biotype')
  const before = display.rpcProps()
  display.hideGroup('lncRNA')
  expect(display.plot.facet).toEqual({ field: 'biotype', hidden: ['lncRNA'] })
  expect(display.rpcProps()).toEqual(before)
  display.applyGroupBy('biotype', false)
  expect(display.hiddenGroups.size).toBe(1)
  display.applyGroupBy('strand', false)
  expect(display.hiddenGroups.size).toBe(0)
  expect(display.plot.facet).toEqual({ field: 'strand' })
})

test('Sections... is offered once a grouped track has sections, headed by its field', () => {
  const { display } = createLoadedDisplay({
    regions: [{ data: strandedRegionData() }],
  })
  expect(labelsOf(display.trackMenuItems())).not.toContain('Sections...')
  display.facetByField('biotype')
  expect(labelsOf(display.trackMenuItems())).toContain('Sections...')
  expect(display.sectionsHeading).toBe('Biotype')
})

test('the known sections are the fetched ones, hidden or not, and the ones the facet names, in stacking order', () => {
  const { createDisplay } = createTestEnvironment()
  const { display } = createDisplay()
  expect(display.knownSections).toEqual([])
  display.setRpcData(0, strandedRegionData(), ctgA)
  display.applyPlot({
    facet: { field: 'biotype', sort: ['snRNA', 'lncRNA'], hidden: ['tRNA'] },
  })
  display.hideGroup('protein_coding')
  expect(display.knownSections.map(s => s.key)).toEqual([
    'snRNA',
    'lncRNA',
    'protein_coding',
    'tRNA',
  ])
  expect(display.knownSections[2]).toEqual({
    key: 'protein_coding',
    label: 'protein_coding',
  })
})

describe('a fitted track squeezes over the sections in view', () => {
  // On screen, one row in section a and 30 in b; off screen, one row in each
  // section of `offscreen`. Sections stack by key.
  function fitOver(offscreen: string[]) {
    const features = [
      {
        featureId: 'vis-first',
        groupKey: 'a',
        startBp: 120_000,
        endBp: 160_000,
      },
      ...Array.from({ length: 30 }, (_, i) => ({
        featureId: `vis${i}`,
        groupKey: 'b',
        startBp: 120_000,
        endBp: 160_000,
      })),
      ...offscreen.map(groupKey => ({
        featureId: `off-${groupKey}`,
        groupKey,
        startBp: 62_000,
        endBp: 98_000,
      })),
    ]
    const { createDisplay } = createTestEnvironment()
    const { display, view } = createDisplay()
    view.setDisplayedRegions([
      { assemblyName: 'volvox', start: 0, end: 400_000, refName: 'ctgA' },
    ])
    view.zoomTo(100)
    view.scrollTo(1000)
    display.facetByField('biotype')
    display.setRpcData(
      0,
      makeFeatureData({
        flatbushItems: features.map(f =>
          makeFlatbushItem({ ...f, bottomPx: 20, featureHeightPx: 20 }),
        ),
        rectPositions: new Uint32Array(
          features.flatMap(f => [f.startBp, f.endBp]),
        ),
        rectYs: new Float32Array(features.length),
        rectHeights: new Float32Array(features.map(() => 20)),
        rectColors: new Uint32Array(features.length),
        rectStrands: new Float32Array(features.length),
        rectDensityFade: new Uint32Array(features.length),
        rectFeatureIndices: new Uint32Array(features.map((_, i) => i)),
      }),
      { assemblyName: 'volvox', refName: 'ctgA', start: 60_000, end: 220_000 },
    )
    view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
    display.setHeightMode('fit')
    display.setHeight(150)
    const drawnBottom = Math.max(
      ...[...display.laidOutDataMap.values()].flatMap(d =>
        d.flatbushItems
          .filter(i => i.featureId.startsWith('vis'))
          .map(i => i.bottomPx),
      ),
    )
    return { display, drawnBottom }
  }

  test('sections stacked below everything on screen cost it no height', () => {
    const alone = fitOver([])
    const { display, drawnBottom } = fitOver(['c', 'd', 'e', 'f', 'g', 'h'])
    expect(display.fitScale).toBe(alone.display.fitScale)
    expect(display.fitScale).toBeGreaterThan(display.fitMinScale)
    expect(drawnBottom).toBeCloseTo(150)
    expect(display.maxY).toBeCloseTo(drawnBottom)
    expect(display.hasOverflow).toBe(false)
  })

  test('an off-screen section between two in view keeps its chip row', () => {
    const { display, drawnBottom } = fitOver(['aa', 'c', 'd'])
    expect(display.fitStage.fixedHeight).toBe(3 * GROUP_LABEL_HEIGHT)
    expect(display.fitScale).toBeGreaterThan(display.fitMinScale)
    expect(drawnBottom).toBeCloseTo(150)
    expect(display.maxY).toBeCloseTo(drawnBottom)
    expect(display.hasOverflow).toBe(false)
  })
})
