import { ConfigurationSchema } from '@jbrowse/core/configuration'

import { DEFAULT_FEATURE_HEIGHT } from '../RenderFeatureDataRPC/renderConfig.ts'

/**
 * #config FeatureMark
 * #category display
 * The feature displays' `mark`, the box each feature draws as: its
 * `height`, as the alignments display's `pileup.mark.height` is each read's.
 *
 * #example
 * ```js
 * { type: 'LinearBasicDisplay', mark: { height: 6 } }
 * ```
 */
export const featureMarkConfigSchema = ConfigurationSchema(
  'FeatureMark',
  {
    /**
     * #slot
     * The main body's height in px under `compactness: 'normal'`. The worker
     * reads it, so a new height refetches; compact draws it at 0.6 of this
     * and superCompact at 0.3 on the main thread, so a preset never does.
     */
    height: {
      type: 'number',
      defaultValue: DEFAULT_FEATURE_HEIGHT,
      description: 'height of each feature body in pixels',
    },
  },
  { closed: true, plot: true },
)
