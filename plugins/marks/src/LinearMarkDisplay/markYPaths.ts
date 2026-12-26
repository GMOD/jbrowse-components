import { yScaleMembers } from '@jbrowse/wiggle-core'

import type { YScalePaths } from '@jbrowse/wiggle-core'

const Y = ['encoding', 'y'] as const

/**
 * Where the mark display's y scale members live, checked against its schema
 * in `configSchema.ts`.
 */
export const MARK_Y_PATHS = {
  members: yScaleMembers(Y),
  reset: [Y],
} as const satisfies YScalePaths
