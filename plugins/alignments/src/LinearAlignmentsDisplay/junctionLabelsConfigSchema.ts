import { ConfigurationSchema } from '@jbrowse/core/configuration'

/**
 * #config JunctionLabels
 * #category display
 * The junctions band's `labels` layer, the track menu's Show aggregate arc
 * counts: each junction's supporting-read count, drawn at its arc's apex.
 * Counts that would print over one another, such as those of an inversion's
 * two junction classes leaving one breakpoint, are set side by side in the
 * order their arcs run, each moved count underlined in its arc's color; of
 * two arcs of one color and class there, only the heavier's count shows.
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
