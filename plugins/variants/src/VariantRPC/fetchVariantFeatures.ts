import { overHeapLimitError } from '@jbrowse/core/data_adapters/tables'
import { updateStatus } from '@jbrowse/core/util'

import { hasHeapBytes } from '../shared/hasProcessGenotypes.ts'

import type {
  BaseFeatureDataAdapter,
  BaseOptions,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature, Region, StatusCallback } from '@jbrowse/core/util'

/**
 * Every record overlapping `regions`, refused once those read pass
 * `heapLimit`, which stops the read there.
 */
async function featuresWithin(
  adapter: BaseFeatureDataAdapter,
  regions: Region[],
  opts: BaseOptions,
  heapLimit: number,
) {
  const stop = new AbortController()
  const features: Feature[] = []
  let held = 0
  try {
    await adapter
      .getFeaturesInMultipleRegions(regions, {
        ...opts,
        signal: opts.signal
          ? AbortSignal.any([opts.signal, stop.signal])
          : stop.signal,
      })
      .forEach(feature => {
        held += hasHeapBytes(feature) ? feature.heapBytes() : 0
        if (held > heapLimit) {
          throw overHeapLimitError(regions, heapLimit)
        }
        features.push(feature)
      })
  } catch (error) {
    stop.abort()
    throw error
  }
  return features
}

/**
 * Every record overlapping `regions`, each once. `getFeaturesInMultipleRegions`
 * runs one query per region and merges them, so a record spanning two fetched
 * regions arrives once per region; every consumer downstream wants the record,
 * and places it into regions itself.
 */
export async function fetchVariantFeatures(
  adapter: BaseFeatureDataAdapter,
  regions: Region[],
  {
    heapLimit,
    ...opts
  }: BaseOptions & { statusCallback?: StatusCallback; heapLimit?: number },
) {
  const features = await updateStatus(
    'Downloading features',
    opts.statusCallback,
    () =>
      heapLimit === undefined
        ? adapter.getFeaturesInMultipleRegionsArray(regions, opts)
        : featuresWithin(adapter, regions, opts, heapLimit),
    opts.signal,
  )
  if (regions.length < 2) {
    return features
  }
  const seen = new Set<string>()
  const unique: Feature[] = []
  for (const feature of features) {
    const id = feature.id()
    if (!seen.has(id)) {
      seen.add(id)
      unique.push(feature)
    }
  }
  return unique
}
