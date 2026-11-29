import { ConfigurationSchema } from '@jbrowse/core/configuration'

/**
 * #config JunctionLabels
 * #category display
 * The junctions band's `labels` layer, the track menu's Show aggregate arc
 * counts: each junction's supporting-read count, drawn at its arc's apex.
 * Counts that would print over or within 4.5 px of one another, such as those
 * of two arcs leaving one breakpoint, are set side by side in the order their
 * arcs run, the count pushed aside and the one it was pushed off each
 * underlined in its arc's color. A count that would stand far from its arc is
 * left out, and of arcs of one color and class whose apexes and spans lie
 * within 2 px of each other on screen, only the heaviest's count shows.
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
