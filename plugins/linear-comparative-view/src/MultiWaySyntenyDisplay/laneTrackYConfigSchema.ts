import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { yScaleSchema } from '@jbrowse/wiggle-core'

/**
 * #config MultiWayLaneTrackY
 * #category display
 * A lane track's value axis, which a strip draws no guide for: only its
 * `scale`, the mark display's [YScale](../yscale) without `share`, since the
 * entry's own lanes are what it is shared by. An axis, a grid or rules are
 * additive later.
 *
 * #example
 * ```js
 * { scale: { type: 'log', domainMin: 1 } }
 * ```
 */
export const laneTrackYSchema = ConfigurationSchema(
  'MultiWayLaneTrackY',
  {
    /**
     * #slot scale
     * The scale every lane's strip draws through, a [YScale](../yscale) with
     * no `share`, starting at a 0.99 fence.
     */
    scale: yScaleSchema({ fenceQuantile: 0.99, shareable: false }),
  },
  { closed: true },
)
