import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import RpcMethodTypeWithRenameRegions from '@jbrowse/core/pluggableElementTypes/RpcMethodTypeWithRenameRegions'
import { overByteBudget, totalRegionBytes } from '@jbrowse/core/rpc/byteBudget'
import { createStatusFanOut, updateStatus } from '@jbrowse/core/util'

import { processFeaturesToFasta } from '../util/processFeaturesToFasta.ts'

import type { BaseMafRpcArgs, MafRow } from '../types.ts'
import type { FastaResult } from '../util/processFeaturesToFasta.ts'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { RegionTooLargeResult } from '@jbrowse/core/rpc/byteBudget'

declare module '@jbrowse/core/rpc/RpcRegistry' {
  interface RpcRegistry {
    MafGetSequences: {
      args: MafGetSequencesArgs
      return: MafSequences | RegionTooLargeResult
    }
  }
}

export interface MafGetSequencesArgs extends BaseMafRpcArgs {
  samples: MafRow[]
  showAllLetters: boolean
  includeInsertions?: boolean
}

/** The regions' columns end to end, in the order asked. */
export interface MafSequences extends FastaResult {
  /** each region's first column */
  regionStartCols: number[]
}

function joinRegions(perRegion: FastaResult[], rowCount: number): MafSequences {
  const regionStartCols: number[] = []
  let cols = 0
  for (const { colToGenomePos } of perRegion) {
    regionStartCols.push(cols)
    cols += colToGenomePos.length
  }
  return {
    rows: Array.from({ length: rowCount }, (_, i) =>
      perRegion.map(r => r.rows[i]!).join(''),
    ),
    colToGenomePos: perRegion.flatMap(r => r.colToGenomePos),
    regionStartCols,
  }
}

/**
 * The widget's read of the alignment, gated like the three tiers the display
 * fetches. It is the same file and the same span, and it was the one MAF read
 * that measured nothing: `getFeaturesArray` pulled the whole span, and
 * `processFeaturesToFasta` then preallocated one byte per sample per base
 * before it looked at a feature — 2.3 GB in the worker for a 5 Mb window over
 * HPRC's 464 haplotypes, from a menu item that was offered at every zoom. The
 * regions are budgeted together, since the reply holds them all at once.
 */
export default class MafGetSequences extends RpcMethodTypeWithRenameRegions<'MafGetSequences'> {
  name = 'MafGetSequences' as const

  async execute(
    args: RpcExecuteArgs<'MafGetSequences'>,
  ): Promise<MafSequences | RegionTooLargeResult> {
    const {
      samples,
      regions,
      showAllLetters,
      includeInsertions,
      byteLimit,
      signal,
      statusCallback,
    } = args
    const dataAdapter = await getFeatureAdapterOrThrow({
      ...args,
      pluginManager: this.pluginManager,
    })

    if (byteLimit !== undefined) {
      const bytes = await updateStatus(
        'Downloading index',
        statusCallback,
        () =>
          totalRegionBytes(dataAdapter, regions, { signal, statusCallback }),
        signal,
      )
      if (overByteBudget(bytes, byteLimit)) {
        return { regionTooLarge: true, bytes }
      }
    }

    const slot = createStatusFanOut(statusCallback)
    const perRegion = await Promise.all(
      regions.map(async region =>
        processFeaturesToFasta({
          features: await dataAdapter.getFeaturesArray(region, {
            ...args,
            statusCallback: slot(),
          }),
          samples,
          regions: [region],
          showAllLetters,
          includeInsertions,
        }),
      ),
    )
    return joinRegions(perRegion, samples.length)
  }
}
