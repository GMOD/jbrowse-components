import { getSnapshot } from '@jbrowse/mobx-state-tree'

import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * Whether a track carries its config itself (ADR-084) rather than naming one the
 * session holds, so a launch that takes trackIds cannot open it.
 */
export function hasInlineConfig(track: IStateTreeNode) {
  const { configuration } = getSnapshot<{ configuration: unknown }>(track)
  return typeof configuration !== 'string'
}
