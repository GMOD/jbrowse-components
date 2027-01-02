import { ConfigurationSchema } from '@jbrowse/core/configuration'

/**
 * #config SyntenyOffscreen
 * #category view
 * The synteny views' `offscreen` part: a mark along the edge of a band for
 * every alignment whose other end lies where the facing row is not looking,
 * which a hover names. The linear synteny view marks both edges, and a click
 * goes there. The multi-way display marks one edge of each band.
 *
 * #example
 * ```js
 * { type: 'LinearSyntenyView', offscreen: { show: false } }
 * ```
 */
export const syntenyOffscreenConfigSchema = ConfigurationSchema(
  'SyntenyOffscreen',
  {
    /**
     * #slot
     */
    show: {
      type: 'boolean',
      defaultValue: true,
      description:
        'draw the marks; in the linear synteny view, off also skips the second query per pair of rows they cost, which Follow still makes',
    },
  },
  { closed: true },
)
