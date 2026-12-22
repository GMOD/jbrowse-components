import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import { getFeatureAdapterOrThrow } from '../../data_adapters/getFeatureAdapter.ts'
import RpcMethodTypeWithRenameRegions from '../../pluggableElementTypes/RpcMethodTypeWithRenameRegions.ts'
import SerializableFilterChain from '../../pluggableElementTypes/renderers/util/serializableFilterChain.ts'
import { unwrapRpcResult } from '../../util/rpc.ts'
import SimpleFeature from '../../util/simpleFeature.ts'

import type { SimpleFeatureSerialized } from '../../util/simpleFeature.ts'
import type { RpcExecuteArgs } from '../RpcRegistry.ts'

export default class CoreGetFeatures extends RpcMethodTypeWithRenameRegions<'CoreGetFeatures'> {
  name = 'CoreGetFeatures' as const

  async deserializeReturn(feats: SimpleFeatureSerialized[], _args: unknown) {
    return unwrapRpcResult(feats).map(feat => new SimpleFeature(feat))
  }

  async execute(args: RpcExecuteArgs<'CoreGetFeatures'>) {
    const { signal, statusCallback, regions, opts, filters } = args

    const dataAdapter = await getFeatureAdapterOrThrow({
      ...args,
      pluginManager: this.pluginManager,
    })

    const r = await firstValueFrom(
      dataAdapter
        .getFeaturesInMultipleRegions(regions, {
          ...opts,
          statusCallback,
          signal,
        })
        .pipe(toArray()),
    )
    const chain =
      filters && filters.length > 0
        ? new SerializableFilterChain({
            filters,
            jexl: this.pluginManager.jexl,
          })
        : undefined
    return (chain ? r.filter(f => chain.passes(f)) : r).map(f => f.toJSON())
  }
}
