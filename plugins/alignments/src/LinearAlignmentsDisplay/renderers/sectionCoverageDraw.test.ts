import { packCoverageBinsForGpu } from '@jbrowse/alignments-core'
import { MockHal } from '@jbrowse/render-core/hal'

import { makePileupDataResult } from '../../RenderAlignmentDataRPC/pileupData.fixture.ts'
import { makeTestRenderState } from '../testUtils.ts'
import {
  ALIGNMENTS_PASSES,
  GpuAlignmentsRenderer,
} from './GpuAlignmentsRenderer.ts'
import { ALIGNMENTS_COVERAGE_MARKS } from './coverageMarks.ts'
import { sectionRegionKey } from './rendererTypes.ts'

import type { AlignmentsSources } from './rendererTypes.ts'

// Each stacked section uploads its coverage passes under its own
// `sectionRegionKey`, and the draw has to read the same key back. The shared
// coverage marks used to draw off `block.displayedRegionIndex`, which is section
// 0's key, so every grouped lane painted the first lane's depth bars over its
// own reads.

const START = 10_000
const COVERAGE_PASS_IDS = new Set(ALIGNMENTS_COVERAGE_MARKS.map(m => m.pass.id))

function laneWithCoverage(depth: number) {
  const depths = new Float32Array([depth])
  return makePileupDataResult({
    readKeys: ['r1'],
    readPositions: new Uint32Array([START, START + 100]),
    readYs: new Uint16Array([0]),
    coverageDepths: depths,
    coverageStartPos: START,
    coverageMaxDepth: depth,
    coverageGpuBinCount: 1,
    coveragePackedBuffer: packCoverageBinsForGpu(depths, depth, START, 1),
  })
}

const BLOCK = {
  displayedRegionIndex: 0,
  start: START,
  end: START + 100,
  screenStartPx: 0,
  screenEndPx: 200,
  reversed: false,
}

function twoSections(): AlignmentsSources {
  return {
    sections: [
      {
        groupKey: 'split',
        laidOutPileupMap: new Map([[0, laneWithCoverage(24)]]),
        arcFeeds: new Map(),
        junctionFeeds: new Map(),
        connectorFeeds: new Map(),
      },
      {
        groupKey: 'unsplit',
        laidOutPileupMap: new Map([[0, laneWithCoverage(8)]]),
        arcFeeds: new Map(),
        junctionFeeds: new Map(),
        connectorFeeds: new Map(),
      },
    ],
  }
}

function section(top: number) {
  return {
    pileupTopOffset: top + 50,
    coverageTopOffset: top,
    pileupClipTop: top + 50,
    pileupClipHeight: 50,
    connectorClipHeight: 0,
  }
}

test('each stacked section draws its coverage off its own region key', () => {
  const hal = new MockHal(ALIGNMENTS_PASSES)
  const renderer = new GpuAlignmentsRenderer(hal)
  renderer.upload('sources', twoSections())
  renderer.renderBlocks(
    [BLOCK],
    makeTestRenderState({
      canvasHeight: 200,
      coverage: { height: 50, domainMin: 0, domainMax: 24 },
      sections: [section(0), section(100)],
    }),
  )
  const coverageKeys = hal
    .callsOf('drawPass')
    .filter(c => COVERAGE_PASS_IDS.has(String(c.args[0])))
    .map(c => c.args[1])
  expect(coverageKeys).toContain(sectionRegionKey(0, 0))
  expect(coverageKeys).toContain(sectionRegionKey(1, 0))
  expect(new Set(coverageKeys).size).toBe(2)
})

// Keys follow the lane, so once the first lane is hidden the remaining lane,
// now drawn first, still reads the key it uploaded under.
test('a lane drawn in a new position reads the key it uploaded under', () => {
  const hal = new MockHal(ALIGNMENTS_PASSES)
  const renderer = new GpuAlignmentsRenderer(hal)
  const both = twoSections()
  renderer.upload('sources', both)
  renderer.upload('sources', { sections: [both.sections[1]!] })
  hal.calls = []
  renderer.renderBlocks(
    [BLOCK],
    makeTestRenderState({
      canvasHeight: 200,
      coverage: { height: 50, domainMin: 0, domainMax: 24 },
      sections: [section(0)],
    }),
  )
  const coverageKeys = hal
    .callsOf('drawPass')
    .filter(c => COVERAGE_PASS_IDS.has(String(c.args[0])))
    .map(c => c.args[1])
  expect(new Set(coverageKeys)).toEqual(new Set([sectionRegionKey(1, 0)]))
})
