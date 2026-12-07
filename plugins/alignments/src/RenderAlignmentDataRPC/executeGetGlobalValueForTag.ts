import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import { measureRegionBytes } from '@jbrowse/core/rpc/byteBudget'

import { extractFeatureTagValue } from '../shared/extractFeatureTagValue.ts'
import { sampleFeatures } from './filterChainFeatures.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

export async function executeGetGlobalValueForTag({
  pluginManager,
  args,
}: {
  pluginManager: PluginManager
  args: RpcExecuteArgs<'PileupGetGlobalValueForTag'>
}) {
  const { regions, tag, filter, byteLimit, signal, statusCallback } = args

  const dataAdapter = await getFeatureAdapterOrThrow({
    ...args,
    pluginManager,
  })

  // The same first await the render fetch takes, judged by the largest region
  // because the budget is per region. Refused off the index alone, before a
  // read is downloaded.
  const { tooLarge } = await measureRegionBytes({
    dataAdapter,
    regions,
    byteLimit,
    signal,
    statusCallback,
  })
  if (tooLarge) {
    return tooLarge
  }

  // Spread like `fetchFeaturesFromAdapter`'s: `filter` is an alignments
  // concept the BAM/CRAM adapters read off the options bag, not a BaseOptions
  // field.
  const fetchOpts: BaseOptions & { filter?: FieldPredicate[] } = {
    signal,
    statusCallback,
    filter,
  }
  const tagValues = new Set<string>()
  for (const region of regions) {
    // The adapter applies the flag and tag filters, and `sampleFeatures` the
    // `mapq` floor, as the render fetch does: the counted reads, which the
    // facet partitions, so a value only undrawn reads carry is found, as its
    // section draws their coverage. '' is the extractor's no-value sentinel,
    // kept because the reads lacking the tag take a section of their own.
    for (const feature of sampleFeatures(
      await dataAdapter.getFeaturesArray(region, fetchOpts),
      filter,
    )) {
      tagValues.add(extractFeatureTagValue(feature, tag))
    }
  }
  return [...tagValues]
}
