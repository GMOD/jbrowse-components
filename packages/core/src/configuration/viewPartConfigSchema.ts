import { ConfigurationSchema } from './configurationSchema.ts'

/**
 * #config ViewPart
 * #category view
 * A part of a view that turns off through `show`: the resize handle, the track
 * selector button, the import form and so on.
 *
 * #example
 * ```js
 * { type: 'CircularView', resizeHandle: { show: false } }
 * ```
 */
export const viewPartConfigSchema = ConfigurationSchema(
  'ViewPart',
  {
    /**
     * #slot
     */
    show: { type: 'boolean', defaultValue: true, description: 'draw the part' },
  },
  { closed: true },
)
