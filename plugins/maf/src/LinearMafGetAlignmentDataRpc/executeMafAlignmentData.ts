import { measureRegionBytes } from '@jbrowse/core/rpc/byteBudget'
import { rpcResult, transferableBuffers } from '@jbrowse/core/util/librpc'

import { loadMafSamplesAdapter } from '../util/loadMafSamplesAdapter.ts'
import { isRowVisible, withCopyRows } from '../util/sampleCopies.ts'
import { visibleSamples } from '../util/visibleSamples.ts'
import { buildMafCoverageRegion } from './buildMafCoverageRegion.ts'
import { MafRegionSink } from './mafRegionSink.ts'

import type { MafWireRegionData } from '../LinearMafRenderer/mafRenderingBackendTypes.ts'
import type { BaseMafRpcArgs, MafRow } from '../types.ts'
import type { InterbaseIndicatorRule } from '@jbrowse/alignments-core'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'

export interface LinearMafGetAlignmentDataArgs extends BaseMafRpcArgs {
  // The display's focus, `rows.kept`, as a SET. Rows outside it are neither
  // emitted nor counted in coverage/identity, so a focused clade ships (and
  // scores) only the genomes it draws. No order travels with it: rows name
  // their species and the client places them (see `placeMafRegionData`).
  rowFocus?: string[]
  interbaseIndicators?: InterbaseIndicatorRule
}

export interface LinearMafGetAlignmentDataResult {
  samples: MafRow[]
  treeNewick: string | undefined
  /**
   * True when `samples` came from config or the guide tree: the same complete
   * set for every region, so the client replaces its row set with it. False on
   * a sample-discovery track, where `samples` is only the genomes this region's
   * blocks happened to contain and the client unions it into what it already
   * has (see `setSamples`).
   */
  samplesCanonical: boolean
  /** What the samples table disagreed with the track's samples about. */
  sampleWarnings: string[]
  regionData: MafWireRegionData
  /**
   * What the alignment index quoted for this region, when the fetch carried a
   * `byteLimit`. Carried back on the success path too, so the display's gate
   * re-anchors its stored estimate on every fetch rather than only on the ones
   * it refuses.
   */
  bytes?: number
}

/**
 * Fetch MAF alignment features for a single region. Returns raw
 * `MafWireRegionData`: one byte arena holding every block's reference and every
 * row's aligned sequence, plus parallel typed-array columns naming the species
 * each row belongs to rather than the screen row it lands on (placement is the
 * client's — see `mafRenderingBackendTypes.ts`). The GPU instance buffer is
 * built on the main thread (in `startRenderingBackend`'s per-region encode)
 * from this raw data plus the current `gpuProps()` — that way color/style
 * toggles never round-trip through the RPC.
 *
 * Nothing per-row is ever allocated as an object here. The packer is fed
 * streaming and its columns go out on the transfer list as a fixed handful of
 * buffers, which is what makes a wide region's reply cost microseconds instead
 * of seconds. `postMessage`'s per-entry cost is superlinear in the list's
 * length: a buffer per row, 86k entries, blocked the worker for 3.3s in Chrome
 * where structured-cloning the same buffers took 159ms, and the columnar
 * wire's ~20 entries cost 0.03ms.
 */
export async function executeMafAlignmentData({
  pluginManager,
  args,
}: {
  pluginManager: PluginManager
  args: RpcExecuteArgs<'LinearMafGetAlignmentData'>
}) {
  const {
    regions,
    adapterConfig,
    sessionId,
    rowFocus,
    interbaseIndicators,
    byteLimit,
    signal,
    statusCallback,
  } = args
  const region = regions[0]!
  const {
    adapter,
    samples: configSamples,
    treeNewick,
    warnings: sampleWarnings,
  } = await loadMafSamplesAdapter(pluginManager, sessionId, adapterConfig, {
    signal,
    statusCallback,
  })
  const hasConfiguredSamples = configSamples.length > 0

  // The gate, on the file this tier reads: the MAF adapter's own index, which
  // is what `byteGateAdapterPath` names while the display is on the detail
  // tier. A 470-way alignment is megabytes inside a 40kb window, so this is the
  // one measurement standing between a zoomed-out view and every species' bases.
  const { bytes, tooLarge } = await measureRegionBytes({
    dataAdapter: adapter,
    regions: [region],
    byteLimit,
    signal,
    statusCallback,
  })
  if (tooLarge) {
    return tooLarge
  }

  // Rows outside the focus are dropped rather than shipped and hidden. The
  // returned `samples` stays the full set so the sidebar tree + "clear filter"
  // still see every genome.
  const visible = visibleSamples(rowFocus)
  const sink = new MafRegionSink(visible)
  await adapter.readBlocks(region, sink, args)
  const { refSampleId } = sink

  const samples = withCopyRows(
    hasConfiguredSamples
      ? configSamples
      : [...sink.discovered].map(name => ({ name, label: name })),
    sink.discovered,
  )

  const packed = sink.finishBlocks()
  const isVisible = (sampleId: string) => isRowVisible(sampleId, visible)

  // `packed` already contains exactly the visible rows (narrowed by the subtree
  // filter above), so coverage over them is automatically scoped to the visible
  // subtree — no separate row filtering needed.
  //
  // The reference is normally listed as a sample, so it self-matches at every
  // column; `MafRegionSink` names its row so the conservation metric can
  // exclude it. A reference the sample set leaves out has no row, and the
  // view's assembly name is not a stand-in: it can match a listed sample that
  // is not the reference. Identity runs over every row when none is named.
  const coverage = buildMafCoverageRegion(
    packed,
    region.start,
    region.end,
    refSampleId !== undefined && isVisible(refSampleId)
      ? refSampleId
      : undefined,
    interbaseIndicators,
  )

  // rpcResult wraps value + transfer list; the RPC framework unwraps it before
  // returning to the caller, whose type is the RpcRegistry
  // `LinearMafGetAlignmentData.return` declaration. Hence no return annotation
  // on this function and no cast here.
  // #region zeroCopy
  const regionData: MafWireRegionData = { ...packed, coverage, refSampleId }
  const result: LinearMafGetAlignmentDataResult = {
    samples,
    treeNewick,
    samplesCanonical: hasConfiguredSamples,
    sampleWarnings,
    regionData,
    bytes,
  }
  // the transfer list, rpcResult's second arg: these buffers are moved to the
  // main thread, not structured-cloned. Every one is freshly allocated in this
  // RPC (the packer's arena and columns, the coverage packers), and the
  // dictionaries (`sampleIds`, `refNames`) and `refSampleId` clone.
  const transfer = transferableBuffers([regionData, regionData.coverage])
  return rpcResult(result, transfer)
  // #endregion
}
