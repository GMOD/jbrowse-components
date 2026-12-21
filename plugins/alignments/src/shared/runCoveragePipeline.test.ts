import { readModCovSegments, readSnpSegments } from '@jbrowse/alignments-core'
import { SAM_FLAG_SECONDARY } from '@jbrowse/cigar-utils'
import { packAbgr } from '@jbrowse/core/util/colorBits'

import {
  junctionKindOf,
  splitClassCode,
} from '../features/junctions/junctionClass.ts'
import {
  computeSecondaryDepths,
  runCoveragePipeline,
} from './runCoveragePipeline.ts'

import type { StrandBaseCounts } from './calculateModificationCounts.ts'
import type {
  FeatureData,
  GapData,
  InsertionData,
  ModificationEntry,
} from './webglRpcTypes.ts'
import type { Region } from '@jbrowse/core/util'

// 40 reads spanning the whole region → depth 40 everywhere. A mismatch shared by
// 20 of them at pos 50 → 20/40 = 50% frequency, which survives the depth-40
// threshold (0.3) and lands at round(0.5*255)=128. That exact value (not 0 and
// not 255) proves the frequency was computed from the real depth sweep.
const region: Region = {
  refName: 'chr1',
  start: 0,
  end: 100,
  assemblyName: 'test',
}
const READS = 40
const MISMATCHES = 20
const MISMATCH_POS = 50

const features: FeatureData[] = Array.from({ length: READS }, (_, i) => ({
  id: `r${i}`,
  name: `r${i}`,
  start: 0,
  end: 100,
  flags: 0,
  mapq: 60,
  insertSize: 0,
  pairOrientation: 1,
  strand: 1,
}))

const mismatchArrays = {
  mismatchPositions: new Uint32Array(MISMATCHES).fill(MISMATCH_POS),
  mismatchBases: new Uint8Array(MISMATCHES).fill(65), // 'A'
}
const interbaseArrays = {
  interbasePositions: new Uint32Array(0),
  interbaseTypes: new Uint8Array(0),
}
const gapArrays = {
  gapPositions: new Uint32Array(0),
  gapTypes: new Uint8Array(0),
}

const baseArgs = {
  features,
  gaps: [] as GapData[],
  insertions: [] as InsertionData[],
  softclips: [],
  hardclips: [],
  modifications: [],
  modBaseCounts: new Map<number, StrandBaseCounts>(),
  bisulfiteCallCounts: new Map<number, number>(),
  simplexModifications: new Set<string>(),
  region,
  mismatchArrays,
  interbaseArrays,
  gapArrays,
  statusCallback: () => {},
  signal: undefined,
}

describe('runCoveragePipeline coverage-band gate', () => {
  test('showCoverage off skips the band but keeps frequencies identical', async () => {
    const withBand = await runCoveragePipeline({
      ...baseArgs,
      showCoverage: true,
    })
    const noBand = await runCoveragePipeline({
      ...baseArgs,
      showCoverage: false,
    })

    // The band-off run allocates none of the per-bp depth buffer that trips the
    // GPU device-limit crash at whole-chromosome scale.
    expect(withBand.coverage.depths.length).toBe(100)
    expect(noBand.coverage.depths.length).toBe(0)
    // Asserted on the packed buffers because they are the only form these
    // layers ship in — the compute results stay inside computeCoverageBand.
    const packedOff = noBand.coverageAreaPacked
    expect(packedOff.coveragePackedBuffer.byteLength).toBe(0)
    expect(packedOff.snpPackedBuffer.byteLength).toBe(0)
    expect(packedOff.interbasePackedBuffer.byteLength).toBe(0)
    expect(packedOff.modCovPackedBuffer.byteLength).toBe(0)
    expect(noBand.junctionArrays.junctionX1.length).toBe(0)

    // With the band on, the SNP segment IS produced (50% variant at depth 40).
    const snp = readSnpSegments(withBand.coverageAreaPacked.snpPackedBuffer)
    expect(snp).toHaveLength(1)
    expect(snp[0]!.position).toBe(MISMATCH_POS)
    expect(snp[0]!.height).toBeCloseTo(MISMATCHES / READS)

    // The critical coupling: the low-frequency pileup fade must not depend on
    // whether the coverage band is drawn. Frequencies are byte-identical, and
    // the depth-derived 128 (50% of 255) confirms they read the real depth.
    expect(Array.from(noBand.mismatchFrequencies)).toEqual(
      new Array(MISMATCHES).fill(128),
    )
    expect(Array.from(noBand.mismatchFrequencies)).toEqual(
      Array.from(withBand.mismatchFrequencies),
    )
    expect(Array.from(noBand.interbaseFrequencies)).toEqual(
      Array.from(withBand.interbaseFrequencies),
    )
    expect(Array.from(noBand.gapFrequencies)).toEqual(
      Array.from(withBand.gapFrequencies),
    )
  })
})

// The arcs draw in a strip of their own without the band, so the junctions
// outlive it; they go only when nothing draws them.
test('the junctions run without the coverage band, unless asked not to', async () => {
  const gaps: GapData[] = [
    {
      readIndex: 0,
      start: 20,
      end: 60,
      type: 'skip',
      strand: 1,
      featureStrand: 1,
    },
  ]
  const run = (junctions: boolean) =>
    runCoveragePipeline({ ...baseArgs, gaps, showCoverage: false, junctions })
  const kept = await run(true)
  expect(kept.coverage.depths.length).toBe(0)
  expect(Array.from(kept.junctionArrays.junctionX1)).toEqual([20])
  expect((await run(false)).junctionArrays.junctionX1.length).toBe(0)
})

test('a deletion of SV size the reads carry is a junction of its own', async () => {
  const deletion = (readIndex: number): GapData => ({
    readIndex,
    start: 20,
    end: 80,
    type: 'deletion',
    strand: 1,
    featureStrand: 1,
  })
  const { junctionArrays } = await runCoveragePipeline({
    ...baseArgs,
    gaps: [deletion(0), deletion(1)],
    showCoverage: false,
  })
  expect([
    ...junctionArrays.junctionX1,
    ...junctionArrays.junctionX2,
    ...junctionArrays.junctionCounts,
  ]).toEqual([20, 80, 2])
  expect(junctionKindOf(junctionArrays.junctionSplitClass[0]!)).toBe(
    'gapDeletion',
  )
})

test.each([true, false])(
  'a split junction ships the depth at its feet, coverage band shown %s',
  async showCoverage => {
    const { junctionArrays } = await runCoveragePipeline({
      ...baseArgs,
      showCoverage,
      splitJunctions: [
        {
          start: 20,
          end: 80,
          splitClass: splitClassCode('splitInvLL'),
          n: 3,
          partnerRefName: '',
          startFoot: 0,
          endFoot: 0,
          mapq0: [0, 0],
        },
      ],
    })
    expect([...junctionArrays.junctionDepths]).toEqual([READS])
  },
)

describe('runCoveragePipeline bisulfite mod coverage', () => {
  // 30 methylated + 10 unmethylated C->T calls at one position, and NO base-count
  // pileup (baseArgs.modBaseCounts is empty). The bisulfite path must fill the
  // whole bar 0.75/0.25 from the calls alone — the modBAM path would need the
  // base counts and would cap the methylated share near 0.5.
  function bisulfiteCalls(pos: number) {
    const at = (noMod: boolean, count: number, color: number) =>
      Array.from({ length: count }, (_, readIndex): ModificationEntry => ({
        readIndex,
        position: pos,
        base: 'C',
        modType: 'm',
        strand: 1,
        color,
        prob: 1,
        noMod,
      }))
    return [
      ...at(false, 30, packAbgr(255, 0, 0, 255)),
      ...at(true, 10, packAbgr(0, 0, 255, 255)),
    ]
  }

  test('bisulfite mod coverage fills the whole coverage bar from C->T calls alone', async () => {
    const out = await runCoveragePipeline({
      ...baseArgs,
      modifications: bisulfiteCalls(MISMATCH_POS),
      bisulfiteCallCounts: new Map([[MISMATCH_POS, 40]]),
      showCoverage: true,
      modCoverage: 'bisulfite',
    })
    const segments = readModCovSegments(
      out.coverageAreaPacked.modCovPackedBuffer,
    )
    expect(segments).toHaveLength(2)
    const heights = segments.map(s => s.height)
    expect(heights[0]).toBeCloseTo(0.75) // methylated, bottom
    expect(heights[1]).toBeCloseTo(0.25) // unmethylated, top
    expect(heights[0]! + heights[1]!).toBeCloseTo(1)
  })

  test('single-color: the tally still reaches the height arithmetic', async () => {
    // Single-color mode paints only the 30 methylated marks, so the 40-call
    // tally is the pipeline's ONLY way to know the level is 0.75. If it stops
    // being threaded through, the bar comes back at full height.
    const out = await runCoveragePipeline({
      ...baseArgs,
      modifications: bisulfiteCalls(MISMATCH_POS).filter(m => !m.noMod),
      bisulfiteCallCounts: new Map([[MISMATCH_POS, 40]]),
      showCoverage: true,
      modCoverage: 'bisulfite',
    })
    const segments = readModCovSegments(
      out.coverageAreaPacked.modCovPackedBuffer,
    )
    expect(segments).toHaveLength(1)
    expect(segments[0]!.height).toBeCloseTo(0.75)
  })
})

describe('the secondary-alignment depth', () => {
  const read = (start: number, end: number, flags = 0): FeatureData => ({
    id: `${start}-${end}-${flags}`,
    start,
    end,
    flags,
    mapq: 60,
    insertSize: 0,
    pairOrientation: 1,
    strand: 1,
  })
  const gap = (readIndex: number, start: number, end: number): GapData => ({
    readIndex,
    start,
    end,
    type: 'deletion',
    strand: 1,
    featureStrand: 1,
  })
  const mixed = [
    read(0, 10),
    read(2, 8, SAM_FLAG_SECONDARY),
    read(4, 10, SAM_FLAG_SECONDARY),
    read(0, 10),
  ]

  test('counts the secondary alignments alone, a deletion inside one taken out', () => {
    const depths = computeSecondaryDepths(mixed, [gap(0, 3, 5), gap(2, 6, 8)], {
      start: 0,
      end: 10,
    })
    expect([...depths]).toEqual([0, 0, 1, 1, 2, 2, 1, 1, 1, 1])
  })

  test('is empty for reads holding no secondary alignment', () => {
    expect(
      computeSecondaryDepths([read(0, 10), read(2, 8)], [], {
        start: 0,
        end: 10,
      }),
    ).toHaveLength(0)
  })

  test('ships as the runs the tooltip reads', async () => {
    const result = await runCoveragePipeline({
      ...baseArgs,
      features: mixed,
      region: { ...region, end: 10 },
      showCoverage: true,
    })
    expect([...result.secondaryDepthRuns.secondaryDepthRunStarts]).toEqual([
      2, 4, 8, 10,
    ])
    expect([...result.secondaryDepthRuns.secondaryDepthRunValues]).toEqual([
      1, 2, 1, 0,
    ])
  })

  test('a pileup with no secondary alignment ships none of it', async () => {
    const result = await runCoveragePipeline({
      ...baseArgs,
      showCoverage: true,
    })
    expect(result.secondaryDepthRuns.secondaryDepthRunStarts).toHaveLength(0)
    expect(result.secondaryDepthRuns.secondaryDepthRunValues).toHaveLength(0)
  })
})
