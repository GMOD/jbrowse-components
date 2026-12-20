import {
  computeCoverage,
  computeInterbaseCoverage,
  computeSNPCoverage,
  secondaryDepthRuns,
} from '@jbrowse/alignments-core'
import { SAM_FLAG_SECONDARY } from '@jbrowse/cigar-utils'
import { updateStatus } from '@jbrowse/core/util'

import {
  computeJunctions,
  gapDeletionJunctions,
} from '../features/junctions/compute.ts'
import {
  computeBisulfiteCoverage,
  computeModificationCoverage,
} from '../features/modCoverage/compute.ts'
import { computeFrequenciesAndThresholds } from './computeFrequenciesAndThresholds.ts'
import {
  buildModTooltipIndex,
  emptyModTooltipIndex,
} from './modTooltipIndex.ts'
import { packCoverageAreaForGpu } from './packCoverageArea.ts'

import type { JunctionReference } from '../features/junctions/compute.ts'
import type { SplitJunction } from '../features/junctions/splitJunctions.ts'
import type { StrandBaseCounts } from './calculateModificationCounts.ts'
import type {
  FeatureData,
  GapData,
  HardclipData,
  InsertionData,
  ModificationEntry,
  SoftclipData,
} from './webglRpcTypes.ts'
import type { InterbaseIndicatorRule } from '@jbrowse/alignments-core'
import type { Region, StatusCallback } from '@jbrowse/core/util'

/**
 * Runs the full coverage-area computation pipeline as a single named operation,
 * in step order: compute → freqs → SNP → interbase → mod → mod-tooltip → pack →
 * junctions.
 *
 * Mod coverage runs under a `modCoverage` kind (the modification color modes);
 * a fetch with no modification layer passes none, so `packCoverageAreaForGpu`
 * emits a 0-byte mod-cov pass. The modBAM modifiable/detectable denominator comes from a read-base
 * pileup (`modBaseCounts`, IGV-style), so no reference sequence is needed here;
 * bisulfite divides by `bisulfiteCallCounts` instead, which the extractor
 * tallies because only it knows which reads called which cytosine.
 */
export type ModCoverageKind = 'modifications' | 'bisulfite'

export async function runCoveragePipeline({
  features,
  gaps,
  insertions,
  softclips,
  hardclips,
  modifications,
  modBaseCounts,
  bisulfiteCallCounts,
  simplexModifications,
  region,
  mismatchArrays,
  interbaseArrays,
  gapArrays,
  showCoverage,
  minSupportingReads,
  interbaseIndicators,
  junctions = true,
  modCoverage,
  junctionReference,
  splitJunctions,
  statusCallback,
  signal,
}: {
  features: FeatureData[]
  gaps: GapData[]
  insertions: InsertionData[]
  softclips: SoftclipData[]
  hardclips: HardclipData[]
  modifications: ModificationEntry[]
  modBaseCounts: ReadonlyMap<number, StrandBaseCounts>
  bisulfiteCallCounts: ReadonlyMap<number, number>
  simplexModifications: ReadonlySet<string>
  region: Region
  mismatchArrays: Parameters<typeof computeFrequenciesAndThresholds>[0]
  interbaseArrays: Parameters<typeof computeFrequenciesAndThresholds>[1]
  gapArrays: Parameters<typeof computeFrequenciesAndThresholds>[2]
  showCoverage: boolean
  // The read-count floor's minimum (`RenderAlignmentDataArgs.minSupportingReads`)
  minSupportingReads?: number
  interbaseIndicators?: InterbaseIndicatorRule
  // The junctions, which draw over the band or in a strip of their
  // own without it; see `RenderAlignmentDataArgs.junctions`
  junctions?: boolean
  modCoverage?: ModCoverageKind
  // Reference bases for the junctions' splice motifs; fetched by the executor
  // only when the region carries a skip gap, so DNA-seq never pays for it.
  junctionReference?: JunctionReference
  splitJunctions?: readonly SplitJunction[]
  statusCallback: StatusCallback | undefined
  signal?: AbortSignal
}) {
  // The per-strand depth sweep (fwd/revDepths) backs the coverage tooltip's
  // strand breakdown, which only exists when the band is drawn — so it runs
  // only when showCoverage is on (each sweep is a full pass over every read).
  const coverage = await updateStatus(
    'Computing coverage',
    statusCallback,
    async () =>
      computeCoverage(features, gaps, region.start, region.end, showCoverage),
    signal,
  )

  // Frequencies read the full per-bp depth sweep at each event position and feed
  // the pileup's low-frequency mismatch/indel fade. They are computed BEFORE the
  // band gate below, so the fade is identical whether or not the coverage band
  // is shown — do not couple it to showCoverage.
  const { mismatchFrequencies, interbaseFrequencies, gapFrequencies } =
    computeFrequenciesAndThresholds(
      mismatchArrays,
      interbaseArrays,
      gapArrays,
      coverage.depths,
      coverage.startPos,
      minSupportingReads,
    )

  // The coverage band — histogram, SNP/interbase/mod segments, and the per-bp
  // GPU depth buffer — only renders when showCoverage is on (the
  // LGVSyntenyDisplay default is off). The per-bp buffer alone is regionWidth×8
  // bytes and overflows the GPU device limit at whole-chromosome scale, so when
  // the band is off we skip every band computation and return an empty coverage
  // depth array; the coverage uploads / packCoverageAreaForGpu / coverageStats all
  // no-op on a zero-length depth array. The junctions are not part of the
  // band: they still run while the junction arcs draw in their own strip.
  const band = showCoverage
    ? computeCoverageBand({
        coverage,
        secondaryDepths: computeSecondaryDepths(features, gaps, region),
        mismatchArrays,
        insertions,
        softclips,
        hardclips,
        modifications,
        modBaseCounts,
        bisulfiteCallCounts,
        simplexModifications,
        modCoverage,
        interbaseIndicators,
      })
    : emptyCoverageBand()
  const junctionArrays = computeJunctions(
    junctions ? gaps : [],
    junctionReference,
    junctions
      ? [...(splitJunctions ?? []), ...gapDeletionJunctions(gaps, features)]
      : splitJunctions,
    {
      depths: coverage.depths,
      start: coverage.startPos,
      end: region.end,
    },
  )

  return {
    coverage: showCoverage
      ? coverage
      : {
          depths: new Float32Array(0),
          fwdDepths: undefined,
          revDepths: undefined,
          maxDepth: 0,
          binSize: coverage.binSize,
          startPos: coverage.startPos,
        },
    ...band,
    junctionArrays,
    mismatchFrequencies,
    interbaseFrequencies,
    gapFrequencies,
  }
}

const isSecondary = (f: FeatureData) => (f.flags & SAM_FLAG_SECONDARY) !== 0

/**
 * The depth the secondary alignments alone contribute, from `region.start` like
 * the total's, and empty when the reads hold none. It can end before the
 * total's: past its end the secondary depth is 0.
 */
export function computeSecondaryDepths(
  features: FeatureData[],
  gaps: GapData[],
  region: Pick<Region, 'start' | 'end'>,
) {
  return features.some(isSecondary)
    ? computeCoverage(
        features.filter(isSecondary),
        gaps.filter(g => isSecondary(features[g.readIndex]!)),
        region.start,
        region.end,
      ).depths
    : new Float32Array(0)
}

// The position-aggregate coverage-band passes: SNP/interbase/mod segments,
// the mod tooltip, and the packed GPU buffers. Split out so the
// showCoverage gate in runCoveragePipeline reads as one branch rather than
// interleaving with the always-run frequency computation.
function computeCoverageBand({
  coverage,
  secondaryDepths,
  mismatchArrays,
  insertions,
  softclips,
  hardclips,
  modifications,
  modBaseCounts,
  bisulfiteCallCounts,
  simplexModifications,
  modCoverage,
  interbaseIndicators,
}: {
  coverage: ReturnType<typeof computeCoverage>
  secondaryDepths: Float32Array
  mismatchArrays: Parameters<typeof computeFrequenciesAndThresholds>[0]
  insertions: InsertionData[]
  softclips: SoftclipData[]
  hardclips: HardclipData[]
  modifications: ModificationEntry[]
  modBaseCounts: ReadonlyMap<number, StrandBaseCounts>
  bisulfiteCallCounts: ReadonlyMap<number, number>
  simplexModifications: ReadonlySet<string>
  modCoverage?: ModCoverageKind
  interbaseIndicators?: InterbaseIndicatorRule
}) {
  const snpCoverage = computeSNPCoverage(
    mismatchArrays.mismatchPositions,
    mismatchArrays.mismatchBases,
    coverage,
  )
  const interbaseCoverage = computeInterbaseCoverage(
    insertions,
    softclips,
    hardclips,
    coverage,
    interbaseIndicators,
  )

  const modCoverageResult =
    modCoverage === 'bisulfite'
      ? computeBisulfiteCoverage(modifications, bisulfiteCallCounts, coverage)
      : modCoverage === 'modifications'
        ? computeModificationCoverage(
            modifications,
            modBaseCounts,
            coverage,
            simplexModifications,
          )
        : undefined

  const modTooltip =
    buildModTooltipIndex(modifications) ?? emptyModTooltipIndex()

  const coverageAreaPacked = packCoverageAreaForGpu(
    coverage,
    snpCoverage,
    interbaseCoverage,
    modCoverageResult,
  )

  // Only the packed buffers, the interbase denominator and the tooltip index
  // leave here. The three compute results themselves were also
  // returned and nothing downstream read them — `buildCoverageResultFields`
  // ships `coverageAreaPacked` — so returning them kept a second, unpacked
  // spelling of every segment alive across the RPC reply's transferable walk.
  return {
    interbaseMaxCount: interbaseCoverage.maxCount,
    modTooltip,
    coverageAreaPacked,
    secondaryDepthRuns: secondaryDepthRuns(secondaryDepths, coverage.startPos),
  }
}

// Zero-length equivalents of every band field, shaped to match
// computeCoverageBand so buildCoverageResultFields spreads identical field
// names whether or not the band ran. Empty TypedArrays/ArrayBuffers are
// allocated per call (transferableBuffers detaches them on transfer).
function emptyCoverageBand(): ReturnType<typeof computeCoverageBand> {
  return {
    interbaseMaxCount: 0,
    modTooltip: emptyModTooltipIndex(),
    coverageAreaPacked: {
      coverageBinSize: 1,
      coverageGpuBinCount: 0,
      coveragePackedBuffer: new ArrayBuffer(0),
      snpPackedBuffer: new ArrayBuffer(0),
      interbasePackedBuffer: new ArrayBuffer(0),
      indicatorPositions: new Uint32Array(0),
      indicatorTypes: new Float32Array(0),
      modCovPackedBuffer: new ArrayBuffer(0),
    },
    secondaryDepthRuns: {
      secondaryDepthRunStarts: new Uint32Array(0),
      secondaryDepthRunValues: new Float32Array(0),
    },
  }
}
