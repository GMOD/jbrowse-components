import { ConfigurationSchema } from '@jbrowse/core/configuration'

import { yChannelSchema } from './yChannelConfigSchema.ts'
import { yEncodingSchema } from './yEncodingConfigSchema.ts'

import type { YScalePaths } from './yScalePaths.ts'

const Y = ['encoding', 'y'] as const

export const TEST_Y_PATHS = {
  members: {
    type: [...Y, 'scale', 'type'],
    zero: [...Y, 'scale', 'zero'],
    domainMin: [...Y, 'scale', 'domainMin'],
    domainMax: [...Y, 'scale', 'domainMax'],
    fence: [...Y, 'scale', 'fenceQuantile'],
    constant: [...Y, 'scale', 'constant'],
    share: [...Y, 'scale', 'share'],
    title: [...Y, 'axis', 'title'],
    show: [...Y, 'axis', 'show'],
    grid: [...Y, 'axis', 'grid'],
    rules: [...Y, 'rules'],
  },
  reset: [Y],
} as const satisfies YScalePaths

/** A display config holding a y scale alone. */
export const TestYConfig = ConfigurationSchema('TestYConfig', {
  encoding: yEncodingSchema(yChannelSchema()),
})
