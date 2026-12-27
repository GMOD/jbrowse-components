import { readConfObject } from '@jbrowse/core/configuration'
import { withAdapterSession } from '@jbrowse/core/data_adapters/adapterSessionRefcount'
import { SimpleFeature } from '@jbrowse/core/util'
import { getConfRpcSessionId } from '@jbrowse/core/util/tracks'

import { hasAlignmentString } from '../syntenyMate.ts'

import type { MateDiscoveryHost } from '../LaunchSyntenyView/discoverMates.ts'
import type { LodTier } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { TrackConfigModel } from '@jbrowse/core/pluggableElementTypes/models'
import type { SimpleFeatureSerialized } from '@jbrowse/core/util'

/**
 * A clicked ribbon's feature with the alignment string the band left in the
 * worker, read back by id at `lodTier`, the tier the ribbon was fetched at. The
 * feature as given where it already carries one, where the widget names no tier,
 * and where the file has none.
 */
export async function withAlignmentString({
  session,
  track,
  feat,
  lodTier,
}: {
  session: MateDiscoveryHost
  track: TrackConfigModel | undefined
  feat: SimpleFeatureSerialized
  lodTier: LodTier | undefined
}) {
  const feature = new SimpleFeature(feat)
  if (!track || !lodTier || hasAlignmentString(feature)) {
    return feature
  }
  const { rpcManager } = session
  const sessionId = getConfRpcSessionId(track)
  const { feature: record } = await withAdapterSession(
    rpcManager,
    sessionId,
    () =>
      rpcManager.call(
        sessionId,
        'GetPileupFeatureDetails',
        // eslint-disable-next-line no-restricted-syntax -- a click owns no signal or status field, and one base of an open track is a short read
        {
          adapterConfig: readConfObject(track, 'adapter'),
          regions: [
            {
              refName: feature.get('refName'),
              assemblyName: `${feature.get('assemblyName')}`,
              start: feature.get('start'),
              end: feature.get('start') + 1,
            },
          ],
          featureId: feature.id(),
          lodTier,
        },
      ),
  )
  // the strings alone: the record's names are in the file's spelling, and the
  // clicked feature's in the session's
  return record
    ? new SimpleFeature({
        ...feat,
        CIGAR: record.CIGAR,
        coarseCigar: record.coarseCigar,
      })
    : feature
}
