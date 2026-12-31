import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { encodingOptions } from '@jbrowse/display-kit/colorConfigSchema'
import { fieldPredicateList } from '@jbrowse/display-kit/fieldPredicateConfigSchema'
import {
  syntenyIndelsConfigSchema,
  syntenyMarkConfigSchema,
  syntenyOpacityConfigSchema,
} from '@jbrowse/synteny-core'

import { ribbonColorConfigSchema } from './ribbonColorConfigSchema.ts'

/**
 * #config MultiWayRibbons
 * #category display
 * The multi-way synteny display's `ribbons`: the bands joining each gene's
 * placements in adjacent lanes.
 *
 * #example
 * ```js
 * { type: 'MultiWaySyntenyDisplay', ribbons: { encoding: { color: 'identity' } } }
 * ```
 *
 * Curved sides, the linear synteny view's `mark` spelled the same:
 * ```js
 * { type: 'MultiWaySyntenyDisplay', ribbons: { mark: { interpolate: 'bump' } } }
 * ```
 *
 * Denser ribbons, and only the pairs at 98% identity or more, as the linear
 * synteny view's `encoding.opacity` and `filter` write them:
 * ```js
 * {
 *   type: 'MultiWaySyntenyDisplay',
 *   ribbons: {
 *     encoding: { opacity: 0.6 },
 *     filter: [{ field: 'identity', gte: 0.98 }],
 *   },
 * }
 * ```
 *
 * Each alignment's insertions and deletions painted, the linear synteny
 * view's `indels` spelled the same:
 * ```js
 * { type: 'MultiWaySyntenyDisplay', ribbons: { indels: { encoding: { opacity: 1 } } } }
 * ```
 */
export const ribbonsConfigSchema = ConfigurationSchema(
  'MultiWayRibbons',
  {
    /**
     * #slot encoding
     * The channels each ribbon paints through.
     */
    encoding: ConfigurationSchema(
      'MultiWayRibbonsEncoding',
      {
        /**
         * #slot encoding.color
         * `{ value }` paints every ribbon; `"strand"` the record's strand,
         * `"identity"` a preset ramp and `"group"` a declared column.
         */
        color: ribbonColorConfigSchema,
        /**
         * #slot encoding.opacity
         * A [](/docs/config/syntenyopacity) object: `0.6` draws every ribbon
         * at that opacity, a field fades each by its value; unset, 0.3.
         */
        opacity: syntenyOpacityConfigSchema,
      },
      encodingOptions,
    ),
    /**
     * #slot mark
     * How each ribbon draws: `interpolate` picks straight or S-curved sides.
     */
    mark: syntenyMarkConfigSchema,
    /**
     * #slot indels
     * A [](/docs/config/syntenyindels) object: the insertions and deletions a
     * pixel wide inside each alignment. Unset, they paint for a source whose
     * lanes are read against the anchor at its own asking, as a graph's
     * haplotype walks are, and stay gaps for every other. A gap between two
     * alignments is never painted.
     */
    indels: syntenyIndelsConfigSchema,
    /**
     * #slot filter
     * The ribbons drawn, a list of [](/docs/config/fieldpredicate) entries a
     * ribbon must all pass. A field is any field `color` takes, or `length`,
     * the record's bp. "Hide unlabelled rows" writes `{ field, valid: true }`
     * for the field the ribbons paint by.
     */
    filter: fieldPredicateList(),
  },
  { closed: true, plot: true },
)
