import { variantsToVcf } from '@jbrowse/alignments-core'
import {
  createStatusFanOut,
  getRpcSessionId,
  getSession,
  toLocale,
} from '@jbrowse/core/util'
import { formatSeqFasta } from '@jbrowse/core/util/formatFastaStrings'
import { onTrackAssembly } from '@jbrowse/display-kit/foundationView'

import { workerInsertSizeBand } from '../shared/groupFeatures.ts'

import type { InsertSizeBand } from '../shared/insertSizeStats.ts'
import type { ConsensusVariant } from '@jbrowse/alignments-core'
import type { Region, StatusCallback } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

// Reads are far heavier than a plain reference fetch, so refuse a whole-
// chromosome consensus outright rather than round-tripping megabases of
// alignments into the worker.
export const MAX_CONSENSUS_BP = 500_000

export interface ConsensusDisplay extends IStateTreeNode {
  adapterConfig: Record<string, unknown>
  readPredicates: FieldPredicate[]
  pinnedInsertSizeBand: InsertSizeBand | undefined
}

export interface ConsensusRequest {
  regions: Region[]
  minDepth?: number
  callFract?: number
  hetFract?: number
  includeInsertions?: boolean
  excludeSecondary?: boolean
  signal?: AbortSignal
  statusCallback?: StatusCallback
}

export interface ConsensusRecord {
  region: Region
  header: string
  seq: string
  variants: ConsensusVariant[]
}

export interface AgentConsensusRequest extends Partial<
  Omit<ConsensusRequest, 'regions'>
> {
  regions?: {
    assemblyName?: string
    refName: string
    start: number
    end: number
  }[]
}

const REQUEST_KEYS = Object.keys({
  regions: true,
  minDepth: true,
  callFract: true,
  hetFract: true,
  includeInsertions: true,
  excludeSecondary: true,
  signal: true,
  statusCallback: true,
} satisfies Record<keyof ConsensusRequest, true>)

/** What the dialog opens on and a scripted request leaves out. */
export const CONSENSUS_DEFAULTS = {
  minDepth: 1,
  callFract: 0.75,
  includeInsertions: true,
  excludeSecondary: true,
}

export async function resolveConsensusRequest(
  display: IStateTreeNode,
  view: {
    initialized: boolean
    visibleRegions: Region[]
    assemblyNames: string[]
  },
  request: AgentConsensusRequest,
): Promise<ConsensusRequest> {
  const unknown = Object.keys(request).filter(k => !REQUEST_KEYS.includes(k))
  if (unknown.length) {
    throw new Error(
      `fetchConsensus takes no ${unknown.join(', ')}; it takes ${REQUEST_KEYS.join(', ')}`,
    )
  }
  const onTrack = onTrackAssembly(display)
  const asked =
    request.regions ??
    (view.initialized
      ? view.visibleRegions.filter(r => onTrack(r.assemblyName))
      : [])
  if (!asked.length) {
    throw new Error("No region of the track's genome on screen — pass regions")
  }
  const { assemblyManager } = getSession(display)
  const regions = await Promise.all(
    asked.map(async r => {
      const name = r.assemblyName ?? view.assemblyNames[0]
      const assembly = name
        ? await assemblyManager.waitForAssembly(name)
        : undefined
      if (!assembly) {
        throw new Error(`Assembly "${name}" could not be loaded`)
      }
      const refName = assembly.getCanonicalRefName2(r.refName)
      if (!assembly.isValidRefName(refName)) {
        throw new Error(`"${r.refName}" is not a sequence in ${assembly.name}`)
      }
      const start = Math.floor(r.start)
      const end = Math.ceil(r.end)
      if (!(start < end)) {
        throw new Error(
          `Region ${r.refName}:${r.start}-${r.end} is empty or reversed; start must be below end`,
        )
      }
      return { assemblyName: assembly.name, refName, start, end }
    }),
  )
  return { ...request, regions }
}

export function consensusTooLargeMessage(totalBp: number) {
  return `Region (${toLocale(totalBp)}bp) is too large for a consensus; use up to ${toLocale(MAX_CONSENSUS_BP)}bp.`
}

export async function fetchConsensus(
  display: ConsensusDisplay,
  {
    regions,
    minDepth = CONSENSUS_DEFAULTS.minDepth,
    callFract = CONSENSUS_DEFAULTS.callFract,
    hetFract,
    includeInsertions = CONSENSUS_DEFAULTS.includeInsertions,
    excludeSecondary = CONSENSUS_DEFAULTS.excludeSecondary,
    signal,
    statusCallback,
  }: ConsensusRequest,
) {
  const totalBp = regions.reduce((a, r) => a + (r.end - r.start), 0)
  if (totalBp > MAX_CONSENSUS_BP) {
    throw new Error(consensusTooLargeMessage(totalBp))
  }
  // The track's active read filter flows through, but its default keeps
  // secondary alignments, unlike samtools. The SECONDARY field is set or
  // dropped rather than left alone, so unchecking includes secondary even when
  // the track itself excluded them.
  const filter: FieldPredicate[] = [
    ...display.readPredicates.filter(p => p.field !== 'flags.SECONDARY'),
    ...(excludeSecondary ? [{ field: 'flags.SECONDARY', equal: false }] : []),
  ]
  const { rpcManager } = getSession(display)
  const sessionId = getRpcSessionId(display)
  const pinnedInsertSizeBand = workerInsertSizeBand(
    undefined,
    filter,
    display.pinnedInsertSizeBand,
  )
  // one status slot per region, so N concurrent consensus calls aggregate
  // into one bar instead of the last writer winning
  const slot = createStatusFanOut(statusCallback)
  const records: ConsensusRecord[] = await Promise.all(
    regions.map(async region => {
      const { consensus, variants } = await rpcManager.call(
        sessionId,
        'GetConsensusSequence',
        {
          adapterConfig: display.adapterConfig,
          regions: [region],
          filter,
          pinnedInsertSizeBand,
          minDepth,
          callFract,
          hetFract,
          includeInsertions,
          signal,
          statusCallback: slot(),
        },
      )
      return {
        region,
        header: `${region.refName}:${region.start + 1}-${region.end} consensus`,
        seq: consensus,
        variants,
      }
    }),
  )
  return {
    records,
    fasta: formatSeqFasta(records),
    vcf: variantsToVcf(
      records.map(r => ({ refName: r.region.refName, variants: r.variants })),
    ),
    variantCount: records.reduce((a, r) => a + r.variants.length, 0),
  }
}
