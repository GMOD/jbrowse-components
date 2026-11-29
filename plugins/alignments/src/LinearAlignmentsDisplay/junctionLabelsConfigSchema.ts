import { ConfigurationSchema } from '@jbrowse/core/configuration'

/**
 * #config JunctionLabels
 * #category display
 * The junctions band's `labels` layer, the track menu's Show aggregate arc
 * counts: each junction's supporting-read count, drawn at its arc's apex. Arcs
 * of different colors whose counts would land on one another, such as an
 * inversion's two junction classes leaving one breakpoint, share one row of
 * counts, each in its arc's color; of two arcs of one color there, the
 * heavier's count shows.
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
