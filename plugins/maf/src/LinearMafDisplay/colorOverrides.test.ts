import { parsePlot, setConf } from '@jbrowse/core/configuration'
import { cssColorToABGR, packAbgr } from '@jbrowse/core/util/colorBits'
import { colorRampStops } from '@jbrowse/core/util/colorRamp'
import { autorun } from 'mobx'

import { testWireRegionData } from '../LinearMafGetAlignmentDataRpc/mafWire.fixture.ts'
import { identityLut } from '../LinearMafRenderer/identity.ts'
import { emptyMafCoverage } from './components/coverage.fixture.ts'
import { refNameRankColors } from './components/refNameRanks.ts'
import { MAF_FIELD_PRESETS } from './mafColorConfigSchema.ts'
import { MAF_PLOT_EXAMPLES } from './plotExamples.ts'
import { createMafTestEnvironment, stageDetailRegion } from './testEnv.ts'

import type { LinearMafDisplayModel } from './stateModel.ts'

const GREY = packAbgr(140, 140, 140, 255)

function displayWith(color: unknown) {
  const { display, view } = createMafTestEnvironment({
    displayConfig: { encoding: { color } },
  }).createDisplay()
  view.zoomTo(16)
  view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
  return display
}

function stageRow(display: LinearMafDisplayModel, seq: string) {
  display.setSamples({
    samples: [{ name: 'sp1', label: 'sp1' }],
    treeNewick: undefined,
    samplesCanonical: true,
  })
  stageDetailRegion(
    display,
    0,
    testWireRegionData(
      [
        {
          startBp: 0,
          refSeq: 'A'.repeat(seq.length),
          rows: [{ sampleId: 'sp1', seq, srcRefName: 'chrA' }],
        },
      ],
      { coverage: emptyMafCoverage(0), refSampleId: undefined },
    ),
  )
}

// one row whose first block matches the reference and whose second differs at
// every base, so the heatmap paints the two ends of the ramp
function stageTwoIdentities(display: LinearMafDisplayModel) {
  display.setSamples({
    samples: [{ name: 'sp1', label: 'sp1' }],
    treeNewick: undefined,
    samplesCanonical: true,
  })
  stageDetailRegion(
    display,
    0,
    testWireRegionData(
      [
        {
          startBp: 0,
          refSeq: 'A'.repeat(64),
          rows: [{ sampleId: 'sp1', seq: 'A'.repeat(64), srcRefName: 'chrA' }],
        },
        {
          startBp: 64,
          refSeq: 'A'.repeat(64),
          rows: [{ sampleId: 'sp1', seq: 'C'.repeat(64), srcRefName: 'chrB' }],
        },
      ],
      { coverage: emptyMafCoverage(0), refSampleId: undefined },
    ),
  )
}

function heatmapColors(display: LinearMafDisplayModel) {
  return [...(display.encodedUpload.get(0)!.identity!.color as Uint32Array)]
}

describe('identity', () => {
  test('unwritten, the ramp is the one the pins hold', () => {
    expect(displayWith('identity').identityColors).toBe(identityLut())
  })

  test('domainMin stretches the ramp over close relatives', () => {
    const colors = displayWith({
      field: 'identity',
      scale: { domainMin: 0.7 },
    }).identityColors
    const lowest = identityLut()[0]
    expect(colors[0]).toBe(lowest)
    expect(colors[70]).toBe(lowest)
    expect(colors[85]).toBe(GREY)
    expect(colors[100]).toBe(identityLut()[100])
  })

  test('domainMid moves the grey middle', () => {
    expect(
      displayWith({ field: 'identity', scale: { domainMid: 0.9 } })
        .identityColors[90],
    ).toBe(GREY)
  })

  test('a scheme replaces the ramp, reversed where asked', () => {
    const [first] = colorRampStops({ scheme: 'viridis' })
    const [last] = colorRampStops({ scheme: 'viridis', reverse: true })
    const plain = displayWith({
      field: 'identity',
      scale: { scheme: 'viridis' },
    })
    const turned = displayWith({
      field: 'identity',
      scale: { scheme: 'viridis', reverse: true },
    })
    expect(plain.identityColors[0]).toBe(packAbgr(...first!))
    expect(turned.identityColors[0]).toBe(packAbgr(...last!))
  })

  test('the heatmap paints through it', () => {
    const display = displayWith({
      field: 'identity',
      scale: { scheme: 'viridis' },
    })
    stageTwoIdentities(display)
    expect(heatmapColors(display)).toEqual([
      display.identityColors[100],
      display.identityColors[0],
    ])
  })

  test('the key spans the written domain in the colors it paints', () => {
    const display = displayWith({
      field: 'identity',
      scale: { domainMin: 0.7 },
    })
    expect(display.colorScales[0]).toMatchObject({
      kind: 'ramp',
      domain: [0.7, 1],
      stops: [
        { offset: 0, color: 'rgb(199,67,56)' },
        { offset: 0.5, color: 'rgb(140,140,140)' },
        { offset: 1, color: 'rgb(47,102,176)' },
      ],
    })
  })

  test('renaming the key re-encodes nothing, and moving the ramp does', () => {
    const display = displayWith('identity')
    stageTwoIdentities(display)
    const dispose = autorun(() => {
      void display.encodedUpload
    })
    const before = display.encodedUpload
    setConf(display, ['encoding', 'color'], {
      field: 'identity',
      legend: { title: 'Identity' },
    })
    expect(display.encodedUpload).toBe(before)
    setConf(display, ['encoding', 'color'], {
      field: 'identity',
      scale: { domainMin: 0.5 },
    })
    expect(display.encodedUpload).not.toBe(before)
    dispose()
  })

  test('the SVG export encodes through the same colors', () => {
    const display = displayWith({
      field: 'identity',
      scale: { domainMin: 0.7 },
    })
    expect(display.rowsEncodePropsIn(display.colorPalette).identityColors).toBe(
      display.identityColors,
    )
  })
})

test('the close-relatives bars example moves the color ramp and leaves the bars on 0 to 1', () => {
  const { plot } = MAF_PLOT_EXAMPLES.find(e =>
    e.description.startsWith('identity bars'),
  )!
  const display = displayWith(undefined)
  const draft = parsePlot(plot, display.plotKeys)
  expect(display.plotProblems(draft)).toEqual([])
  display.applyPlot(draft)
  expect(display.plotWrites(draft)).toEqual({})
  stageRow(display, 'CAAAAAAA'.repeat(8))

  const { y, color, count } = display.encodedUpload.get(0)!.identityBars!
  const spread = identityLut({
    ...MAF_FIELD_PRESETS.identity.scale,
    domainMin: 0.7,
  })
  expect(count).toBe(1)
  expect(y[0]).toBeCloseTo(0.88)
  expect((color as Uint32Array)[0]).toBe(spread[88])
  expect(spread[88]).not.toBe(identityLut()[88])
})

describe('refNameRank', () => {
  function refNameRankDisplay(color: Record<string, unknown> = {}) {
    const display = displayWith({ field: 'refNameRank', ...color })
    stageTwoIdentities(display)
    return display
  }

  test('unwritten, the ranks paint the palette the pins hold', () => {
    expect(refNameRankDisplay().refNameRankPalette).toBe(refNameRankColors())
  })

  test('a written range paints the ranks and keys them, stopping at its last', () => {
    const display = refNameRankDisplay({ scale: { range: ['red', 'blue'] } })
    expect([
      ...(display.encodedUpload.get(0)!.refNameRank!.color as Uint32Array),
    ]).toEqual([cssColorToABGR('red'), cssColorToABGR('blue')])
    expect(display.colorScales[0]).toMatchObject({
      id: 'refNameRank',
      entries: [
        { label: 'Main sequence', color: 'red' },
        { label: '2nd source', color: 'blue' },
      ],
    })
    expect(
      refNameRankDisplay({ scale: { range: ['red'] } }).colorScales[0],
    ).toMatchObject({
      entries: [{ color: 'red' }],
    })
  })

  test('renaming the key keeps the rank colors', () => {
    const display = refNameRankDisplay({ scale: { range: ['red', 'blue'] } })
    const before = display.refNameRankPalette
    setConf(display, ['encoding', 'color'], {
      field: 'refNameRank',
      scale: { range: ['red', 'blue'] },
      legend: { title: 'Scaffold' },
    })
    expect(display.refNameRankPalette).toBe(before)
  })
})
