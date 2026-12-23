import { readConfObject } from '@jbrowse/core/configuration'
import { findMenuItem } from '@jbrowse/display-test-utils'
import { ROW_COLOR_SCALE_ID } from '@jbrowse/tree-sidebar'

import { encodeWiggleRegions } from '../shared/buildSourceRenderData.ts'
import { roleLabel } from '../shared/wiggleRowGroups.ts'
import { findWiggleHit } from './components/findHit.ts'
import { createLoadedDisplay, makeSource } from './testEnv.ts'

import type { MenuItem } from '@jbrowse/core/ui'
import type { CategoricalScale, ColorScale } from '@jbrowse/core/ui/colorScale'
import type { WiggleSourceData } from '@jbrowse/wiggle-core'

// The Fiber-seq shape: two cell lines, a haplotype pair each, the pair
// colored alike across cell lines.
const HAPS = [
  { name: 'GM12878 Hap1', group: 'GM12878', color: 'rgb(0,114,178)' },
  { name: 'GM12878 Hap2', group: 'GM12878', color: 'rgb(213,94,0)' },
  { name: 'K562 Hap1', group: 'K562', color: 'rgb(0,114,178)' },
  { name: 'K562 Hap2', group: 'K562', color: 'rgb(213,94,0)' },
]

function scored(name: string, score: number): WiggleSourceData {
  return {
    ...makeSource(name),
    featurePositions: new Uint32Array([0, 100]),
    featureScores: new Float32Array([score]),
    featureMinScores: new Float32Array([score]),
    featureMaxScores: new Float32Array([score]),
    numFeatures: 1,
  }
}

function makeDisplay(
  rows: Record<string, unknown> = { field: 'group' },
  sources: readonly { name: string; group?: string; color?: string }[] = HAPS,
) {
  const { display, view } = createLoadedDisplay({
    config: { rows },
    regions: [
      {
        sources: sources.map((source, i) => ({
          ...scored(source.name, i + 1),
          ...source,
        })),
      },
    ],
  })
  return { display, view }
}

function offersClustering(display: { trackMenuItems: () => MenuItem[] }) {
  return display
    .trackMenuItems()
    .some(item => 'label' in item && /cluster/i.test(String(item.label)))
}

function rowKeyOf(scales: ColorScale[]) {
  return scales.find(
    (scale): scale is CategoricalScale =>
      scale.kind === 'categorical' && scale.id === ROW_COLOR_SCALE_ID,
  )
}

const labelsOf = (item: MenuItem | undefined) =>
  item && 'subMenu' in item && Array.isArray(item.subMenu)
    ? item.subMenu.map(i => ('label' in i ? i.label : undefined))
    : []

describe('rows: { field: "group" }', () => {
  it('draws a row per value, each holding its sources', () => {
    const { display } = makeDisplay()
    expect(display.isGroupedRows).toBe(true)
    expect(display.numRows).toBe(2)
    expect(display.drawnRows).toHaveLength(4)
    expect(display.effectiveRowHeight).toBe(display.rowsHeight / 2)
    expect(display.markSources.map(s => [s.name, s.row])).toEqual([
      ['GM12878 Hap1', 0],
      ['GM12878 Hap2', 0],
      ['K562 Hap1', 1],
      ['K562 Hap2', 1],
    ])
  })

  it('labels each row by its value, and the sidebar the export draws too', () => {
    const { display } = makeDisplay()
    expect(display.labelledRows.map(r => r.label)).toEqual(['GM12878', 'K562'])
    expect(display.drawsRowLabels).toBe(true)
    expect(display.sidebarPanel.rows.map(r => r.name)).toEqual([
      'GM12878',
      'K562',
    ])
  })

  it('relabels a row by its value through rows.labels', () => {
    const { display } = makeDisplay({
      field: 'group',
      labels: { K562: 'K-562 (CML)' },
    })
    expect(display.labelledRows.map(r => r.label)).toEqual([
      'GM12878',
      'K-562 (CML)',
    ])
  })

  it('orders the rows by a rows.sort of values', () => {
    const { display } = makeDisplay({ field: 'group', sort: ['K562'] })
    expect(display.labelledRows.map(r => r.name)).toEqual(['K562', 'GM12878'])
    expect(display.markSources.find(s => s.name === 'K562 Hap2')?.row).toBe(0)
  })

  it('moves a row with its sources when the subtracks are reordered', () => {
    const { display } = makeDisplay()
    display.setRowOrder([{ name: 'K562 Hap2' }])
    expect(display.labelledRows.map(r => r.name)).toEqual(['K562', 'GM12878'])
  })

  it('keeps each source its own color inside its row, keyed by name', () => {
    const { display } = makeDisplay()
    expect(display.sharesPanel).toBe(true)
    expect(display.markSources.map(s => s.color)).toEqual(
      HAPS.map(h => h.color),
    )
    const [key] = display.rowColorScales
    expect(key?.entries.map(e => e.label)).toEqual(HAPS.map(h => h.name))
  })

  it('draws a row label bar only where rows.color names a field', () => {
    const uncolored = [
      { name: 'A1', group: 'A' },
      { name: 'B1', group: 'B' },
      { name: 'B2', group: 'B' },
    ]
    const bars = (rows: Record<string, unknown>) =>
      makeDisplay(rows, uncolored).display.labelledRows.map(r => r.rowColor)
    expect(bars({ field: 'group' })).toEqual([undefined, undefined])
    expect(
      bars({ field: 'group', color: { field: 'group' } }).every(
        color => typeof color === 'string' && color !== '',
      ),
    ).toBe(true)
  })

  // The Fiber-seq sets repeat one role per cell line, so the key names each
  // role once rather than every subtrack.
  it('keys each subtrack role once, its row value taken off the name', () => {
    const { display } = makeDisplay()
    const key = rowKeyOf(display.colorScales)
    expect(key?.entries.map(e => [e.label, e.color, e.values])).toEqual([
      ['Hap1', HAPS[0]!.color, ['GM12878 Hap1', 'K562 Hap1']],
      ['Hap2', HAPS[1]!.color, ['GM12878 Hap2', 'K562 Hap2']],
    ])
  })

  it('keys thresholds once each, punctuation inside a role kept', () => {
    const cuts = ['All', 'p < 0.01', 'p < 0.001', 'p < 0.0001']
    const grey = ['#999', '#fbb', '#f66', '#f00']
    const { display } = makeDisplay(
      { field: 'group' },
      ['GM12878', 'K562'].flatMap(group =>
        cuts.map((cut, i) => ({
          name: `${group} ${cut}`,
          group,
          color: grey[i]!,
        })),
      ),
    )
    expect(rowKeyOf(display.colorScales)?.entries.map(e => e.label)).toEqual(
      cuts,
    )
  })

  it('keys every subtrack where one role would take two colors', () => {
    const { display } = makeDisplay(
      { field: 'group' },
      HAPS.map((h, i) => (i === 3 ? { ...h, color: '#0f0' } : h)),
    )
    expect(rowKeyOf(display.colorScales)?.entries.map(e => e.label)).toEqual(
      HAPS.map(h => h.name),
    )
  })

  it('keys every subtrack where a name is only its row value', () => {
    const { display } = makeDisplay(
      { field: 'group' },
      HAPS.map((h, i) => (i === 0 ? { ...h, name: 'GM12878' } : h)),
    )
    expect(rowKeyOf(display.colorScales)?.entries).toHaveLength(4)
  })

  it('encodes each source into its row', () => {
    const { display } = makeDisplay()
    const [layers] = [...encodeWiggleRegions(display).values()]
    expect(layers?.map(l => l.rowIndex)).toEqual([0, 0, 1, 1])
  })

  it('reports every source overlaid in the row under the pointer', () => {
    const { display, view } = makeDisplay()
    const rowHeight = display.effectiveRowHeight
    const hit = findWiggleHit(
      display,
      [
        {
          refName: view.displayedRegions[0]!.refName,
          screenStartPx: 0,
          screenEndPx: 100,
          start: 0,
          end: 100,
          displayedRegionIndex: 0,
        },
      ],
      50,
      display.rowsTopOffset + rowHeight * 1.5,
    )
    expect(hit?.rows.map(r => [r.source, r.score])).toEqual([
      ['K562 Hap1', 3],
      ['K562 Hap2', 4],
    ])
  })

  it('draws no tree and offers no clustering, a tree having no leaf per row', () => {
    const { display } = makeDisplay()
    expect(display.drawsTree).toBe(false)
    expect(offersClustering(display)).toBe(false)
  })

  // the chip advised re-clustering, which this layout's menu does not offer
  it('says nothing of a tree another layout left in the config', () => {
    const { display } = makeDisplay({
      field: 'group',
      tree: { newick: '((K562 Hap1,GM12878 Hap2),K562 Hap2);' },
    })
    expect(display.storedRowTree).toBeDefined()
    expect(display.staleTreeHint).toBeUndefined()
  })

  it('offers the grouping as a layout of its own in the Plot type menu', () => {
    const { display } = makeDisplay()
    const plotType = findMenuItem(display.trackMenuItems(), 'Plot type')
    expect(labelsOf(plotType)).toEqual([
      'Multi-row',
      'Rows by group',
      'Overlapping',
    ])
  })

  it('asks a grouped heatmap for a row per source, not for rows', () => {
    const { display } = makeDisplay()
    display.setMark('rect')
    expect(display.liveNotices).toEqual([
      'rows: a heatmap row on "group" draws its sources on one strip, the last covering the rest; put each source on a row of its own',
    ])
  })

  it('offers a grouping field back from Multi-row after leaving it', () => {
    const { display } = makeDisplay(
      { field: 'tissue' },
      HAPS.map(h => ({ ...h, tissue: h.group === 'K562' ? 'blood' : 'lymph' })),
    )
    display.setRowsField('source')
    const plotType = findMenuItem(display.trackMenuItems(), 'Plot type')
    expect(labelsOf(plotType)).toEqual([
      'Multi-row',
      'Rows by tissue',
      'Overlapping',
    ])
  })

  it('names a field no subtrack carries', () => {
    const { display } = makeDisplay({ field: 'cohort' })
    expect(display.numRows).toBe(1)
    expect(display.liveNotices).toContain(
      'rows: no subtrack carries "cohort", so every subtrack shares one row',
    )
  })

  it('reads any subtrack attribute, a samples table column included', () => {
    const { display } = makeDisplay(
      { field: 'haplotype' },
      HAPS.map(h => ({ ...h, haplotype: h.name.split(' ')[1]! })),
    )
    expect(display.labelledRows.map(r => r.name)).toEqual(['Hap1', 'Hap2'])
  })

  it('keeps a row per source under rows: "source"', () => {
    const { display } = makeDisplay({ field: 'source' })
    expect(display.numRows).toBe(4)
    expect(display.sharesPanel).toBe(false)
    expect(display.drawsTree).toBe(true)
    expect(offersClustering(display)).toBe(true)
    expect(display.markSources.map(s => s.row)).toEqual([0, 1, 2, 3])
  })
})

describe('switching between a row per subtrack and grouped rows', () => {
  const arrangement = {
    sort: ['K562 Hap1', 'GM12878 Hap2'],
    labels: { 'K562 Hap1': 'K562 maternal' },
    colors: { 'K562 Hap1': '#f00' },
    kept: ['K562 Hap1', 'GM12878 Hap2'],
  }
  const arrangementOf = ({
    configuration,
  }: ReturnType<typeof makeDisplay>['display']) => ({
    sort: readConfObject(configuration, ['rows', 'sort']),
    labels: readConfObject(configuration, ['rows', 'labels']),
    colors: readConfObject(configuration, ['rows', 'colors']),
    kept: readConfObject(configuration, ['rows', 'kept']),
  })

  it('keeps the arrangement through the Plot type layouts and back', () => {
    const { display } = makeDisplay({ field: 'source', ...arrangement })
    display.setPlot({ mark: { type: 'line' }, rowsField: 'group' })
    expect(arrangementOf(display)).toEqual(arrangement)
    display.setRowsField('source')
    expect(readConfObject(display.configuration, ['rows', 'field'])).toBe(
      'source',
    )
    expect(arrangementOf(display)).toEqual(arrangement)
  })
})

describe('setPlot', () => {
  it('takes the older rowLayout spelling, true a row per subtrack', () => {
    const { display } = makeDisplay({ field: '' })
    display.setPlot({ mark: { type: 'line' }, rowLayout: true })
    expect(display.rowsField).toBe('source')
    display.setPlot({ mark: { type: 'line' }, rowLayout: false })
    expect(display.rowsField).toBe('')
  })
})

describe('roleLabel', () => {
  it('takes the row value off the start or the end of a name', () => {
    expect(roleLabel('GM12878 Hap1', 'GM12878')).toBe('Hap1')
    expect(roleLabel('GM12878 p < 0.001', 'GM12878')).toBe('p < 0.001')
    expect(roleLabel('Hap1_GM12878', 'GM12878')).toBe('Hap1')
    expect(roleLabel('HG002#1', 'HG002')).toBe('1')
    expect(roleLabel('Hap1', 'GM12878')).toBe('Hap1')
  })

  it('leaves a name that only begins or ends with the letters of the value', () => {
    expect(roleLabel('CTCF', 'C')).toBe('CTCF')
    expect(roleLabel('Treated CTCF', 'T')).toBe('Treated CTCF')
    expect(roleLabel('GM12878 Hap1', 'GM1')).toBe('GM12878 Hap1')
    expect(roleLabel('RNAseqC', 'C')).toBe('RNAseqC')
  })

  it('has no role where the name is the value', () => {
    expect(roleLabel('GM12878', 'GM12878')).toBe('')
  })
})
