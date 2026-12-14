import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { COMPUTES_FROM_REFERENCE } from '@jbrowse/core/data_adapters/dataAdapterCache'
import { markListSchema } from '@jbrowse/plugin-marks'
import { yScaleSchema } from '@jbrowse/wiggle-core'

/**
 * #config MultiWayLaneTrackEncoding
 * #category display
 * A lane track's `encoding`: `y.scale`, the value scale every lane's strip
 * draws its marks through, spelled as the mark display's `encoding.y.scale`
 * ([YScale](../yscale)). It starts at a 0.99 fence, so one lane's spike
 * leaves the others legible, and reaches 0, since a strip draws no axis to
 * show a cut-off bar. A strip has no axis or rules to draw, and its scale is
 * shared by its own lanes rather than other tracks, so `share` is said in the
 * band's title rather than honored.
 */
export const laneTrackEncodingSchema = ConfigurationSchema(
  'MultiWayLaneTrackEncoding',
  {
    /**
     * #slot y
     */
    y: ConfigurationSchema(
      'MultiWayLaneTrackY',
      {
        /**
         * #slot y.scale
         */
        scale: yScaleSchema({ fenceQuantile: 0.99 }),
      },
      { closed: true },
    ),
  },
  { closed: true },
)

/**
 * #config MultiWayLaneTrack
 * #category display
 * A track drawn in every lane through that lane's own frame, from each
 * genome's own track, on one value scale shared by every lane.
 *
 * #example
 * GC percent as bars above every lane's genes, from each genome's UCSC
 * gc5Base bigWig added as a track with the trackId `<genome>-gc5Base`:
 * ```js
 * {
 *   type: 'MultiWaySyntenyDisplay',
 *   displayId: 'hg38_liftover_multiway-MultiWaySyntenyDisplay',
 *   laneTracks: [
 *     {
 *       name: 'GC %',
 *       tracks: ['{assembly}-gc5Base'],
 *       marks: [{ mark: 'bar', encoding: { y: 'score' } }],
 *     },
 *   ],
 * }
 * ```
 *
 * #example
 * GC content computed from each genome's own sequence, one entry for every
 * lane, a hub star's lanes on genomes the session lacks included:
 * ```js
 * {
 *   type: 'MultiWaySyntenyDisplay',
 *   displayId: 'hg38_liftOver_multiway-MultiWaySyntenyDisplay',
 *   laneTracks: [
 *     {
 *       name: 'GC',
 *       fromSequence: { type: 'GCContentAdapter', window: 1000 },
 *       marks: [{ mark: 'bar', encoding: { y: 'score' } }],
 *     },
 *   ],
 * }
 * ```
 */
export const laneTrackConfigSchema = ConfigurationSchema(
  'MultiWayLaneTrack',
  {
    /**
     * #slot name
     */
    name: {
      type: 'string',
      defaultValue: '',
      description: "label of the entry's band",
    },
    /**
     * #slot tracks
     */
    tracks: {
      type: 'stringArray',
      defaultValue: [],
      description:
        "the trackIds the lanes draw the entry from, matched to a lane by the track's assembly. An entry spelling `{assembly}`, such as `{assembly}-gc5Base`, names in each lane the track whose id has that lane's genome, or any of its aliases, written there. Plain ids outrank `{assembly}` entries, and an earlier entry outranks a later one. A lane no entry names draws an empty band",
    },
    /**
     * #slot fromSequence
     */
    fromSequence: {
      type: 'maybeFrozen',
      holds: 'adapter',
      capability: COMPUTES_FROM_REFERENCE,
      description:
        "an adapter computing its features from the sequence alone, such as `{ type: 'GCContentAdapter' }` or `MotifListAdapter`, which each lane that `tracks` names nothing for reads through that lane's own genome. Any other adapter reads one file at every lane's coordinates, so it is read by no lane and the band's title says so. A lane reads it only while its window is under 5 Mb, since that window is the sequence it downloads, and the band's title tells the reader to zoom in past that",
    },
    /**
     * #slot height
     */
    height: {
      type: 'number',
      defaultValue: 24,
      exclusiveMinimum: 0,
      description: 'px of band the entry takes in each lane',
    },
    /**
     * #slot encoding
     * `y.scale`, the scale every lane's strip shares, a
     * [MultiWayLaneTrackEncoding](../multiwaylanetrackencoding).
     */
    encoding: laneTrackEncodingSchema,
    /**
     * #slot origin
     * The value bars grow from and a line drops to across a gap, as the mark
     * display's `origin`; the scale reaches it whenever a bar draws, unless a
     * log scale cannot.
     */
    origin: {
      type: 'number',
      defaultValue: 0,
      description:
        'The value bars grow from and a line drops to across a gap; the scale reaches it whenever a bar draws, unless a log scale cannot',
    },
    /**
     * #slot marks
     * The mark display's marks, drawn over each lane's features; a mean such
     * as a bigWig's `score` compares across lanes, where a `count` or `sum`
     * reads denser on a zoomed-out lane.
     */
    marks: markListSchema([{ mark: 'bar', encoding: { y: 'score' } }]),
  },
  { closed: true },
)
