import { ConfigurationSchema } from '@jbrowse/core/configuration'

import { laneTrackYSchema } from './laneTrackYConfigSchema.ts'

/**
 * #config MultiWayLaneTrackEncoding
 * #category display
 * A lane track's `encoding`: `y.scale`, the value scale every lane's strip
 * draws its marks through, spelled as the mark display's `encoding.y.scale`.
 * It starts at a 0.99 fence, so one lane's spike leaves the others legible,
 * and reaches 0, since a strip draws no axis to show a cut-off bar.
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
     * The value axis every lane's strip shares, a
     * [MultiWayLaneTrackY](../multiwaylanetracky).
     */
    y: laneTrackYSchema,
  },
  { closed: true },
)
