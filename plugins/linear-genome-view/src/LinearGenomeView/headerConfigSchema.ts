import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { viewPartConfigSchema } from '@jbrowse/core/configuration/viewPartConfigSchema'

/**
 * #config LinearGenomeViewHeader
 * #category view
 * The linear genome view's `header`: the bar above the tracks with the location
 * box and navigation buttons, and the whole-chromosome `overview` strip below
 * it. Hiding the header hides the overview too.
 *
 * #example
 * ```js
 * { type: 'LinearGenomeView', header: { overview: { show: false } } }
 * ```
 */
export const linearGenomeViewHeaderConfigSchema = ConfigurationSchema(
  'LinearGenomeViewHeader',
  {
    /**
     * #slot
     */
    show: {
      type: 'boolean',
      defaultValue: true,
      description: 'draw the header bar and the overview below it',
    },
    /**
     * #slot
     * the whole-chromosome strip below the bar, a [](/docs/config/viewpart)
     * object
     */
    overview: viewPartConfigSchema,
  },
  { closed: true },
)
