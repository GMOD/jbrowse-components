import { getFeatureAdapterOrThrow } from '../../data_adapters/getFeatureAdapter.ts'
import { readerOf } from '../../util/featureTable.ts'
import { rpcResult } from '../../util/librpc.ts'
import {
  encodeFeatures,
  encodedChannelTransferables,
} from '../../util/markEncoding.ts'
import { createProgressReporter } from '../../util/progress.ts'
import { wholeFeatureRow } from '../../util/stepTables.ts'
import { junctionRecordOf, mayNameOtherEnd } from '../../util/svAlt.ts'
import { measureRegionBytes } from '../byteBudget.ts'
import { layerFeatures } from './layerFeatures.ts'
import { recordAcrossOrigin } from './recordAcrossOrigin.ts'

import type PluginManager from '../../PluginManager.ts'
import type { FeatureTable } from '../../util/featureTable.ts'
import type {
  EncodedLayersResult,
  LaneName,
  RootedJunction,
} from '../../util/markEncoding.ts'
import type { RpcExecuteArgs } from '../RpcRegistry.ts'

// The fetched rows that name another end, each with its row of the fetch,
// which an instance's `source` lane names. Read off the two columns the ends
// come from, so a table with neither answers at once and a row is made only
// for a hit.
function rootedJunctionsOf(fetched: FeatureTable) {
  const out: RootedJunction[] = []
  const mateColumn = fetched.column('mate')
  const altColumn = fetched.column('ALT')
  if (mateColumn.kind === 'none' && altColumn.kind === 'none') {
    return out
  }
  const mate = readerOf(mateColumn)
  const alt = readerOf(altColumn)
  for (let root = 0; root < fetched.length; root++) {
    if (mayNameOtherEnd(mate(root), alt(root))) {
      const record = junctionRecordOf(fetched.row(root))
      if (record) {
        out.push({ root, record })
      }
    }
  }
  return out
}

export async function executeGetEncodedLayers({
  pluginManager,
  args,
}: {
  pluginManager: PluginManager
  args: RpcExecuteArgs<'CoreGetEncodedLayers'>
}) {
  const { region, layers: requested, byteLimit, signal, statusCallback } = args
  const dataAdapter = await getFeatureAdapterOrThrow({
    ...args,
    pluginManager,
  })

  const { bytes, tooLarge } = await measureRegionBytes({
    dataAdapter,
    regions: [region],
    byteLimit,
    signal,
    statusCallback,
  })
  if (tooLarge) {
    return tooLarge
  }

  const { jexl } = pluginManager
  const {
    fetched,
    layers: layered,
    sections,
    zoomRange,
    notices,
    facts,
    unreadFilterFields,
  } = await layerFeatures(dataAdapter, args, jexl)
  const rootedJunctions = args.junctions ? rootedJunctionsOf(fetched) : []
  // each instance's fetched row, so the display keeps the junctions of the
  // instances it draws
  const lanesOf = (lanes: readonly LaneName[]) =>
    rootedJunctions.length > 0 ? [...lanes, 'source' as const] : lanes
  const layers = requested.map((request, i) => {
    const { table, row, series, gapBp, frameBp } = layered[i]!
    const encoded = encodeFeatures(
      table,
      { ...request.encoding, row, series },
      lanesOf(request.lanes),
      {
        jexl,
        root: fetched,
        report: createProgressReporter({
          label: 'Processing features',
          total: table.length,
          statusCallback,
          signal,
        }),
      },
    )
    return {
      ...encoded,
      ...(gapBp === undefined ? {} : { gapBp }),
      ...(frameBp === undefined ? {} : { frameBp }),
    }
  })
  const result: EncodedLayersResult = {
    layers,
    facet: sections,
    bytes,
    zoomRange,
    unreadFilterFields,
    ...(rootedJunctions.length > 0 ? { rootedJunctions } : {}),
    ...(notices.length > 0 ? { notices } : {}),
    ...(Object.keys(facts).length > 0 ? { facts } : {}),
  }
  return rpcResult(
    result,
    layers.flatMap(l => encodedChannelTransferables(l)),
  )
}

export async function executeGetEncodedFeature({
  pluginManager,
  args,
}: {
  pluginManager: PluginManager
  args: RpcExecuteArgs<'CoreGetEncodedFeature'>
}) {
  const { layer, featureIndex } = args
  const asked = args.layers[layer]
  if (!asked) {
    return undefined
  }
  const dataAdapter = await getFeatureAdapterOrThrow({
    ...args,
    pluginManager,
  })
  // A layer's list does not depend on its neighbours, so only the one asked
  // about runs its steps.
  const { layers } = await layerFeatures(
    dataAdapter,
    { ...args, layers: [asked] },
    pluginManager.jexl,
  )
  const table = layers[0]?.table
  const row =
    table && featureIndex < table.length
      ? wholeFeatureRow(table, featureIndex).toJSON()
      : undefined
  const read =
    row &&
    (await recordAcrossOrigin(
      dataAdapter,
      { ...args.region, start: row.start, end: row.start + 1 },
      row.uniqueId,
      { ...args.opts, bpPerPx: args.bpPerPx, signal: args.signal },
    ))
  return read?.crossingOrigin ?? row
}
