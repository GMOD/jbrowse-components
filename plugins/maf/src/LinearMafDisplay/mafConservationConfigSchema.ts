import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { encodingOptions } from '@jbrowse/display-kit/colorConfigSchema'
import { types } from '@jbrowse/mobx-state-tree'

import { CONSERVATION_UNITS } from './conservationUnits.ts'

/**
 * #config MafConservation
 * #category display
 * The MAF display's `conservation` setting: the band of identity to the
 * reference drawn above the rows, its height, the unit one bar stands for,
 * and the identities its axis runs between.
 *
 * #example
 * ```js
 * { type: 'LinearMafDisplay', conservation: { show: true, unit: 'codon' } }
 * ```
 *
 * #example
 * Close relatives, whose identity never leaves the top of a 0 to 1 axis:
 * ```js
 * {
 *   type: 'LinearMafDisplay',
 *   conservation: {
 *     show: true,
 *     encoding: { y: { scale: { domainMin: 0.9 } } },
 *   },
 * }
 * ```
 */
export const mafConservationConfigSchema = ConfigurationSchema(
  'MafConservation',
  {
    /**
     * #slot
     */
    show: {
      type: 'boolean',
      defaultValue: false,
      description: 'draw the conservation band',
    },
    /**
     * #slot
     */
    height: {
      type: 'number',
      defaultValue: 40,
      description: 'height of the conservation band in pixels',
    },
    /**
     * #slot
     * `codon` reads frames off the MAF adapter's `framesAdapter`, and every
     * species with the reference contig's genetic code.
     */
    unit: {
      type: 'stringEnum',
      model: types.enumeration('MafConservationUnit', CONSERVATION_UNITS),
      defaultValue: 'base',
      description:
        'what one bar stands for: base, its percent identity, or codon, its amino-acid identity',
    },
    /**
     * #slot encoding
     * The band's channels: `encoding.y`, its identity axis.
     */
    encoding: ConfigurationSchema(
      'MafConservationEncoding',
      {
        /**
         * #slot encoding.y
         * The identity axis, which holds only its `scale`.
         */
        y: ConfigurationSchema(
          'MafConservationY',
          {
            /**
             * #slot encoding.y.scale
             * The identities the axis runs between, as fractions. A bar
             * outside them stops at the edge it passed, under the red strip a
             * cut coverage bar wears; the tooltip reads its own identity.
             */
            scale: ConfigurationSchema(
              'MafConservationYScale',
              {
                /**
                 * #slot encoding.y.scale.domainMin
                 */
                domainMin: {
                  type: 'maybeNumber',
                  description:
                    'the identity at the bottom of the axis, 0 to 1; unset is 0, and 0.9 spreads the bars of close relatives',
                },
                /**
                 * #slot encoding.y.scale.domainMax
                 */
                domainMax: {
                  type: 'maybeNumber',
                  description:
                    'the identity at the top of the axis, 0 to 1; unset is 1',
                },
              },
              { closed: true },
            ),
          },
          { closed: true },
        ),
      },
      encodingOptions,
    ),
  },
  { closed: true, plot: true },
)
