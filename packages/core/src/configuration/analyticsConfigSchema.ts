import { ConfigurationSchema } from './configurationSchema.ts'

/**
 * #config Analytics
 * #category root
 * The root config's `analytics`: whether the app reports anonymous usage.
 *
 * #example
 * ```json
 * { "configuration": { "analytics": { "enabled": false } } }
 * ```
 */
export const analyticsConfigSchema = ConfigurationSchema(
  'Analytics',
  {
    /**
     * #slot
     */
    enabled: {
      type: 'boolean',
      defaultValue: true,
      description: 'collect anonymous usage analytics',
      advanced: true,
    },
  },
  { closed: true },
)
