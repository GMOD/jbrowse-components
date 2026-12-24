import { ConfigurationSchema } from '@jbrowse/core/configuration'

/**
 * #config EmbeddedMenuBar
 * #category root
 * The `menuBar` of the embedded linear genome view: the app-shaped `File` menu
 * above the view, off until asked for.
 *
 * #example
 * ```js
 * { menuBar: { show: true } }
 * ```
 */
export const menuBarConfigSchema = ConfigurationSchema(
  'EmbeddedMenuBar',
  {
    /**
     * #slot
     */
    show: { type: 'boolean', defaultValue: false, description: 'draw the bar' },
  },
  { closed: true },
)
