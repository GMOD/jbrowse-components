import { yScaleMembers } from '@jbrowse/wiggle-core'

import type { YScalePaths } from '@jbrowse/wiggle-core'

const Y = ['encoding', 'y'] as const

/**
 * Where the wiggle display's y scale members live, checked against its schema
 * in `LinearWiggleDisplay/configSchema.ts`. A reset leaves `field` alone.
 */
export const WIGGLE_Y_PATHS = {
  members: yScaleMembers(Y),
  reset: [
    [...Y, 'scale'],
    [...Y, 'axis'],
    [...Y, 'rules'],
  ],
} as const satisfies YScalePaths
