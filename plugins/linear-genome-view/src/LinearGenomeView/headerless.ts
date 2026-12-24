import { liftRespelled } from '@jbrowse/core/util/withLaunchInput'

import { lgvLaunchKeys } from './launchKeys.ts'

/**
 * The settings of a linear genome view stacked inside another view, whose
 * header is off unless its spec turns it on. A spec writing only
 * `header.overview` keeps the header off, which a spread over
 * `{ header: { show: false } }` would not.
 */
export function headerless(spec: Record<string, unknown> = {}) {
  const { header, ...rest } = liftRespelled(spec, lgvLaunchKeys)
  return {
    ...rest,
    header: {
      show: false,
      ...(typeof header === 'object' && header !== null ? header : {}),
    },
  }
}
