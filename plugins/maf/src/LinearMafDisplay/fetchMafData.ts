import {
  isRegionRefused,
  largestRegionBytes,
  measuredBytes,
} from '@jbrowse/core/rpc/byteBudget'
import {
  createStatusFanOut,
  getSession,
  isAbortException,
} from '@jbrowse/core/util'
import { deepEqual } from '@jbrowse/core/util/deepEqual'
import {
  callEachRegion,
  fetchRegionsBatched,
  refusalScope,
} from '@jbrowse/display-kit/fetchEachRegion'
import { rpcArgs } from '@jbrowse/display-kit/rpcArgs'

import type {
  MafFrameRecord,
  MafFramesProblem,
  MafRegionPayload,
  MafSummaryRecord,
  MafRow,
} from '../types.ts'
import type { MafRowNarrowing } from '../util/visibleRowTest.ts'
import type { RegionTooLargeResult } from '@jbrowse/core/rpc/byteBudget'
import type { AugmentedRegion, Region } from '@jbrowse/core/util'
import type { FetchContext } from '@jbrowse/display-kit/FetchMixin'
import type { CoarseTierResult } from '@jbrowse/display-kit/coarseTier'
import type { FetchEachRegionModel } from '@jbrowse/display-kit/fetchEachRegion'
import type { IndexedRegion } from '@jbrowse/display-kit/planRegionFetch'

interface MafFetchSelf extends FetchEachRegionModel {
  adapterConfig: Record<string, unknown>
  rpcProps: () => { rowNarrowing: MafRowNarrowing | undefined }
  summaryReadArgs: {
    adapterConfig: Record<string, unknown>
    rowNarrowing: MafRowNarrowing | undefined
  }
  // what the summary tier reads the frames for; the detail tier always does
  framesActive: boolean
  framesAdapterConfig: Record<string, unknown> | undefined
  view: { bpPerPx: number }
  resolvedByteLimit: () => number | undefined
  setSamples: (arg: SampleSet) => void
  setRefSampleId: (id: string | undefined) => void
}

interface SampleSet {
  samples: MafRow[]
  treeNewick: string | undefined
  samplesCanonical: boolean
  sampleWarnings?: string[]
}

/**
 * Row sets merged by name in first-seen order, a later entry supplying the
 * label and color.
 */
export function unionSources(lists: readonly (readonly MafRow[])[]) {
  const byName = new Map<string, MafRow>()
  for (const list of lists) {
    for (const source of list) {
      byName.set(source.name, source)
    }
  }
  return [...byName.values()]
}

/**
 * Resolve the sample set a batch of per-region results reports: the union of
 * their samples (`unionSources`). A discovery track derives rows per region,
 * so regions can name different sets; the union keeps every row and settles in
 * one round.
 *
 * `treeNewick`, `samplesCanonical` and `sampleWarnings` are config-derived,
 * so the first result supplies them.
 */
export function unionSampleSets(
  results: readonly { result: SampleSet }[],
): SampleSet | undefined {
  const first = results[0]?.result
  return first
    ? {
        samples: unionSources(results.map(({ result }) => result.samples)),
        treeNewick: first.treeNewick,
        samplesCanonical: first.samplesCanonical,
        sampleWarnings: first.sampleWarnings,
      }
    : undefined
}

function landed<R>(
  results: {
    displayedRegionIndex: number
    result: { result: R } | undefined
  }[],
) {
  return results.flatMap(({ displayedRegionIndex, result }) =>
    result === undefined
      ? []
      : [{ displayedRegionIndex, result: result.result }],
  )
}

interface MafBatch<R> {
  results: {
    displayedRegionIndex: number
    result: R
    frames: MafFrameRecord[] | undefined
    framesProblem: MafFramesProblem | undefined
  }[]
  bytes?: number
  /** `bytes` is the max over the regions that reported, not over the set */
  partial?: boolean
}

/**
 * The per-region call shared by both tiers: one RPC per buffered region, the
 * CDS-frame overlay beside it, and one answer for the batch. One refused region
 * refuses the batch, because the sample union decides over all of them; the
 * first refusal aborts the siblings (`refusalScope`). The largest measurement
 * among the landed regions still goes to the gate, flagged `partial` when the
 * abort cut the set short.
 *
 * The RPC payload carries no color or style settings, so toggling colors or
 * theme never refetches.
 *
 * `call` receives that region's own `ctx`, whose `statusCallback` is its slot
 * in the fan-out, so parallel calls aggregate into one progress bar.
 */
async function callMafRegions<R extends SampleSet>(
  self: MafFetchSelf,
  regions: IndexedRegion[],
  ctx: FetchContext,
  withFrames: boolean,
  call: (
    region: Region,
    ctx: FetchContext,
    displayedRegionIndex: number,
  ) => Promise<R | RegionTooLargeResult>,
): Promise<MafBatch<R> | RegionTooLargeResult> {
  // #region rawFetchRegions
  // The CDS frames (when configured) fetch in the same
  // signal-guarded pass as the main data so the two share staleness
  // book-keeping; the two RPCs run concurrently.
  //
  // Concurrently, and each is itself a per-region fan-out, so they get a
  // slot apiece rather than the shared callback: two fan-outs writing one
  // status field directly is last-writer-wins between them, and the
  // frames branch's rows are a small fraction of the alignment's.
  const slot = createStatusFanOut(ctx.statusCallback)
  const scope = refusalScope(ctx)
  const [results, frames] = await Promise.all([
    callEachRegion(
      regions,
      { ...scope.ctx, statusCallback: slot() },
      (region, regionCtx, displayedRegionIndex) =>
        scope.guard(() => call(region, regionCtx, displayedRegionIndex)),
    ).then(landed),
    withFrames
      ? fetchFramesData(self, regions, {
          ...scope.ctx,
          statusCallback: slot(),
        })
      : NO_FRAMES,
  ])
  // The batch's byte number whichever way it goes: the largest region is what
  // was judged and what the banner quotes. `partial` travels with it.
  const perRegionBytes = results.map(r => measuredBytes(r.result))
  const bytes = largestRegionBytes(perRegionBytes)
  const partial = results.length < regions.length
  const kept: MafBatch<R>['results'] = []
  let refused = false
  for (const { displayedRegionIndex, result } of results) {
    if (isRegionRefused(result)) {
      refused = true
    } else {
      kept.push({
        displayedRegionIndex,
        result,
        frames: frames.byIndex.get(displayedRegionIndex),
        framesProblem: frames.problem,
      })
    }
  }
  return refused
    ? { regionTooLarge: true as const, bytes, partial }
    : { results: kept, bytes, partial }
  // #endregion
}

/**
 * The batch-wide decision a landed batch publishes, under whichever guard the
 * tier's commit runs: the sample set is a union over every region.
 */
function publishSamples(self: MafFetchSelf, batch: MafBatch<SampleSet>) {
  const sampleSet = unionSampleSets(batch.results)
  if (sampleSet) {
    self.setSamples(sampleSet)
  }
}

interface FramesRead {
  byIndex: Map<number, MafFrameRecord[]>
  /** every region of the pass shares it */
  problem?: MafFramesProblem
}

const NO_FRAMES: FramesRead = { byIndex: new Map() }

/**
 * Whether a region's frames read is worth issuing again at `bpPerPx`: it was
 * refused at twice that or more. A read refused again records its own zoom, so
 * zooming in asks once per halving.
 */
export function framesMayNowFit(
  { framesProblem }: MafRegionPayload<unknown>,
  bpPerPx: number,
) {
  return (
    framesProblem?.kind === 'tooLarge' && bpPerPx <= framesProblem.bpPerPx / 2
  )
}

/**
 * Fetch per-species CDS frame rows (UCSC `mafFrames`) for the buffered regions
 * from the MAF adapter's `framesAdapter`, in parallel with the main fetch
 * and under its signal. The detail tier always reads them; the summary tier
 * reads them while the strip is on. They land under the tier's own commit and
 * staleness guard.
 *
 * Gated by the `byteLimit` the RPC carries: `executeMafFramesData` measures
 * the frames file before it downloads.
 *
 * Fails soft: a refusal or a frames-file error comes back as `problem`, which
 * lands on every region's payload. One refused region refuses the overlay,
 * since a strip drawn over the regions that fit reads as the full exon set.
 */
async function fetchFramesData(
  self: MafFetchSelf,
  needed: IndexedRegion[],
  ctx: FetchContext,
): Promise<FramesRead> {
  const adapterConfig = self.framesAdapterConfig
  const { bpPerPx } = self.view
  if (!adapterConfig) {
    return NO_FRAMES
  }
  const scope = refusalScope(ctx)
  try {
    const results = landed(
      await callEachRegion(needed, scope.ctx, (region, regionCtx) =>
        scope.guard(() =>
          regionCtx.callRpc('LinearMafGetFramesData', {
            adapterConfig,
            regions: [region],
            byteLimit: self.resolvedByteLimit(),
          }),
        ),
      ),
    )
    const byIndex = new Map<number, MafFrameRecord[]>()
    for (const { displayedRegionIndex, result } of results) {
      if (isRegionRefused(result)) {
        return { ...NO_FRAMES, problem: { kind: 'tooLarge', bpPerPx } }
      }
      byIndex.set(displayedRegionIndex, result.records)
    }
    return { byIndex }
  } catch (e) {
    // an abort here is the main batch's refusal cutting the overlay short
    if (ctx.isStale() || isAbortException(e)) {
      return NO_FRAMES
    }
    console.error('MAF CDS-frame fetch failed', e)
    return { ...NO_FRAMES, problem: { kind: 'failed', error: e } }
  }
}

/**
 * The detail tier, through `fetchRegionsBatched` because `setSamples` is a
 * cross-region decision, so the staleness guard wraps the whole batch. Every
 * region is marked loaded together.
 */
export function fetchMafAlignmentData(
  self: MafFetchSelf,
  needed: IndexedRegion[],
) {
  return fetchRegionsBatched(self, needed, {
    call: (regions, ctx) =>
      callMafRegions(self, regions, ctx, true, (region, regionCtx) =>
        regionCtx.callRpc('LinearMafGetAlignmentData', {
          ...rpcArgs(self),
          regions: [region],
        }),
      ),
    commit: batch => {
      publishSamples(self, batch)
      const named = batch.results.find(
        r => r.result.regionData.refSampleId !== undefined,
      )
      if (named) {
        self.setRefSampleId(named.result.regionData.refSampleId)
      }
    },
    payloadFor: (displayedRegionIndex, batch) =>
      payloadOf(batch, displayedRegionIndex, r => r.regionData),
  })
}

function payloadOf<R, T>(
  batch: MafBatch<R>,
  displayedRegionIndex: number,
  data: (result: R) => T,
): MafRegionPayload<T> {
  const entry = batch.results.find(
    r => r.displayedRegionIndex === displayedRegionIndex,
  )
  if (entry === undefined) {
    throw new Error(
      `MAF batch landed no result for region ${displayedRegionIndex}`,
    )
  }
  const { result, frames, framesProblem } = entry
  return { data: data(result), frames, framesProblem }
}

/**
 * The region with every name its contig has: the rename reads the alignment's
 * names, and the summary file may use another.
 */
function withContigNames(self: MafFetchSelf, region: Region): AugmentedRegion {
  const { assemblyName, refName } = region
  return {
    ...region,
    fileRefNames: getSession(self)
      .assemblyManager.get(assemblyName)
      ?.namesByCanonicalRefName?.get(refName),
  }
}

/**
 * The summary tier, as `CoarseTierMixin`'s read: `bigMafSummary` rows, one
 * payload per region. It publishes the sample set under the same staleness
 * guard, via the skeleton's `isStale`, and not from a read issued before an
 * adapter edit: the refetch that supersedes one is debounced, so its reply can
 * still land.
 */
export async function fetchMafSummaryData(
  self: MafFetchSelf,
  regions: IndexedRegion[],
  ctx: FetchContext,
): Promise<CoarseTierResult<MafRegionPayload<MafSummaryRecord[]>>> {
  const { adapterConfig } = self
  const batch = await callMafRegions(
    self,
    regions,
    ctx,
    self.framesActive,
    (region, regionCtx) =>
      regionCtx.callRpc('LinearMafGetSummaryData', {
        ...self.summaryReadArgs,
        byteLimit: self.resolvedByteLimit(),
        regions: [withContigNames(self, region)],
      }),
  )
  if (isRegionRefused(batch)) {
    return batch
  }
  if (!ctx.isStale() && deepEqual(adapterConfig, self.adapterConfig)) {
    publishSamples(self, batch)
  }
  return {
    entries: batch.results.map(
      ({ displayedRegionIndex, result, frames, framesProblem }) => ({
        displayedRegionIndex,
        payload: { data: result.records, frames, framesProblem },
      }),
    ),
    bytes: batch.bytes,
    partial: batch.partial,
  }
}
