import VcfParser from '@gmod/vcf'
import { findMenuItem } from '@jbrowse/display-test-utils'

import { analyzeVariants } from '../VariantRPC/analyzeVariants.ts'
import VcfFeature from '../VcfFeature/index.ts'
import { cellDataOf } from '../shared/cellData.fixture.ts'
import { HIDDEN_ROW } from '../shared/constants.ts'
import { buildCanonicalRows } from '../shared/getSources.ts'
import { computeVariantCells } from './components/computeVariantCells.ts'
import { RECORDS_BAND_OFF, createTestEnvironment } from './testEnv.ts'

const SAMPLES = ['S0', 'S1', 'S2']
const HAPLOTYPES = ['S0 HP1', 'S0 HP2', 'S1 HP1', 'S1 HP2', 'S2 HP1', 'S2 HP2']

function phasedDisplay(ploidy = 2) {
  const { display } = createTestEnvironment({
    displayConfig: RECORDS_BAND_OFF,
  }).createDisplay()
  display.setRowsField('haplotype')
  display.setSources(SAMPLES.map(name => ({ name })))
  display.setCellData(
    cellDataOf({
      sampleNames: SAMPLES,
      samplePloidy: Object.fromEntries(SAMPLES.map(name => [name, ploidy])),
      hasPhasedOrHaploid: true,
      hasPhaseSet: true,
      hasConsequence: true,
      hasSvType: true,
    }),
  )
  return display
}

function rowNames(display: { drawnRows: { name: string }[] }) {
  return display.drawnRows.map(s => s.name)
}

// A window over S0 and S1 as the worker answers it, one site per genotype pair.
function windowOf(...sites: string[]) {
  const parser = new VcfParser({
    header: '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\tS0\tS1',
  })
  const analyzed = analyzeVariants({
    keepUncalledSites: true,
    features: sites.map((genotypes, i) => {
      const line = `chrX\t${100 * (i + 1)}\t.\tA\tG\t.\t.\t.\tGT\t${genotypes.replace(' ', '\t')}`
      const variant = parser.parseLine(line)
      return new VcfFeature({ parser, variant, id: `f${i}` })
    }),
  })
  const sources = buildCanonicalRows({
    samplePloidy: analyzed.samplePloidy,
    sampleFilter: undefined,
    rowsField: 'haplotype',
  })
  const cells = computeVariantCells({
    ...analyzed,
    sources,
    rowsField: 'haplotype',
    showReference: true,
  })
  return cellDataOf({
    samplePloidy: analyzed.samplePloidy,
    calledPloidy: analyzed.calledPloidy,
    rowNames: sources.map(s => s.name),
    perRegionCellData: { 0: cells },
  })
}

// The drawn rows over each window in turn, and the row each cell of the last
// is placed on, `hidden` for a worker row the display does not draw.
function rowsOver(...windows: ReturnType<typeof windowOf>[]) {
  const { display } = createTestEnvironment({
    displayConfig: RECORDS_BAND_OFF,
  }).createDisplay()
  display.setRowsField('haplotype')
  display.setSources([{ name: 'S0' }, { name: 'S1' }])
  for (const window of windows) {
    display.setCellData(window)
  }
  const rows = rowNames(display)
  const { cellRowIndices, numCells } = windows.at(-1)!.perRegionCellData[0]!
  const cells = Array.from(cellRowIndices.slice(0, numCells), worker => {
    const row = display.rowRemap![worker]!
    return row === HIDDEN_ROW ? 'hidden' : rows[row]
  })
  return { rows, cells: cells.toSorted() }
}

describe('a window of no-calls keeps the ploidy an earlier one called', () => {
  it('a haploid sample spelled ./. keeps its one row, with its no-call', () => {
    expect(rowsOver(windowOf('1 0'), windowOf('./. ./.'))).toEqual({
      rows: ['S0 HP1', 'S1 HP1'],
      cells: ['S0 HP1', 'S1 HP1', 'hidden', 'hidden'],
    })
  })

  it('a diploid sample spelled . keeps both its rows', () => {
    const first = windowOf('0|1 0|1')
    expect(rowsOver(first, windowOf('. 0|1'))).toEqual({
      rows: ['S0 HP1', 'S0 HP2', 'S1 HP1', 'S1 HP2'],
      cells: ['S0 HP1', 'S1 HP1', 'S1 HP2'],
    })
  })

  it('a call in the new window wins over the held one', () => {
    expect(rowsOver(windowOf('0|1 0|1'), windowOf('1 0|1')).rows).toEqual([
      'S0 HP1',
      'S1 HP1',
      'S1 HP2',
    ])
  })
})

describe('haplotype rows across a settings refetch', () => {
  it('keeps the haplotype rows while the refetch is in flight', () => {
    const display = phasedDisplay()
    expect(rowNames(display)).toEqual(HAPLOTYPES)

    display.setMaxMissingness(0.5)

    expect(display.cellData).toBeUndefined()
    expect(rowNames(display)).toEqual(HAPLOTYPES)
  })

  it('keeps the choices the last payload offered', () => {
    const display = phasedDisplay()
    display.setFilter(['jexl:get(feature,"QUAL") > 10'])

    expect(display.cellData).toBeUndefined()
    const items = display.trackMenuItems()
    for (const label of [
      'Per haplotype',
      'Phase set',
      'Consequence impact',
      'SV type',
    ]) {
      expect(findMenuItem(items, label)).toMatchObject({ disabled: false })
    }
  })

  it('keeps a haploid ploidy across a payload that read no genotype', () => {
    const display = phasedDisplay(1)
    display.setShowGenotypes(false)
    display.setCellData(cellDataOf())
    display.setShowGenotypes(true)

    expect(display.cellData).toBeUndefined()
    expect(rowNames(display)).toEqual(['S0 HP1', 'S1 HP1', 'S2 HP1'])
  })

  it('keeps a haploid ploidy over a window calling no genotype', () => {
    const display = phasedDisplay(1)
    display.setCellData(cellDataOf())
    expect(rowNames(display)).toEqual(['S0 HP1', 'S1 HP1', 'S2 HP1'])

    display.setCellData(cellDataOf({ samplePloidy: { S0: 2 } }))
    expect(rowNames(display)).toEqual(['S0 HP1', 'S0 HP2', 'S1 HP1', 'S2 HP1'])

    display.setMaxMissingness(0.5)
    expect(rowNames(display)).toEqual(['S0 HP1', 'S0 HP2', 'S1 HP1', 'S2 HP1'])
  })

  it('opens clustering only on the payload on screen', () => {
    const display = phasedDisplay()
    expect(display.clusterInputsReady).toBe(true)

    display.setMaxMissingness(0.5)

    expect(display.clusterInputsReady).toBe(false)
  })

  it('takes the ploidy of the payload that lands', () => {
    const display = phasedDisplay()
    display.setMaxMissingness(0.5)
    display.setCellData(
      cellDataOf({
        sampleNames: SAMPLES,
        samplePloidy: { S0: 1, S1: 2, S2: 2 },
      }),
    )

    expect(rowNames(display)).toEqual([
      'S0 HP1',
      'S1 HP1',
      'S1 HP2',
      'S2 HP1',
      'S2 HP2',
    ])
  })
})
