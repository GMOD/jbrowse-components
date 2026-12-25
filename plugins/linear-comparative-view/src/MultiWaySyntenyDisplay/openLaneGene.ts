import { fetchAdapterRecordById, getNotificationSink } from '@jbrowse/core/util'

import type { AdapterRecordHost, Feature } from '@jbrowse/core/util'
import type { AbortRotation } from '@jbrowse/core/util/createAbortRotation'

/**
 * Hands `open` a lane gene read again whole, since the lane holds only the
 * transcript it draws. Where the read fails, or its answer lacks the gene's
 * id, `open` gets the gene as held and a notification says so.
 */
export async function openLaneGene(
  self: AdapterRecordHost,
  rotation: AbortRotation,
  {
    feature,
    assemblyName,
    adapterConfig,
  }: {
    feature: Feature
    assemblyName: string
    adapterConfig: Record<string, unknown>
  },
  open: (gene: Feature) => void,
) {
  const fetch = rotation.begin()
  const start = feature.get('start')
  let whole: Feature | undefined
  let error: unknown
  try {
    whole = await fetchAdapterRecordById(
      self,
      feature.id(),
      {
        assemblyName,
        refName: feature.get('refName'),
        start,
        end: Math.max(feature.get('end'), start + 1),
      },
      {
        adapterConfig,
        signal: fetch.signal,
        statusCallback: fetch.statusCallback,
      },
    )
  } catch (e) {
    error = e
  }
  if (fetch.isCurrent()) {
    open(whole ?? feature)
    if (error !== undefined) {
      console.error(error)
      getNotificationSink(self).notifyError(
        `Could not load this gene's transcripts: ${error}`,
        error,
      )
    } else if (!whole) {
      getNotificationSink(self).notify(
        "Could not load this gene's transcripts",
        'warning',
      )
    }
  }
  fetch.end()
}
