import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { types } from '@jbrowse/mobx-state-tree'

import { JUNCTIONS_PLACEMENTS } from './constants.ts'
import { junctionLabelsConfigSchema } from './junctionLabelsConfigSchema.ts'

/**
 * #config Junctions
 * #category display
 * The alignments display's `junctions` setting, the band the track menu calls
 * Aggregate arcs: one arc per junction, standing for every read with it, in a
 * strip above the coverage band by default, or over it or in a strip below it,
 * and in a strip of their own while `coverage.show` is off. An arc's stroke
 * widens with its read count, 1 to 6 px, and a wider one is more see-through,
 * so a light junction under a heavy one still shows. The band counts each splice junction from the
 * reads' N gaps, each deletion of 50 bp or more the reads carry as a D inside
 * one record (secondary alignments left out), and each join of a split
 * read's segments by its class (`junction.class`: `deletion`, `duplication`,
 * which a circRNA back-splice is, or `inversion` within one reference, and
 * `translocation` between two), once per pair of read-adjacent segments as
 * the read arcs count support. One junction is one exact span of one kind,
 * so a gapped and a split deletion on the same span count apart. A join
 * between two references draws only once the fetched regions hold both of
 * its breakends and both segments are placed above MAPQ 0, as a dome half as
 * tall as its feet are apart, held at the band's reach; under a `facet` it
 * draws in the section of its piece on the lesser refName. A split junction
 * takes its class's read-arc color, a join between references the
 * inter-chromosomal one, and a gapped deletion the deletion-type one. Which
 * junctions draw is the
 * display's `filter`, by its `junction` fields: `junction.source: gap` keeps
 * splices and gapped deletions, `junction.class: deletion` both spellings of
 * a deletion.
 *
 * #example
 * ```js
 * {
 *   type: 'LinearAlignmentsDisplay',
 *   junctions: { placement: 'auto', labels: { show: true } },
 *   filter: [
 *     { field: 'junction.reads', gte: 5 },
 *     { field: 'junction.canonical', equal: true },
 *     { field: 'junction.class', oneOf: ['splice', 'duplication'] },
 *   ],
 * }
 * ```
 */
export const junctionsConfigSchema = ConfigurationSchema(
  'Junctions',
  {
    /**
     * #slot
     */
    show: {
      type: 'boolean',
      defaultValue: true,
      description: 'draw the junction arcs',
    },
    /**
     * #slot
     */
    height: {
      type: 'number',
      defaultValue: 60,
      description:
        'height in pixels of the strip the arcs draw in above or below the coverage band',
    },
    /**
     * #slot
     */
    placement: {
      type: 'stringEnum',
      model: types.enumeration('JunctionsPlacement', [...JUNCTIONS_PLACEMENTS]),
      defaultValue: 'above',
      description:
        'where the arcs sit against the coverage band: above in a strip of their own over it (the default), overlay on its histogram, below in a strip under it, or auto, which sends a junction below where it would cross another. With coverage hidden there is nothing to overlay: overlay and auto draw every arc hanging in the strip below, and above keeps its strip, arcs rising',
    },
    /**
     * #slot labels
     * The read count on each arc: `show`.
     */
    labels: junctionLabelsConfigSchema,
  },
  { closed: true, plot: true },
)
