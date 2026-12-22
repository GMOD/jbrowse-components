import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { stringList } from '@jbrowse/display-kit/rowArrangementConfigSchema'
import {
  SECTION_FACET_WRITES,
  sectionFacetConfigSchema,
} from '@jbrowse/display-kit/sectionFacetConfigSchema'

/**
 * #config AlignmentsFacet
 * #category display
 * The alignments displays' `facet`: SectionFacet's `field`, `sort` and
 * `hidden`, and the sections drawn as their coverage alone.
 *
 * #example
 * ```js
 * {
 *   type: 'LinearAlignmentsDisplay',
 *   facet: { field: 'tags.HP', coverageOnly: ['2'] },
 * }
 * ```
 */
export const alignmentsFacetConfigSchema = ConfigurationSchema(
  'AlignmentsFacet',
  {
    /**
     * #slot coverageOnly
     * The keys of the sections that draw their coverage and no reads, as the
     * arrow on a section's chip writes them. A new `field` starts with none.
     */
    coverageOnly: {
      type: 'stringArray',
      defaultValue: [],
      description: 'keys of the sections that draw coverage and no reads',
    },
  },
  {
    /**
     * #baseConfiguration
     */
    baseConfiguration: sectionFacetConfigSchema,
    writes: {
      ...SECTION_FACET_WRITES,
      keyed: [...SECTION_FACET_WRITES.keyed, 'coverageOnly'],
    },
    preProcessSnapshot: snap => ({
      ...snap,
      ...stringList(snap, 'coverageOnly', 'facet'),
    }),
  },
)
