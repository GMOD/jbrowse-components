import { getFeatureAdapterOrThrow } from '../../data_adapters/getFeatureAdapter.ts'
import { rpcResult } from '../../util/librpc.ts'
import {
  encodeFeatures,
  encodedChannelTransferables,
} from '../../util/markEncoding.ts'
import { createProgressReporter } from '../../util/progress.ts'
import { wholeFeatureRow } from '../../util/stepTables.ts'
import { junctionRecordOf } from '../../util/svAlt.ts'
import { measureRegionBytes } from '../byteBudget.ts'
import { layerFeatures } from './layerFeatures.ts'
import { recordAcrossOrigin } from './recordAcrossOrigin.ts'

import type PluginManager from '../../PluginManager.ts'
import type { FeatureTable } from '../../util/featureTable.ts'
import type {
  EncodedLayersResult,
  LaneName,
  MarkJunction,
} from '../../util/markEncoding.ts'
import type { RpcExecuteArgs } from '../RpcRegistry.ts'

// The fetched rows naming another end.
function junctionsOf(fetched: FeatureTable) {
  const junctions: MarkJunction[] = []
  for (let root = 0; root < fetched.length; root++) {
    const record = junctionRecordOf(fetched.row(root))
    if (record) {
      junctions.push({ root, record })
    }
  }
  return junctions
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
  const junctions = args.junctions ? junctionsOf(fetched) : []
  // each instance's fetched row, so the display keeps the junctions of the
  // features it draws
  const withRoot = (lanes: readonly LaneName[]) =>
    junctions.length > 0 && !lanes.includes('root')
      ? [...lanes, 'root' as const]
      : lanes
  const layers = requested.map((request, i) => {
    const { table, row, series, gapBp } = layered[i]!
    const encoded = encodeFeatures(
      table,
      { ...request.encoding, row, series },
      withRoot(request.lanes),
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
    return gapBp === undefined ? encoded : { ...encoded, gapBp }
  })
  const result: EncodedLayersResult = {
    layers,
    facet: sections,
    bytes,
    zoomRange,
    unreadFilterFields,
    ...(junctions.length > 0 ? { junctions } : {}),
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
