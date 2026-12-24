import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { viewPartConfigSchema } from '@jbrowse/core/configuration/viewPartConfigSchema'

/**
 * #config HighlightBands
 * #category session
 * A session's `highlightBands`: whether every view draws the bands of the
 * session's `highlights`, and the `labels` written on them.
 *
 * #example
 * ```js
 * { name: 'My session', highlightBands: { labels: { show: false } } }
 * ```
 */
export const highlightBandsConfigSchema = ConfigurationSchema(
  'HighlightBands',
  {
    /**
     * #slot
     */
    show: {
      type: 'boolean',
      defaultValue: true,
      description: 'draw the bands and their labels',
    },
    /**
     * #slot
     * the text on each band, a [](/docs/config/viewpart) object
     */
    labels: viewPartConfigSchema,
  },
  { closed: true },
)
