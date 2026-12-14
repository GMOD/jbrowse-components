import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { yChannelSchema } from '@jbrowse/wiggle-core'

/**
 * #config MultiWayLaneTrackEncoding
 * #category display
 * A lane track's `encoding`: `y`, the value axis every lane's strip draws its
 * marks through, spelled as the mark display's `encoding.y`. Its scale starts
 * at a 0.99 fence, so one lane's spike leaves the others legible, and reaches
 * 0, since a strip draws no axis to show a cut-off bar. A strip draws no axis
 * title, grid or rules, and its scale is shared by its own lanes rather than
 * other tracks, so each of those, and `scale.share`, is said in the band's
 * title rather than honored.
 *
 * #example
 * ```js
 * { encoding: { y: { scale: { domainMin: 0, domainMax: 1 } } } }
 * ```
 */
export const laneTrackEncodingSchema = ConfigurationSchema(
  'MultiWayLaneTrackEncoding',
  {
    /**
     * #slot y
     * The value axis every lane's strip shares, a [YChannel](../ychannel):
     * its `scale` is read.
     */
    y: yChannelSchema({ fenceQuantile: 0.99 }),
  },
  { closed: true },
)
