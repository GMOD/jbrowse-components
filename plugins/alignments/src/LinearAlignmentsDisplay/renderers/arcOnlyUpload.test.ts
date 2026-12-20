import { MockHal } from '@jbrowse/render-core/hal'

import { makePileupDataResult } from '../../RenderAlignmentDataRPC/pileupData.fixture.ts'
import { buildArcBandFeeds } from '../../features/arcs/bandFeed.ts'
import { ARC_SHAPE_ARC } from '../../features/arcs/shapes.ts'
import { emptyArcsUploadData } from '../../features/arcs/types.ts'
import { LINKED_READ_LINE_MARK } from '../../features/linkedReads/mark.ts'
import { emptyLinkedReadLinesUploadData } from '../../features/linkedReads/types.ts'
import { READ_MARK } from '../../features/read/mark.ts'
import { makeTestPalette } from '../testUtils.ts'
import {
  ALIGNMENTS_PASSES,
  GpuAlignmentsRenderer,
} from './GpuAlignmentsRenderer.ts'
import { ARC_BAND_MARKS } from './arcMarks.ts'
import { ALIGNMENTS_COVERAGE_MARKS } from './coverageMarks.ts'
import { PILEUP_MARKS } from './pileupMarks.ts'

import type { PileupDataResult } from '../../RenderAlignmentDataRPC/types.ts'
import type { ArcBandFeed } from '../../features/arcs/bandFeed.ts'
import type { AlignmentsSources } from './rendererTypes.ts'

/**
 * The upload memo's narrow paths, from the arc band's side.
 *
 * The band's feeds are rebuilt for every arc-tier setting — the
 * `minInterchromSupport` slider is a new object per drag frame — and reach
 * `syncRegion` with the identical laid-out pileup, so anything that repacks the
 * eighteen pileup and coverage passes for them is repacking the whole region
 * for a change confined to the band.
 *
 * The other half is the invariant the wide path exists for: a band switched off
 * must not leave its buffers behind. The narrow path has no whole-region wipe to
 * release them with, so it uploads the empty feed and relies on `uploadBuffer`
 * releasing the prior buffer before it reads the count.
 */

const START = 10_000

const ARC_PASS_IDS = ARC_BAND_MARKS.map(m => m.pass.id)

function oneArc(x2: number): ArcBandFeed {
  const arcs = {
    ...emptyArcsUploadData(),
    arcX1: new Uint32Array([START + 10]),
    arcX2: new Uint32Array([x2]),
    arcColorTypes: new Uint8Array([0]),
    arcShapeTypes: new Uint8Array([ARC_SHAPE_ARC]),
    arcYBp: new Uint32Array([50]),
    arcSpanBp: new Uint32Array([50]),
    arcSupport: new Uint32Array([1]),
    numArcs: 1,
  }
  return buildArcBandFeeds({
    byRegion: new Map([[0, arcs]]),
    crossRegion: [],
    displayed: [
      {
        refName: 'ctgA',
        start: START,
        end: START + 100,
        displayedRegionIndex: 0,
      },
    ],
    colors: makeTestPalette(),
  }).get(0)!
}

function onePileup() {
  return makePileupDataResult({
    readKeys: ['r1'],
    readPositions: new Uint32Array([START, START + 100]),
    readYs: new Uint16Array([0]),
    readFillColors: new Uint32Array([0xff0000ff]),
    readColorCategories: new Uint8Array([0]),
  })
}

function sources(
  data: PileupDataResult | undefined,
  arcs: ArcBandFeed | undefined,
): AlignmentsSources {
  return {
    sections: [
      {
        groupKey: '',
        laidOutPileupMap: data ? new Map([[0, data]]) : new Map(),
        arcFeeds: arcs ? new Map([[0, arcs]]) : new Map(),
        junctionFeeds: new Map(),
        connectorFeeds: new Map(),
      },
    ],
  }
}

// A renderer that has already uploaded the region once, plus a fresh call log —
// every assertion below is about what the SECOND upload costs.
function primed(data: PileupDataResult, arcs: ArcBandFeed) {
  const hal = new MockHal(ALIGNMENTS_PASSES)
  const renderer = new GpuAlignmentsRenderer(hal)
  renderer.upload('sources', sources(data, arcs))
  hal.calls = []
  return { hal, renderer }
}

function uploadedPasses(hal: MockHal) {
  return hal.callsOf('uploadBuffer').map(c => c.args[1])
}

describe('an arc-only change uploads only the arc passes', () => {
  it('re-uploads the band and nothing else for a new arcs object', () => {
    const data = onePileup()
    const { hal, renderer } = primed(data, oneArc(START + 60))
    renderer.upload('sources', sources(data, oneArc(START + 80)))
    expect(uploadedPasses(hal)).toEqual(ARC_PASS_IDS)
    expect(hal.callsOf('deleteRegion')).toHaveLength(0)
  })

  it('skips the band entirely when neither moved', () => {
    const data = onePileup()
    const arcs = oneArc(START + 60)
    const { hal, renderer } = primed(data, arcs)
    renderer.upload('sources', sources(data, arcs))
    expect(uploadedPasses(hal)).toEqual([])
  })

  it('takes both narrow paths when a recolor and an arc change land together', () => {
    const data = onePileup()
    const { hal, renderer } = primed(data, oneArc(START + 60))
    renderer.upload(
      'sources',
      sources(
        { ...data, readFillColors: new Uint32Array([0xff00ff00]) },
        oneArc(START + 80),
      ),
    )
    expect(uploadedPasses(hal)).toEqual([READ_MARK.pass.id, ...ARC_PASS_IDS])
    expect(hal.callsOf('deleteRegion')).toHaveLength(0)
  })
})

describe('a band switched off leaves nothing drawable', () => {
  it('drops every arc buffer while the pileup keeps its own', () => {
    const data = onePileup()
    const { hal, renderer } = primed(data, oneArc(START + 60))
    renderer.upload('sources', sources(data, undefined))
    for (const passId of ARC_PASS_IDS) {
      expect({ passId, count: hal.getBufferCount(0, passId) }).toEqual({
        passId,
        count: 0,
      })
    }
    expect(hal.getBufferCount(0, READ_MARK.pass.id)).toBe(1)
  })
})

// The straight-line records spread over the laid-out data after the color
// bake, so a curved-connector toggle lands inside one layout run.
describe('a connector-only change uploads only the line pass', () => {
  const withLine = (data: PileupDataResult) => ({
    ...data,
    linkedReadLinePositions: new Uint32Array([START + 10, START + 60]),
    linkedReadLineYs: new Uint16Array([0, 0]),
    linkedReadLineColorTypes: new Uint16Array([1]),
    numLinkedReadLines: 1,
  })

  it('uploads the lines and nothing else when they appear', () => {
    const data = onePileup()
    const arcs = oneArc(START + 60)
    const { hal, renderer } = primed(data, arcs)
    renderer.upload('sources', sources(withLine(data), arcs))
    expect(uploadedPasses(hal)).toEqual([LINKED_READ_LINE_MARK.pass.id])
    expect(hal.callsOf('deleteRegion')).toHaveLength(0)
  })

  it('drops the line buffer and keeps the rest when they go', () => {
    const data = withLine(onePileup())
    const arcs = oneArc(START + 60)
    const { hal, renderer } = primed(data, arcs)
    renderer.upload(
      'sources',
      sources({ ...data, ...emptyLinkedReadLinesUploadData() }, arcs),
    )
    expect(uploadedPasses(hal)).toEqual([LINKED_READ_LINE_MARK.pass.id])
    expect(hal.getBufferCount(0, LINKED_READ_LINE_MARK.pass.id)).toBe(0)
    expect(hal.getBufferCount(0, READ_MARK.pass.id)).toBe(1)
  })
})

const PILEUP_PASS_IDS = PILEUP_MARKS.map(m => m.pass.id)
// the clip strip draws off the depth bars' buffer and uploads none
const COVERAGE_PASS_IDS = ALIGNMENTS_COVERAGE_MARKS.filter(
  m => !m.bufferOf,
).map(m => m.pass.id)

describe('a new layout run repacks only what it changed', () => {
  it('repacks the pileup passes and keeps the coverage of the same fetch', () => {
    const data = onePileup()
    const arcs = oneArc(START + 60)
    const { hal, renderer } = primed(data, arcs)
    renderer.upload(
      'sources',
      sources({ ...data, readYs: new Uint16Array([1]) }, arcs),
    )
    expect(hal.callsOf('deleteRegion')).toHaveLength(0)
    expect(new Set(uploadedPasses(hal))).toEqual(new Set(PILEUP_PASS_IDS))
  })

  it('repacks the coverage passes too for a new fetch', () => {
    const arcs = oneArc(START + 60)
    const { hal, renderer } = primed(onePileup(), arcs)
    renderer.upload('sources', sources(onePileup(), arcs))
    expect(hal.callsOf('deleteRegion')).toHaveLength(0)
    expect(new Set(uploadedPasses(hal))).toEqual(
      new Set([...PILEUP_PASS_IDS, ...COVERAGE_PASS_IDS]),
    )
  })

  it('wipes a region whose pileup went away', () => {
    const arcs = oneArc(START + 60)
    const { hal, renderer } = primed(onePileup(), arcs)
    renderer.upload('sources', sources(undefined, arcs))
    expect(hal.callsOf('deleteRegion')).toHaveLength(1)
    expect(hal.getBufferCount(0, READ_MARK.pass.id)).toBe(0)
  })
})

// Region keys follow the lane, not its stacking position, so a lane hidden
// or moved leaves every other lane's buffers and memo where they were.
describe('a lane hidden or moved re-uploads nothing else', () => {
  function lanes(...entries: [string, PileupDataResult][]): AlignmentsSources {
    return {
      sections: entries.map(([groupKey, data]) => ({
        groupKey,
        laidOutPileupMap: new Map([[0, data]]),
        arcFeeds: new Map(),
        junctionFeeds: new Map(),
        connectorFeeds: new Map(),
      })),
    }
  }

  it('keeps the other lanes when one is hidden, then when they reorder', () => {
    const a = onePileup()
    const b = onePileup()
    const c = onePileup()
    const hal = new MockHal(ALIGNMENTS_PASSES)
    const renderer = new GpuAlignmentsRenderer(hal)
    renderer.upload('sources', lanes(['a', a], ['b', b], ['c', c]))
    hal.calls = []

    renderer.upload('sources', lanes(['b', b], ['c', c]))
    expect(uploadedPasses(hal)).toEqual([])
    // only lane a's key is released
    expect(hal.callsOf('deleteRegion')).toHaveLength(1)

    renderer.upload('sources', lanes(['c', c], ['b', b]))
    expect(uploadedPasses(hal)).toEqual([])
    expect(hal.callsOf('deleteRegion')).toHaveLength(1)
  })
})
