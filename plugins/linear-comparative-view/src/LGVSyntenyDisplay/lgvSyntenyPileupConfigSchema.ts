import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { pileupConfigSchema } from '@jbrowse/plugin-alignments'

/**
 * #config LGVSyntenyPileup
 * #category display
 * The LGVSyntenyDisplay's `pileup` setting: the [Pileup](../pileup) object
 * with `collapsed` defaulting to on, so an all-vs-all track faceted by mate
 * assembly draws each mate genome as one band, repeat depth shown as darker
 * shading rather than as extra rows. The alignments display defaults it off,
 * where a section is a read category and the stack is the information.
 * `fadeLowFrequency` defaults on too: an alignment is depth 1, which the
 * pileup's two-read floor would fail at every mark.
 *
 * #example
 * ```js
 * { type: 'LGVSyntenyDisplay', pileup: { collapsed: false } }
 * ```
 */
export const lgvSyntenyPileupConfigSchema = ConfigurationSchema(
  'LGVSyntenyPileup',
  {
    /**
     * #slot collapsed
     */
    collapsed: {
      type: 'boolean',
      defaultValue: true,
      description:
        'draw each facet section as a single row rather than a stack',
    },
    /**
     * #slot fadeLowFrequency
     * The depth ramp rather than the reads pileup's read-count floor: a
     * genome alignment is depth 1, where a mark is 100% of the depth and
     * clears the ramp, but one read can never clear a floor of two.
     */
    fadeLowFrequency: {
      type: 'boolean',
      defaultValue: true,
      description:
        "judge sub-pixel mismatch, insertion, deletion and clip marks by the depth ramp, which a depth-1 alignment's marks clear; off applies the reads pileup's floor of 2 reads and 25% of depth, which no depth-1 mark clears",
      advanced: true,
    },
  },
  {
    /**
     * #baseConfiguration
     */
    baseConfiguration: pileupConfigSchema,
    closed: true,
  },
)
