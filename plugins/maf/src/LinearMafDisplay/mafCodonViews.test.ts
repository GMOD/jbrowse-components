import { lookupGeneticCodeId } from '@jbrowse/core/assemblyManager/geneticCodes'
import { getSession } from '@jbrowse/core/util'
import { autorun } from 'mobx'

import { testWireRegionData } from '../LinearMafGetAlignmentDataRpc/mafWire.fixture.ts'
import { emptyMafCoverage } from './components/coverage.fixture.ts'
import { createMafTestEnvironment, stageDetailRegion } from './testEnv.ts'

import type { MafFrameRecord } from '../types.ts'
import type { LinearMafDisplayModel } from './stateModel.ts'

const REGIONS = [100, 200].map(start => ({
  assemblyName: 'volvox',
  refName: 'ctgA',
  start,
  end: start + 12,
}))

function codonDisplay(regions = REGIONS) {
  const { display, view } = createMafTestEnvironment({
    framesAdapter: { type: 'BigBedAdapter' },
  }).createDisplay({ regions })
  view.zoomTo(0.05)
  view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
  display.setSamples({
    samples: ['hg38', 'mm10'].map(name => ({ name, label: name })),
    treeNewick: undefined,
    samplesCanonical: true,
  })
  display.setBasesField('codon')
  return { display, view }
}

/** One block at region `index`, hg38 the reference with frames over it. */
function stage(
  display: LinearMafDisplayModel,
  index: number,
  refSeq: string,
  mm10: string,
  frames: Partial<MafFrameRecord>[] = [{}],
) {
  const { refName, start } = display.view.displayedRegions[index]!
  stageDetailRegion(
    display,
    index,
    testWireRegionData(
      [
        {
          startBp: start,
          refSeq,
          rows: [
            { sampleId: 'hg38', seq: refSeq },
            { sampleId: 'mm10', seq: mm10 },
          ],
        },
      ],
      { coverage: emptyMafCoverage(start), refSampleId: 'hg38' },
    ),
    {
      frames: frames.map(f => ({
        refName,
        start,
        end: start + refSeq.replaceAll('-', '').length,
        src: 'hg38',
        frame: 0,
        strand: 1,
        name: 'g',
        ...f,
      })),
    },
  )
}

describe("codons are read with the reference contig's genetic code", () => {
  // `geneticCodes` as the assembly config writes it, over an alias file whose
  // MT row is this assembly's ctgA
  function withGeneticCodes(
    display: LinearMafDisplayModel,
    geneticCodes: Record<string, number>,
  ) {
    const assembly = getSession(display).assemblyManager.get('volvox')!
    jest
      .spyOn(assembly, 'getGeneticCodeId')
      .mockImplementation(refName =>
        lookupGeneticCodeId(refName, name => (name === 'MT' ? 'ctgA' : name), [
          geneticCodes,
        ]),
      )
  }

  const change = (
    geneticCodes: Record<string, number>,
    [ref, mm10]: [string, string],
    strand: number,
  ) => {
    const { display } = codonDisplay()
    withGeneticCodes(display, geneticCodes)
    stage(display, 0, ref, mm10, [{ strand }])
    const hit = display.codonHoverInfo(0, 101, 1)
    return [hit?.aa, hit?.change, hit?.geneticCode.id]
  }

  // TGG to TGA in the gene's direction
  it.each([
    [1, ['TGG', 'TGA']],
    [-1, ['CCA', 'TCA']],
  ] as [number, [string, string]][])(
    'TGG to TGA on strand %i is a stop in code 1 and silent in code 2',
    (strand, seqs) => {
      expect(change({}, seqs, strand)).toEqual(['*', 'stop', 1])
      expect(change({ ctgA: 2 }, seqs, strand)).toEqual(['W', 'syn', 2])
    },
  )

  it('finds a code written under an alias of the contig', () => {
    expect(change({ MT: 2 }, ['TGG', 'TGA'], 1)).toEqual(['W', 'syn', 2])
  })
})

describe('codons are located once per region', () => {
  function observed(regions = REGIONS) {
    const { display, view } = codonDisplay(regions)
    stage(display, 0, 'ATGGCTTTTTTT', 'ATGGATTTTTTT')
    const stop = autorun(() => {
      void display.encodedUpload
    })
    return { display, view, codons: display.codonsByRegion.get(0), stop }
  }

  it('a recolor re-encodes and keeps them', () => {
    const { display, codons, stop } = observed()
    const encoded = display.encodedUpload.get(0)
    display.setColorValue('red')
    expect(display.encodedUpload.get(0)).not.toBe(encoded)
    expect(display.codonsByRegion.get(0)).toBe(codons)
    stop()
  })

  it('another region landing keeps them', () => {
    const { display, codons, stop } = observed()
    stage(display, 1, 'CAAATTTTTTTT', 'TAGATTTTTTTT')
    expect(display.codonsByRegion.get(1)).toHaveLength(4)
    expect(display.codonsByRegion.get(0)).toBe(codons)
    stop()
  })

  it("a zoom-bin step keeps the band's", () => {
    const { display, view, codons, stop } = observed([
      { ...REGIONS[0]!, end: 50_000 },
    ])
    display.setShowConservation(true)
    display.setConservationUnit('codon')
    const encoded = display.encodedUpload.get(0)
    view.zoomTo(8)
    view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
    expect(display.encodeBinBp).toBeGreaterThan(1)
    expect(display.codonCellsActive).toBe(false)
    expect(display.encodedUpload.get(0)).not.toBe(encoded)
    expect(display.codonsByRegion.get(0)).toBe(codons)
    stop()
  })

  it('locates none while nothing draws them', () => {
    const { display, stop } = observed()
    display.setBasesField(undefined)
    expect(display.codonsByRegion.size).toBe(0)
    stop()
  })
})
