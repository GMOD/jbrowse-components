import { ConfigurationSchema } from '@jbrowse/core/configuration'

/**
 * #config JunctionLabels
 * #category display
 * The junctions band's `labels` layer, the track menu's Show aggregate arc
 * counts: each junction's supporting-read count, drawn at its arc's apex.
 *
 * #example
 * ```js
 * { type: 'LinearAlignmentsDisplay', junctions: { labels: { show: true } } }
 * ```
 */
export const junctionLabelsConfigSchema = ConfigurationSchema(
  'JunctionLabels',
  {
    /**
     * #slot
     */
    show: {
      type: 'boolean',
      defaultValue: false,
      description: 'draw the supporting-read count on each arc',
    },
  },
  { closed: true },
)
