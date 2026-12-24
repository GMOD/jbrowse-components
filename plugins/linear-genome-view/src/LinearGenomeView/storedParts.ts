import { types } from '@jbrowse/mobx-state-tree'

import { storedToggle } from './viewPreferences.ts'

import type { LgvToggleKey } from './viewPreferences.ts'

/**
 * #stateModel LinearGenomeViewStoredPart
 * #category view
 * A part of the linear genome view that turns on and off through `show`, which
 * starts from this browser's last choice: the center line, the ideogram bands
 * and the track outlines.
 *
 * #example
 * ```js
 * { type: 'LinearGenomeView', centerLine: { show: true } }
 * ```
 */
function storedPart(key: LgvToggleKey) {
  return types.model('LinearGenomeViewStoredPart', {
    /**
     * #property
     * draw the part
     */
    show: types.optional(types.boolean, () => storedToggle(key), [
      undefined,
      null,
    ]),
  })
}

export const centerLineModel = storedPart('lgv-showCenterLine')
export const cytobandsModel = storedPart('lgv-showCytobands')
export const trackOutlinesModel = storedPart('lgv-showTrackOutlines')
