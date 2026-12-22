import { autorun } from 'mobx'

import { testWireRegionData } from '../LinearMafGetAlignmentDataRpc/mafWire.fixture.ts'
import { emptyMafCoverage } from './components/coverage.fixture.ts'
import { resolveMafPointerHit } from './components/mafHitTest.ts'
import {
  createMafTestEnvironment,
  stageDetailRegion,
  zoomPastBaseLevel,
} from './testEnv.ts'

import type { LinearMafDisplayModel } from './stateModel.ts'
import type { Region } from '@jbrowse/core/util'

function seedRegion(display: LinearMafDisplayModel) {
  display.setSamples({
    samples: [
      { name: 'hg38', label: 'hg38' },
      { name: 'panTro4', label: 'panTro4' },
    ],
    treeNewick: undefined,
    samplesCanonical: true,
  })
  stageDetailRegion(
    display,
    0,
    testWireRegionData(
      [
        {
          startBp: 100,
          refSeq: 'ACGTACGTAC',
          rows: [
            { sampleId: 'hg38', seq: 'ACGTACGTAC', srcRefName: 'chr1' },
            { sampleId: 'panTro4', seq: 'ACGTACGTAC', srcRefName: 'chr1' },
          ],
        },
        {
          startBp: 110,
          refSeq: 'ACG',
          rows: [
            { sampleId: 'hg38', seq: 'ACG', srcRefName: 'chr1' },
            { sampleId: 'panTro4', seq: 'ACG', srcRefName: 'chr7' },
          ],
        },
      ],
      { coverage: emptyMafCoverage(100) },
    ),
  )
}

// The rows' encode is held by the upload's autorun in the app; a test holds it
// the same way, or every read re-encodes.
function observed(display: LinearMafDisplayModel) {
  return autorun(() => {
    void display.encodedUpload
  })
}

function summaryTier() {
  const { display, view } = createMafTestEnvironment({
    summaryAdapter: { type: 'BigBedAdapter' },
  }).createDisplay()
  display.setSamples({
    samples: [
      { name: 'hg38', label: 'hg38' },
      { name: 'mm10', label: 'mm10' },
    ],
    treeNewick: undefined,
    samplesCanonical: true,
  })
  view.zoomTo(100)
  display.setCoarseTier(
    [
      {
        displayedRegionIndex: 0,
        payload: {
          data: [
            { refName: 'ctgA', start: 1000, end: 3000, src: 'hg38', score: 1 },
            { refName: 'ctgA', start: 1000, end: 3000, src: 'mm10', score: 0 },
          ],
          frames: undefined,
        },
      },
    ],
    {
      regions: view.displayedRegions.map(
        (region: Region, displayedRegionIndex: number) => ({
          region,
          displayedRegionIndex,
        }),
      ),
      key: display.coarseTierIssueKey,
    },
  )
  return { display, view }
}

describe('the summary bars are a row mark', () => {
  it('encodes the tier records on a payload with no alignment', () => {
    const { display } = summaryTier()
    expect(display.coarseTierActive).toBe(true)
    const payload = display.encodedUpload.get(0)!
    expect(payload.cells.count).toBe(0)
    expect(payload.summary!.records.map(r => r.src)).toEqual(['hg38', 'mm10'])
  })

  it('hovers the record under the pointer through the mark', () => {
    const { display, view } = summaryTier()
    const [block] = display.renderBlocks
    const x = block!.screenStartPx + (2000 - block!.start) / view.bpPerPx
    expect(display.summaryHoverInfo(1, x)).toMatchObject({ src: 'mm10' })
    expect(display.summaryHoverInfo(0, x)).toMatchObject({ src: 'hg38' })
    expect(display.summaryHoverInfo(1, x + 100)).toBeUndefined()
  })

  it('a pointer hit under a pixel per row names the row whose bar is painted', () => {
    const { display, view } = summaryTier()
    const names = Array.from({ length: 1000 }, (_, i) => `species${i}`)
    display.setSamples({
      samples: ['hg38', ...names, 'mm10'].map(name => ({ name, label: name })),
      treeNewick: undefined,
      samplesCanonical: true,
    })
    expect(display.effectiveRowHeight).toBeLessThan(1)
    const [block] = display.renderBlocks
    const hit = resolveMafPointerHit({
      model: display,
      mouseX: block!.screenStartPx + (2000 - block!.start) / view.bpPerPx,
      mouseY: display.rowsTopOffset,
      resolveRowHover: true,
    })
    expect(hit.rowIndex).toBe(0)
    expect(hit.summary).toMatchObject({ src: 'hg38' })
  })

  it('does not re-encode on a pan', () => {
    const { display, view } = summaryTier()
    const dispose = observed(display)
    const before = display.encodedUpload.get(0)!.summary
    const offsetPx = view.offsetPx
    view.horizontalScroll(5)
    expect(view.offsetPx).not.toBe(offsetPx)
    expect(display.encodedUpload.get(0)!.summary).toBe(before)
    dispose()
  })
})

describe('the source-sequence fill is a row mark', () => {
  // The seed has no differing base, so the mismatches over the fill draw none.
  it('encodes one span per aligned row per block, and no cells', () => {
    const { display } = createMafTestEnvironment().createDisplay()
    seedRegion(display)
    display.colorByField('refNameRank')
    const payload = display.encodedUpload.get(0)!
    expect(payload.cells.count).toBe(0)
    expect(payload.refNameRank).toMatchObject({ count: 4 })
    expect([...payload.refNameRank!.x]).toEqual([100, 100, 110, 110])
    expect([...payload.refNameRank!.row]).toEqual([0, 1, 0, 1])
    expect(payload.identity).toBeUndefined()
    expect(payload.identityBars).toBeUndefined()
  })

  it('encodes nothing for it under the constant fill', () => {
    const { display } = createMafTestEnvironment().createDisplay()
    seedRegion(display)
    const payload = display.encodedUpload.get(0)!
    expect(payload.refNameRank).toBeUndefined()
    expect(payload.cells.count).toBeGreaterThan(0)
  })

  it('does not re-encode on a pan', () => {
    const { display, view } = createMafTestEnvironment().createDisplay({
      regions: [
        { assemblyName: 'volvox', start: 0, end: 100_000, refName: 'ctgA' },
      ],
    })
    seedRegion(display)
    display.colorByField('refNameRank')
    const dispose = observed(display)
    const before = display.encodedUpload.get(0)!.refNameRank
    view.horizontalScroll(500)
    expect(view.offsetPx).toBeGreaterThan(0)
    expect(display.encodedUpload.get(0)!.refNameRank).toBe(before)
    dispose()
  })
})

describe('identity bars under the source-sequence fill', () => {
  it('start a new bar where the source sequence changes at one identity', () => {
    const { display, view } = createMafTestEnvironment().createDisplay()
    seedRegion(display)
    zoomPastBaseLevel(view)
    display.setYField('identity')
    const bars = () => {
      const { count, row, x, x2, color } =
        display.encodedUpload.get(0)!.identityBars!
      return {
        spans: Array.from({ length: count }, (_, i) => [row[i], x[i], x2[i]]),
        colors: color as Uint32Array,
      }
    }
    expect(bars().spans).toEqual([
      [0, 100, 113],
      [1, 100, 113],
    ])
    display.colorByField('refNameRank')
    const { spans, colors } = bars()
    expect(spans).toEqual([
      [0, 100, 113],
      [1, 100, 110],
      [1, 110, 113],
    ])
    expect(colors[1]).not.toBe(colors[2])
  })
})

describe('the identity hover under the source-sequence fill', () => {
  it('averages the stretch of one source sequence the bar covers', () => {
    const { display, view } = createMafTestEnvironment().createDisplay()
    display.setSamples({
      samples: [{ name: 'panTro4', label: 'panTro4' }],
      treeNewick: undefined,
      samplesCanonical: true,
    })
    const block = (startBp: number, srcRefName: string, seq: string) => ({
      startBp,
      refSeq: 'A'.repeat(seq.length),
      rows: [{ sampleId: 'panTro4', seq, srcRefName }],
    })
    stageDetailRegion(
      display,
      0,
      testWireRegionData(
        [
          block(96, 'chr1', 'CC'),
          block(98, 'chr7', 'AAA'),
          block(101, 'chr1', 'ACA'),
        ],
        { coverage: emptyMafCoverage(96), refSampleId: undefined },
      ),
    )
    view.zoomTo(16)
    view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
    expect(display.encodeBinBp).toBe(8)
    display.setYField('identity')
    expect(display.identityHoverInfo(0, 96, 0)).toMatchObject({ bases: 8 })

    display.colorByField('refNameRank')
    const { count, x, x2, y } = display.encodedUpload.get(0)!.identityBars!
    expect(count).toBe(3)
    for (let i = 0; i < count; i++) {
      for (let bp = x[i]!; bp < x2[i]!; bp++) {
        const hover = display.identityHoverInfo(0, bp, 0)!
        expect(hover.bases).toBe(x2[i]! - x[i]!)
        expect(hover.identity).toBeCloseTo(y[i]!, 2)
      }
    }
  })
})

describe('identity is a row mark', () => {
  it('encodes the heatmap as cells and no bars', () => {
    const { display, view } = createMafTestEnvironment().createDisplay()
    seedRegion(display)
    zoomPastBaseLevel(view)
    display.colorByField('identity')
    const payload = display.encodedUpload.get(0)!
    expect(payload.cells.count).toBe(0)
    expect(payload.identity!.count).toBeGreaterThan(0)
    expect(payload.identityBars).toBeUndefined()
  })

  it('encodes the X-Y plot as bars, on the ramp only under the identity fill', () => {
    const { display, view } = createMafTestEnvironment().createDisplay()
    seedRegion(display)
    zoomPastBaseLevel(view)
    display.setYField('identity')
    const flat = display.encodedUpload.get(0)!.identityBars!
    expect(flat.count).toBeGreaterThan(0)
    expect(new Set(flat.color as Uint32Array).size).toBe(1)

    display.colorByField('identity')
    expect(display.rowPlan).toMatchObject({ mark: 'bar', color: 'identity' })
    expect(display.encodedUpload.get(0)!.identity).toBeUndefined()
  })

  it('does not re-encode on a pan', () => {
    const { display, view } = createMafTestEnvironment().createDisplay({
      regions: [
        { assemblyName: 'volvox', start: 0, end: 100_000, refName: 'ctgA' },
      ],
    })
    seedRegion(display)
    zoomPastBaseLevel(display.view)
    display.colorByField('identity')
    const dispose = observed(display)
    const before = display.encodedUpload.get(0)!.identity
    view.horizontalScroll(500)
    expect(view.offsetPx).toBeGreaterThan(0)
    expect(display.encodedUpload.get(0)!.identity).toBe(before)
    dispose()
  })

  it('tells the painters the cells carry the fill only under a constant', () => {
    const { display, view } = createMafTestEnvironment().createDisplay()
    seedRegion(display)
    zoomPastBaseLevel(view)
    expect(display.renderState.cellsFill).toBe(true)
    display.colorByField('refNameRank')
    expect(display.renderState.cellsFill).toBe(false)
  })
})

describe('a plan or rank that comes out the same re-encodes nothing', () => {
  it('crossing base level under the default fill keeps the encode', () => {
    const { display, view } = createMafTestEnvironment().createDisplay()
    seedRegion(display)
    view.zoomTo(0.5)
    view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
    const dispose = observed(display)
    const before = display.encodedUpload
    zoomPastBaseLevel(view)
    expect(display.zoomedToBaseLevel).toBe(false)
    expect(display.encodedUpload).toBe(before)
    dispose()
  })

  it('a region landing with the same ranks leaves the others encoded', () => {
    const { display } = createMafTestEnvironment().createDisplay()
    seedRegion(display)
    display.colorByField('refNameRank')
    const dispose = observed(display)
    const before = display.encodedUpload.get(0)
    const ranks = display.refNameRanks
    stageDetailRegion(
      display,
      1,
      testWireRegionData(
        [
          {
            startBp: 200,
            refSeq: 'ACG',
            rows: [{ sampleId: 'hg38', seq: 'ACG', srcRefName: 'chr1' }],
          },
        ],
        { coverage: emptyMafCoverage(200) },
      ),
    )
    expect(display.refNameRanks).toBe(ranks)
    expect(display.encodedUpload.get(0)).toBe(before)
    dispose()
  })
})
