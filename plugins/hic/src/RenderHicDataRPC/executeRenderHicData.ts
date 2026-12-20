import { getAdapter } from '@jbrowse/core/data_adapters/dataAdapterCache'
import { withProgress } from '@jbrowse/core/util'
import { checkAbortSignal } from '@jbrowse/core/util/aborting'
import { rpcResult, transferableBuffers } from '@jbrowse/core/util/librpc'

import {
  INSTANCE_STRIDE_WORDS,
  setInstanceCount,
  setInstancePosition,
} from '../LinearHicDisplay/components/shaders/hic.iface.generated.ts'
import { buildResultRegions, mirrorCellBase } from '../regionOffsets.ts'
import { computeCountStats } from './countStats.ts'

import type HicAdapter from '../HicAdapter/HicAdapter.ts'
import type { RegionPairContacts } from '../HicAdapter/HicAdapter.ts'
import type { HicDataResult, RegionPairRun } from './types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { RpcResult } from '@jbrowse/core/util/librpc'

function readsContactMatrices(
  adapter: object,
): adapter is Pick<HicAdapter, 'getMultiRegionContactRecords'> {
  return 'getMultiRegionContactRecords' in adapter
}

export async function executeRenderHicData({
  pluginManager,
  args,
}: {
  pluginManager: PluginManager
  args: RpcExecuteArgs<'RenderHicData'>
}): Promise<RpcResult<HicDataResult>> {
  const {
    sessionId,
    adapterConfig,
    regions,
    axisBlocks,
    originBp,
    binSize,
    normalization,
    field,
    quantile,
    floors = {},
    signal,
    statusCallback,
  } = args

  const { dataAdapter } = await getAdapter(
    pluginManager,
    sessionId,
    adapterConfig,
    args.sequenceAdapter,
  )
  if (!readsContactMatrices(dataAdapter)) {
    throw new Error(
      `RenderHicData reads a HicAdapter, not ${String(adapterConfig.type)}`,
    )
  }
  const { pairs, numContacts, appliedNormalizations } =
    await dataAdapter.getMultiRegionContactRecords(regions, {
      resolution: binSize,
      normalization,
      expected: field === 'observed/expected',
      control: field === 'observed/control',
      signal,
      statusCallback,
    })
  checkAbortSignal(signal)

  // A file with no baseline at this binsize, no expected values or no control
  // matrix, paints its counts and says so; one missing it for some pairs
  // leaves those pairs out, since a count on a ratio ramp would read as
  // enrichment.
  const hasBaseline = (pair: RegionPairContacts) =>
    field === 'observed/expected' ? !!pair.expected : !!pair.control
  const withinChromosome = (pair: RegionPairContacts) =>
    regions[pair.region1Idx]!.refName === regions[pair.region2Idx]!.refName
  const deciding =
    field === 'observed/expected' && pairs.some(withinChromosome)
      ? pairs.filter(withinChromosome)
      : pairs
  const appliedField =
    field !== 'observed' &&
    (deciding.length === 0 || deciding.some(hasBaseline))
      ? field
      : 'observed'
  const overExpected = appliedField === 'observed/expected'
  const overControl = appliedField === 'observed/control'
  // the two counts a control ratio was made of, for the hover
  const observedOut = overControl ? new Float32Array(numContacts) : undefined
  const controlOut = overControl ? new Float32Array(numContacts) : undefined

  // a floor read as its bound and whether the bound itself is out, so the
  // loop makes two compares; an unset floor passes every count
  const obsMin = floors.observed?.min ?? Number.NEGATIVE_INFINITY
  const obsStrict = floors.observed?.strict ?? false
  const ctrlMin = floors.control?.min ?? Number.NEGATIVE_INFINITY
  const ctrlStrict = floors.control?.strict ?? false

  const w = binSize / Math.SQRT2
  const resultRegions = buildResultRegions(regions, axisBlocks, binSize)
  const packed = new Float32Array(numContacts * INSTANCE_STRIDE_WORDS)
  const pairRuns: RegionPairRun[] = []
  const drawnNormalizations = new Set<string>()
  let at = 0

  await withProgress(
    {
      label: 'Building contact matrix',
      total: numContacts,
      statusCallback,
      signal,
    },
    report => {
      const pack = ({
        region1Idx,
        region2Idx,
        appliedNormalization,
        bin1,
        bin2,
        counts,
        expected,
        control,
      }: RegionPairContacts) => {
        // Hoisted so the loop reads one array or one number: within a
        // chromosome the expected count indexes by distance, between
        // chromosomes it is the map's average, as straw has it; scaling that
        // average by the vectors' means was declined for that reason.
        const byDistance =
          expected?.kind === 'intra' ? expected.values : undefined
        const firstDistance =
          expected?.kind === 'intra' ? expected.firstDistance : 0
        const average = expected?.kind === 'inter' ? expected.average : 1
        // Both counts in contacts, scaled to the two libraries' geometric-mean
        // depth, then a pseudocount of 1 so a cell one condition lacks still
        // divides.
        // Adding the 1 to each map's average contact instead, as Juicebox's
        // advanced (Observed+1)/(Control+1) mode does, swamps the depth at any
        // binsize under one contact per bin pair: tried here first, it painted
        // the deeper library's partner depleted everywhere. Scaling both
        // halves of the way keeps A over B the inverse of B over A.
        const ctrlCounts = control?.counts
        const toMean = control
          ? Math.sqrt(control.controlDepth / control.depth)
          : 1
        const gain = control ? control.contactsPerCount * toMean : 1
        const controlGain = control
          ? control.controlContactsPerCount / toMean
          : 1
        const r1 = resultRegions[region1Idx]!
        const r2 = resultRegions[region2Idx]!
        const off1 = r1.combinedOffset
        const off2 = r2.combinedOffset
        const mirror1 = mirrorCellBase(r1, w)
        const mirror2 = mirrorCellBase(r2, w)
        const start = at
        for (let k = 0; k < bin1.length; k++) {
          const count = counts[k]!
          // NaN is the .hic no-value marker, which `@gmod/hic` filters only on
          // its dense path
          if (
            Number.isNaN(count) ||
            count < obsMin ||
            (obsStrict && count === obsMin)
          ) {
            continue
          }
          let value = count
          if (overExpected) {
            const e = byDistance
              ? byDistance[Math.abs(bin2[k]! - bin1[k]!) - firstDistance]!
              : average
            value = count / e
            // a zero expected count makes no ratio
            if (!Number.isFinite(value)) {
              continue
            }
          } else if (ctrlCounts) {
            const ctrl = ctrlCounts[k]!
            if (
              Number.isNaN(ctrl) ||
              ctrl < ctrlMin ||
              (ctrlStrict && ctrl === ctrlMin)
            ) {
              continue
            }
            value = (count * gain + 1) / (ctrl * controlGain + 1)
            observedOut![at] = count
            controlOut![at] = ctrl
          }
          const u1 = (bin1[k]! + off1) * w
          const u2 = (bin2[k]! + off2) * w
          const m1 = r1.reversed ? mirror1 - u1 : u1
          const m2 = r2.reversed ? mirror2 - u2 : u2
          // Only a pair inside one reversed region can come out of order, and
          // the matrix is symmetric, so re-canonicalize to stay above the axis.
          setInstancePosition(packed, at, Math.min(m1, m2), Math.max(m1, m2))
          setInstanceCount(packed, at, value)
          at++
        }
        if (at > start) {
          drawnNormalizations.add(appliedNormalization)
          pairRuns.push({
            region1Idx,
            region2Idx,
            start,
            end: at,
            expected: overExpected ? expected : undefined,
          })
        }
      }
      let read = 0
      for (const pair of pairs) {
        if (appliedField === 'observed' || hasBaseline(pair)) {
          pack(pair)
        }
        read += pair.bin1.length
        report(read)
      }
    },
  )

  const instances = packed.subarray(0, at * INSTANCE_STRIDE_WORDS)
  const { minScore, maxScore, quantileScore } = computeCountStats(
    instances,
    at,
    quantile,
  )
  const drawn = appliedNormalizations.filter(n => drawnNormalizations.has(n))
  const operands =
    observedOut && controlOut
      ? {
          observed: observedOut.subarray(0, at),
          control: controlOut.subarray(0, at),
        }
      : undefined

  const value: HicDataResult = {
    instances,
    numContacts: at,
    minScore,
    maxScore,
    quantileScore,
    quantile,
    binWidth: w,
    originBp,
    binSize,
    appliedNormalizations: drawn.length > 0 ? drawn : appliedNormalizations,
    appliedField,
    operands,
    regions: resultRegions,
    pairRuns,
  }
  // An expected vector is read fresh per call (`getExpectedValues` allocates
  // it), so moving it is safe; one shared by several runs is listed once.
  return rpcResult(
    value,
    transferableBuffers([
      value,
      operands,
      ...pairRuns.map(run => run.expected),
    ]),
  )
}
