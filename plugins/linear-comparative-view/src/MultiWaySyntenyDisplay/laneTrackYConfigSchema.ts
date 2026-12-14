import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { VALUE_SCALE_TYPES } from '@jbrowse/display-ui/yAxisConstants'
import { types } from '@jbrowse/mobx-state-tree'

/**
 * #config MultiWayLaneTrackY
 * #category display
 * A lane track's value scale, the members of the mark display's
 * `encoding.y.scale` ([YScale](../yscale)) a strip honors. A strip draws no
 * axis, grid or rules, and its scale is shared by the entry's own lanes, so
 * it takes no `share`; each is additive later.
 *
 * #example
 * ```js
 * { scale: { type: 'log', domainMin: 1 } }
 * ```
 */
export const laneTrackYSchema = ConfigurationSchema(
  'MultiWayLaneTrackY',
  {
    /**
     * #slot scale
     * The scale every lane's strip draws through.
     */
    scale: ConfigurationSchema(
      'MultiWayLaneTrackScale',
      {
        /**
         * #slot scale.type
         * `linear`, `log` or `symlog`, as the mark display's.
         */
        type: {
          type: 'stringEnum',
          model: types.enumeration('MultiWayLaneTrackScaleType', [
            ...VALUE_SCALE_TYPES,
          ]),
          defaultValue: 'linear',
        },
        /**
         * #slot scale.domainMin
         * The scale's pinned bottom; unset autoscales it over every lane.
         */
        domainMin: { type: 'maybeNumber' },
        /**
         * #slot scale.domainMax
         * The scale's pinned top; unset autoscales it over every lane.
         */
        domainMax: { type: 'maybeNumber' },
        /**
         * #slot scale.zero
         * Whether an autoscaled linear or symlog scale reaches 0, on by
         * default since a strip draws no axis to show a cut-off bar.
         */
        zero: { type: 'boolean', defaultValue: true },
        /**
         * #slot scale.fenceQuantile
         * The fence for an unpinned end's outliers, as the mark display's;
         * 0.99 by default, so one lane's spike leaves the others legible.
         */
        fenceQuantile: { type: 'number', defaultValue: 0.99 },
        /**
         * #slot scale.constant
         * Width of symlog's linear region around zero; `0` derives it from
         * the domain.
         */
        constant: { type: 'number', defaultValue: 0, advanced: true },
      },
      { closed: true },
    ),
  },
  { closed: true },
)
