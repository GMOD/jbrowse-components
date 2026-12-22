import { ConfigurationSchema } from '@jbrowse/core/configuration'

/**
 * #config LaneRowAxis
 * #category display
 * `rows.axis` on the multi-way synteny display: whether and how the tree
 * `rows.tree` holds draws left of the lanes. A lane's name draws on the lane,
 * by `labels.lanes`.
 *
 * #example
 * ```js
 * { type: 'MultiWaySyntenyDisplay', rows: { axis: { width: 140 } } }
 * ```
 */
export const laneRowAxisConfigSchema = ConfigurationSchema(
  'LaneRowAxis',
  {
    /**
     * #slot
     * Whether the tree draws. The lanes stack down it either way.
     */
    tree: {
      type: 'boolean',
      defaultValue: true,
      description:
        'draw rows.tree left of the lanes, which stack down it either way',
    },
    /**
     * #slot
     */
    branchLength: {
      type: 'boolean',
      defaultValue: true,
      description:
        'place the tree’s nodes by branch length, where the newick has lengths, rather than evenly by topology',
    },
    /**
     * #slot
     * A drag on the tree's right edge writes this.
     */
    width: {
      type: 'number',
      defaultValue: 80,
      description:
        'width in px of the tree, which a drag on its edge also writes',
    },
  },
  { closed: true },
)
