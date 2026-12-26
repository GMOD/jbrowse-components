import { ConfigurationSchema } from '@jbrowse/core/configuration'

import { yChannelSchema } from './yChannelConfigSchema.ts'
import { yEncodingSchema } from './yEncodingConfigSchema.ts'
import { yScaleMembers } from './yScalePaths.ts'

import type { YScalePaths } from './yScalePaths.ts'

const Y = ['encoding', 'y'] as const

export const TEST_Y_PATHS = {
  members: yScaleMembers(Y),
  reset: [Y],
} as const satisfies YScalePaths

/** A display config holding a y scale alone. */
export const TestYConfig = ConfigurationSchema('TestYConfig', {
  encoding: yEncodingSchema(yChannelSchema()),
})
