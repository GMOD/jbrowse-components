import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { COMPUTES_FROM_REFERENCE } from '@jbrowse/core/data_adapters/dataAdapterCache'
import { regionTooLargeConfigSchemaFields } from '@jbrowse/display-kit/regionTooLargeConfigSchemaFields'
import { markListSchema } from '@jbrowse/plugin-marks'

import { laneTrackEncodingSchema } from './laneTrackEncodingConfigSchema.ts'

/**
 * #config MultiWayLaneTrack
 * #category display
 * A strip drawn in every lane through that lane's own frame, from each
 * genome's own track or computed from its sequence, on one value scale
 * shared by every lane. Its marks are the mark display's: `bar`, `line`,
 * `point`, `rule`, and `rect`, which with no `y` fills the strip, and stacks
 * overlapping features in rows after a `pileup` step. A `text` or `link` mark
 * is not drawn, and the track's notices say so. A mark naming no color is
 * grey.
 *
 * #example
 * GC percent as bars, computed from each lane's own sequence, so a hub
 * star's lanes on genomes the session lacks draw it too:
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
 *
 * #example
 * Each genome's RepeatMasker intervals as a band colored by repeat class,
 * from a track per genome with the trackId `<genome>-rmsk`:
 * ```js
 * {
 *   type: 'MultiWaySyntenyDisplay',
 *   displayId: 'hg38_liftOver_multiway-MultiWaySyntenyDisplay',
 *   laneTracks: [
 *     {
 *       name: 'Repeats',
 *       tracks: ['{assembly}-rmsk'],
 *       height: 12,
 *       marks: [{ mark: 'rect', encoding: { color: { field: 'repClass' } } }],
 *     },
 *   ],
 * }
 * ```
 *
 * #example
 * Methylation as a line on a fixed 0 to 1 scale, so every lane and every
 * locus reads alike:
 * ```js
 * {
 *   type: 'MultiWaySyntenyDisplay',
 *   displayId: 'hg38_liftOver_multiway-MultiWaySyntenyDisplay',
 *   laneTracks: [
 *     {
 *       name: 'CpG methylation',
 *       tracks: ['{assembly}-methylation'],
 *       encoding: { y: { scale: { domainMin: 0, domainMax: 1 } } },
 *       marks: [{ mark: 'line', encoding: { y: 'score' } }],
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
      description:
        'what the key row above the lanes calls the strip, beside the range its values draw over',
    },
    /**
     * #slot tracks
     */
    tracks: {
      type: 'stringArray',
      defaultValue: [],
      description:
        "the trackIds the lanes draw the entry from, matched to a lane by the track's assembly. An entry spelling `{assembly}`, such as `{assembly}-gc5Base`, names in each lane the track whose id has that lane's genome, or any of its aliases, written there. Plain ids outrank `{assembly}` entries, and an earlier entry outranks a later one. A lane no entry names says in its band that it has no track. One track serves every lane whose genome its `assemblyNames` lists: a feature draws in each lane whose contig answers to its `refName`, so genomes sharing contig names, such as `chr1`, need a file each",
    },
    /**
     * #slot fromSequence
     */
    fromSequence: {
      type: 'maybeFrozen',
      holds: 'adapter',
      capability: COMPUTES_FROM_REFERENCE,
      description:
        "an adapter computing its features from the sequence alone, such as `{ type: 'GCContentAdapter' }` or `MotifListAdapter`, which each lane that `tracks` names nothing for reads through that lane's own genome. Any other adapter reads one file at every lane's coordinates, so no lane reads it and the display's notices say so",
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
     * The mark display's marks, drawn in each lane's strip; a mean such as a
     * bigWig's `score` compares across lanes, where a `count` or `sum` reads
     * denser on a zoomed-out lane. A mark's `minBpPerPx` and `maxBpPerPx`
     * gate it at each lane's own zoom.
     */
    marks: markListSchema([{ mark: 'bar', encoding: { y: 'score' } }]),
    ...regionTooLargeConfigSchemaFields,
    /**
     * #slot fetchSizeLimit
     */
    fetchSizeLimit: {
      type: 'number',
      defaultValue: 5_000_000,
      description:
        "bytes the entry may fetch for two screens of one lane before the strip says how much it asked for instead of drawing; `fromSequence` counts a byte per base, so its strips draw up to 2.5 Mb of a lane. A limit written here wins over the adapter's own `fetchSizeLimit`; at this default, the adapter's applies where it has one",
      advanced: true,
    },
  },
  { closed: true },
)
