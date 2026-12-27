import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import {
  largestRegionBytes,
  overByteBudget,
  perRegionBytes,
} from '@jbrowse/core/rpc/byteBudget'
import { sum, updateStatus } from '@jbrowse/core/util'
import { rpcResult, transferableBuffers } from '@jbrowse/core/util/librpc'

import { fetchSourceRaws } from '../fetchRegionRaws.ts'
import { isMultiSource, listsSampleRows } from '../multiSourceAdapter.ts'
import { processFeaturesFromArrays } from '../util.ts'

import type { RawFeatureArrays } from '../util.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { RegionTooLargeResult } from '@jbrowse/core/rpc/byteBudget'
import type { SourceInfo, WiggleDataResult } from '@jbrowse/wiggle-core'

// `primary` order first (the caller's stable list), then any sources present in
// these regions that the caller didn't know about, appended in adapter order.
function unionSourcesByName(
  primary: SourceInfo[],
  extra: SourceInfo[],
): SourceInfo[] {
  const seen = new Set(primary.map(s => s.name))
  return [...primary, ...extra.filter(s => !seen.has(s.name))]
}

interface ExecuteParams {
  pluginManager: PluginManager
  args: RpcExecuteArgs<'RenderMultiWiggleData'>
}

// A shared constant only because processFeaturesFromArrays never returns its
// input arrays: with count 0 it hands back arrays it allocated itself, so no
// field of a reply aliases these. transferableBuffers moves every buffer a
// source holds, so the day a source field aliases EMPTY_RAW, the first region
// that lacks a source detaches it and the next one fails. Aliasing the
// adapter's arrays (declined at processFeaturesFromArrays) would do exactly
// that; make this a function at the same time.
const EMPTY_RAW: RawFeatureArrays = {
  starts: new Uint32Array(0),
  ends: new Uint32Array(0),
  scores: new Float32Array(0),
  count: 0,
}

export async function executeRenderMultiWiggleData({
  pluginManager,
  args,
}: ExecuteParams) {
  const { regions, signal, statusCallback, byteLimit } = args
  const dataAdapter = await getFeatureAdapterOrThrow({ ...args, pluginManager })
  const bytes =
    byteLimit === undefined
      ? []
      : await updateStatus(
          'Measuring region',
          statusCallback,
          () =>
            perRegionBytes(dataAdapter, regions, { signal, statusCallback }),
          signal,
        )
  if (overByteBudget(largestRegionBytes(bytes), byteLimit)) {
    return rpcResult(
      bytes.map((b): RegionTooLargeResult => ({
        regionTooLarge: true,
        bytes: b,
      })),
      [],
    )
  } else {
    const results = await readWiggleData(
      pluginManager,
      args,
      dataAdapter,
      bytes,
    )
    // all regions in one call, so a buffer two regions shared would be listed
    // once
    return rpcResult(
      results,
      transferableBuffers(results.flatMap(result => result.sources)),
    )
  }
}

async function readWiggleData(
  pluginManager: PluginManager,
  args: RpcExecuteArgs<'RenderMultiWiggleData'>,
  dataAdapter: BaseFeatureDataAdapter,
  bytes: (number | undefined)[],
) {
  const {
    regions,
    sources: sourcesArg,
    signal,
    bpPerPx = 0,
    resolution = 1,
    yField,
    statusCallback,
  } = args

  const isMulti = isMultiSource(dataAdapter)
  const notices: string[] = []
  const opts = {
    bpPerPx,
    resolution,
    sources: sourcesArg,
    yField,
    signal,
    statusCallback,
    notices,
  }
  const [perSource, zoomRange, valueDomain] = await updateStatus(
    'Downloading wiggle data',
    statusCallback,
    () =>
      Promise.all([
        fetchSourceRaws(dataAdapter, regions, opts, pluginManager.jexl),
        dataAdapter.getZoomRange(opts),
        dataAdapter.getValueDomain(opts),
      ]),
    signal,
  )

  const rawsBySource = new Map(perSource.map(p => [p.source, p.raws]))
  // A multi-source adapter's listing is authoritative and static, so the
  // caller's list (or the listing) is the whole story; a plugin's adapter may
  // list through the base `getSources` alone. Variants' `sourcesAndWarnings`
  // falls back the same way, and stays separate: the one home both could share
  // is a base-class `getSourcesAndWarnings`, plugin ABI for four lines (declined
  // 2026-11-08). A one-file adapter lists its rows only from a samples table
  // (a bedGraph's `samplesTsvLocation`). Without one it has no source list —
  // its sources are discovered per region — so union the
  // caller's list with whatever sources these regions actually contain.
  // Otherwise a source with zero features in the fetched regions would be
  // absent from the payload, get echoed back on every later fetch, and stay
  // invisible even after navigating to where it has data.
  const listing = isMulti
    ? ((await dataAdapter.getSourcesAndWarnings?.(opts)) ?? {
        sources: await dataAdapter.getSources(regions),
        warnings: [],
      })
    : listsSampleRows(dataAdapter)
      ? await dataAdapter.getSourcesAndWarnings(opts)
      : undefined
  const orderedSources: SourceInfo[] = listing
    ? sourcesArg?.length
      ? sourcesArg
      : listing.sources
    : unionSourcesByName(
        sourcesArg ?? [],
        perSource.map(({ source }) => ({ name: source })),
      )
  const warnings = [...(listing?.warnings ?? []), ...new Set(notices)]

  // Every region carries the full source list — a source with no features here
  // still gets an entry, so row placement stays aligned across regions.
  const results: WiggleDataResult[] = regions.map((_region, regionIndex) => {
    const raws = orderedSources.map(
      ({ name }) => rawsBySource.get(name)?.[regionIndex] ?? EMPTY_RAW,
    )
    const skipped = sum(raws.map(raw => raw.skipped ?? 0))
    return {
      ...(bytes[regionIndex] === undefined
        ? {}
        : { bytes: bytes[regionIndex] }),
      sources: orderedSources.map((source, i) => ({
        ...source,
        ...processFeaturesFromArrays(raws[i]!),
      })),
      zoomRange,
      ...(valueDomain ? { valueDomain } : {}),
      ...(warnings.length ? { warnings } : {}),
      ...(skipped ? { skipped } : {}),
    }
  })
  return results
}
