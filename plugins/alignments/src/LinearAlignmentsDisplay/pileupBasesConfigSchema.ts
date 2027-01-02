import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { encodingOptions } from '@jbrowse/display-kit/colorConfigSchema'
import { fieldPredicateList } from '@jbrowse/display-kit/fieldPredicateConfigSchema'

import { BASES_FILTER_DEFAULTS } from '../shared/basesFilter.ts'
import { alignmentsBaseColorConfigSchema } from './alignmentsBaseColorConfigSchema.ts'
import { pileupBasesUnmodifiedConfigSchema } from './pileupBasesUnmodifiedConfigSchema.ts'

/**
 * #config PileupBases
 * #category display
 * The pileup's `bases` layer, a cell per base over the reads:
 * `encoding.color` names what it paints, and naming a field turns it on.
 * `show: false` hides it and keeps the field for the way back. Its `filter` picks the modification calls the
 * `modifications` and `bisulfite` fields paint, and `unmodified` adds the
 * unmodified side in blue.
 *
 * Under those two fields the layer also stacks modification bars in the
 * coverage band, from the calls its cells paint, so both bands agree. A
 * coverage-only methylation track hides the pileup and keeps the layer on,
 * as the last example does.
 *
 * #example
 * ```js
 * {
 *   type: 'LinearAlignmentsDisplay',
 *   pileup: { bases: { encoding: { color: 'baseQuality' } } },
 *   encoding: { color: 'tags.HP' },
 * }
 * ```
 * ```js
 * {
 *   type: 'LinearAlignmentsDisplay',
 *   pileup: {
 *     bases: {
 *       encoding: { color: 'modifications' },
 *       filter: [
 *         { field: 'probability', gte: 0.5 },
 *         { field: 'code', oneOf: ['a'] },
 *       ],
 *     },
 *   },
 * }
 * ```
 * ```js
 * {
 *   type: 'LinearAlignmentsDisplay',
 *   pileup: {
 *     bases: {
 *       encoding: { color: 'modifications' },
 *       filter: [{ field: 'context', oneOf: ['CHG'] }],
 *       unmodified: { show: true },
 *     },
 *   },
 * }
 * ```
 * ```js
 * {
 *   type: 'LinearAlignmentsDisplay',
 *   pileup: {
 *     show: false,
 *     bases: { encoding: { color: 'modifications' } },
 *   },
 * }
 * ```
 */
export const pileupBasesConfigSchema = ConfigurationSchema(
  'PileupBases',
  {
    /**
     * #slot
     * Unset, the layer draws whenever `encoding.color` names a field.
     */
    show: {
      type: 'maybeBoolean',
      description:
        'draw the per-base layer over the reads, and its modification bars in the coverage band; unset draws it while a field is named, false hides it and keeps the field',
    },
    /**
     * #slot encoding
     * The layer's channels: `encoding.color`, the per-base variable.
     */
    encoding: ConfigurationSchema(
      'PileupBasesEncoding',
      {
        /**
         * #slot encoding.color
         * The per-base variable the layer paints.
         */
        color: alignmentsBaseColorConfigSchema,
      },
      encodingOptions,
    ),
    /**
     * #slot filter
     * The modification calls drawn, by `probability` (0 to 1), `context`
     * (any of `CG`, `CHG` and `CHH`: `oneOf: ['CHG', 'CHH']` is non-CpG) and
     * `code` (`m`, `h`, `a`, ...). Unwritten, a field keeps its default:
     * `probability` at least 0.5, which 5mC and 5hmC ignore beside `unmodified`,
     * `context` CG, which the methylation fill and bisulfite read, and every
     * code. An entry naming a field with no test, `{ field: 'context' }`,
     * drops that field's default; for `context` that is every cytosine, as
     * naming all three is.
     */
    filter: fieldPredicateList({ defaults: BASES_FILTER_DEFAULTS }),
    /**
     * #slot unmodified
     * The unmodified side, in blue, under the `modifications` and
     * `bisulfite` fields: the methylation view.
     */
    unmodified: pileupBasesUnmodifiedConfigSchema,
  },
  { closed: true, plot: true },
)
