import {
  makeFeatureData,
  packStackedGenes,
} from '../RenderFeatureDataRPC/testUtils.ts'
import { createTestEnvironment } from './testEnv.ts'

const region = {
  assemblyName: 'volvox',
  refName: 'ctgA',
  start: 0,
  end: 100,
  reversed: false,
}

describe('gene-glyph collapse notice', () => {
  it('shows whenever a multi-isoform gene is loaded, in every mode', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setTranscriptMode('representative')

    display.setRpcData(
      0,
      makeFeatureData({ hasMultiIsoformGenes: false }),
      region,
    )
    expect(display.showGeneGlyphNotice).toBe(false)

    display.setRpcData(
      0,
      makeFeatureData({ hasMultiIsoformGenes: true }),
      region,
    )
    expect(display.showGeneGlyphNotice).toBe(true)
    expect(display.geneGlyphCollapsed).toBe(true)

    display.setTranscriptMode('all')
    expect(display.showGeneGlyphNotice).toBe(true)
    expect(display.geneGlyphCollapsed).toBe(false)
  })

  it('dismiss keeps the control (minimizes it), it does not remove it', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setTranscriptMode('representative')
    display.setRpcData(
      0,
      makeFeatureData({ hasMultiIsoformGenes: true }),
      region,
    )

    expect(display.showGeneGlyphNotice).toBe(true)
    expect(display.geneGlyphNoticeDismissed).toBe(false)

    display.dismissGeneGlyphNotice()

    expect(display.showGeneGlyphNotice).toBe(true)
    expect(display.geneGlyphNoticeDismissed).toBe(true)
  })

  it('exposes the control as a geneGlyphNotice bundle wired to the actions', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setTranscriptMode('representative')

    display.setRpcData(
      0,
      makeFeatureData({ hasMultiIsoformGenes: false }),
      region,
    )
    expect(display.geneGlyphNotice).toBeUndefined()

    display.setRpcData(
      0,
      makeFeatureData({ hasMultiIsoformGenes: true }),
      region,
    )
    expect(display.geneGlyphNotice).toEqual({
      collapsed: true,
      dismissed: false,
      mode: 'representative',
      picks: { byTag: {}, byLength: 0 },
      setMode: expect.any(Function),
      dismiss: expect.any(Function),
    })

    display.geneGlyphNotice!.setMode('all')
    expect(display.transcriptMode).toBe('all')
    expect(display.geneGlyphNotice!.collapsed).toBe(false)

    display.geneGlyphNotice!.dismiss()
    expect(display.geneGlyphNotice!.dismissed).toBe(true)
  })

  it('counts a collapsed gene once however many regions show it, and a gene an origin cuts once', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setTranscriptMode('representative')
    const collapsed = { isoforms: 4, drawn: 1, collapsedIsoformCount: 1 }
    const spanning = {
      featureId: 'spanning',
      startBp: 0,
      endBp: 200,
      canonicalTag: 'RefSeq Select',
      ...collapsed,
    }
    display.setRpcData(
      0,
      packStackedGenes([
        spanning,
        { featureId: 'untagged', startBp: 10, endBp: 40, ...collapsed },
        { featureId: 'whole', startBp: 50, endBp: 90, isoforms: 2 },
      ]),
      region,
    )
    display.setRpcData(
      1,
      packStackedGenes([spanning, { ...spanning, featureId: 'ring' }]),
      { ...region, start: 100, end: 200 },
    )
    display.setRpcData(
      2,
      packStackedGenes([{ ...spanning, featureId: 'ring-origin' }]),
      { ...region, start: 200, end: 300 },
    )

    expect(display.geneGlyphNotice!.picks).toEqual({
      byTag: { 'RefSeq Select': 2 },
      byLength: 1,
    })
  })

  it('announces the trim only once the ladder has made one', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setTranscriptMode('auto')
    display.configuration.setSlot('height', 600)
    display.setRpcData(
      0,
      packStackedGenes([
        { featureId: 'gene1', startBp: 0, endBp: 5000, isoforms: 12 },
      ]),
      region,
    )
    expect(display.geneGlyphIsoformCap).toBeUndefined()
    expect(display.geneGlyphCollapsed).toBe(false)

    display.configuration.setSlot('height', 60)
    expect(display.geneGlyphIsoformCap).toBeLessThan(12)
    expect(display.geneGlyphCollapsed).toBe(true)
  })

  it('never trims under All transcripts, however short the track', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.configuration.setSlot('height', 60)
    display.setRpcData(
      0,
      packStackedGenes([
        { featureId: 'gene1', startBp: 0, endBp: 5000, isoforms: 12 },
      ]),
      region,
    )

    display.setTranscriptMode('auto')
    expect(display.geneGlyphIsoformCap).toBeLessThan(12)

    display.setTranscriptMode('all')
    expect(display.showsEveryIsoform).toBe(true)
    expect(display.geneGlyphIsoformCap).toBeUndefined()
    expect(display.geneGlyphCollapsed).toBe(false)
    expect(display.geneGlyphTrimmedGenes.size).toBe(0)
  })

  it('does not announce a trim on data the collapse mode hid', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setTranscriptMode('auto')
    display.configuration.setSlot('height', 600)

    display.setRpcData(
      0,
      makeFeatureData({ hasMultiIsoformGenes: true }),
      region,
    )
    expect(display.geneGlyphIsoformCap).toBeUndefined()
  })
})
